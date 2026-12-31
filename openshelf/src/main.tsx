import { StrictMode, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { PAGE_SIZE, coverUrl, type Book, type Search, type Sort } from './api.js';
import { Bookcase, Drawing, SUBJECTS, cloth } from './art.js';
import { STAGES, useShelf, type Stage } from './useShelf.js';
import { useSearch } from './useSearch.js';
import './style.css';

const IDEAS = ['Ursula K. Le Guin', 'Karachi', 'Space travel', 'Agatha Christie'];

function fromAddress(): Search {
  const p = new URLSearchParams(location.search);
  const sort = p.get('sort');
  return { q: p.get('q')?.trim().slice(0, 200) || IDEAS[0]!, sort: sort === 'new' || sort === 'old' ? sort : '', free: p.get('free') === '1' };
}
function toAddress({ q, sort, free }: Search) {
  const p = new URLSearchParams({ q });
  if (sort) p.set('sort', sort);
  if (free) p.set('free', '1');
  return `?${p}`;
}

function Cover({ book, large }: { book: Book; large?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (book.coverId === null || failed) return <span className={`cover plain ${cloth(book.key)}`} aria-hidden="true"><b>{book.title}</b><Drawing seed={book.key + book.title} /><i>{book.author}</i></span>;
  return <img className="cover" src={coverUrl(book.coverId, large ? 'L' : 'M')} alt="" loading="lazy" width={180} height={270} onError={() => setFailed(true)} />;
}

function App() {
  const [search, setSearch] = useState(fromAddress);
  const [request, setRequest] = useState({ page: 1, id: 0 });
  const [text, setText] = useState(search.q);
  const [view, setView] = useState<'search' | 'shelf'>('search');
  const [open, setOpen] = useState<Book | null>(null);
  const [stage, setStageFilter] = useState<Stage | ''>('');
  const results = useSearch(search, request);
  const { shelf, setStage } = useShelf();
  const grid = useRef<HTMLUListElement>(null);
  const focusAt = useRef<number | null>(null);

  const go = (patch: Partial<Search>) => {
    const next = { ...search, ...patch };
    setView('search'); setSearch(next); setText(next.q);
    setRequest((r) => ({ page: 1, id: r.id + 1 }));
    if (toAddress(next) !== location.search) history.pushState(null, '', toAddress(next));
  };
  useEffect(() => {
    const back = () => { const s = fromAddress(); setView('search'); setSearch(s); setText(s.q); setRequest((r) => ({ page: 1, id: r.id + 1 })); };
    addEventListener('popstate', back);
    return () => removeEventListener('popstate', back);
  }, []);
  // "Load more" moves focus to the first new book, so keyboard users continue where the list grew.
  useEffect(() => {
    if (results.status !== 'ready' || focusAt.current === null) return;
    grid.current?.querySelectorAll<HTMLButtonElement>('button.book')[focusAt.current]?.focus();
    focusAt.current = null;
  }, [results.status]);

  const submit = (e: FormEvent) => { e.preventDefault(); if (text.trim()) go({ q: text.trim() }); };
  const list = view === 'search' ? results.books : shelf.filter((s) => !stage || s.stage === stage).map((s) => s.book);
  const stageOf = (key: string) => shelf.find((s) => s.book.key === key)?.stage ?? null;
  const status = results.status === 'loading' ? `Searching for ${search.q}` : results.status === 'error' ? '' : results.status === 'more' ? 'Loading more books'
    : results.total ? `${results.total.toLocaleString()} ${results.total === 1 ? 'book' : 'books'} for ${search.q}, showing ${results.books.length}` : `No books for ${search.q}`;

  return (
    <>
      <a className="skip" href="#books">Skip to books</a>
      <header>
        <nav aria-label="Main" className="wrap"><p className="brand"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4 5h7v22H4z" fill="#ffc629" /><path d="M12.5 9h6v18h-6z" fill="#ff5b8d" /><path d="M20 8l6-1.5L30 26l-6 1.5z" fill="#6fd0ea" /></svg>Openshelf</p>
          <button type="button" aria-pressed={view === 'search'} onClick={() => setView('search')}>Find books</button>
          <button type="button" aria-pressed={view === 'shelf'} onClick={() => setView('shelf')}>My shelf ({shelf.length})</button></nav>
        <div className="hero wrap">
          <div className="lead">
            <h1>{view === 'search' ? 'Find your next book' : 'My shelf'}</h1>
            {view === 'search' ? <>
              <p>Search the open library of the internet, and keep the ones you love on your own shelf.</p>
              <form role="search" onSubmit={submit}>
                <label htmlFor="q" className="sr">Title, author or subject</label>
                <input id="q" type="search" value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder="Title, author or subject" required />
                <button className="go">Search</button>
              </form>
              <p className="ideas">Try {IDEAS.map((idea) => <button type="button" key={idea} onClick={() => go({ q: idea })}>{idea}</button>)}</p>
            </> : <Progress counts={STAGES.map((s) => shelf.filter((x) => x.stage === s).length)} />}
          </div>
          <Bookcase books={list} />
        </div>
      </header>
      <main id="books" tabIndex={-1} className="wrap">
        {view === 'search' ? (
          <>
            <section aria-labelledby="subjects"><h2 id="subjects">Browse by subject</h2>
              <ul className="subjects">{SUBJECTS.map((x) => <li key={x.name}><button type="button" className={x.cloth} aria-pressed={search.q === x.name} onClick={() => go({ q: x.name })}><svg viewBox="0 0 120 110" aria-hidden="true">{x.art}</svg>{x.name}</button></li>)}</ul></section>
            <div className="tools">
              <div role="status" className="status"><h2>{status}</h2></div>
              <label>Sort <select value={search.sort} onChange={(e) => go({ sort: e.target.value as Sort })}><option value="">Best match</option><option value="new">Newest first</option><option value="old">Oldest first</option></select></label>
              <label className="check"><input type="checkbox" checked={search.free} onChange={(e) => go({ free: e.target.checked })} /> Free to read online</label>
            </div>
            {results.status === 'ready' && !results.books.length && <p className="empty">Check the spelling, use fewer words{search.free && <>, or <button type="button" onClick={() => go({ free: false })}>include books that are not free</button></>}.</p>}
          </>
        ) : (
          <div className="tools"><h2>{list.length ? `${list.length} ${list.length === 1 ? 'book' : 'books'}` : stage ? `Nothing under “${stage}” yet` : 'Your shelf is empty'}</h2>
            <label>Show <select value={stage} onChange={(e) => setStageFilter(e.target.value as Stage | '')}><option value="">All</option>{STAGES.map((s) => <option key={s}>{s}</option>)}</select></label></div>
        )}
        {view === 'shelf' && !shelf.length && <p className="empty">Open any book and choose “Want to read”. Your shelf is saved in this browser only.</p>}
        <ul className="grid" ref={grid} aria-busy={results.status === 'loading' && view === 'search'}>
          {list.map((book) => (
            <li key={book.key}><button type="button" className="book" onClick={() => setOpen(book)}>
              <Cover book={book} /><strong>{book.title}</strong><span>{book.author}{book.year !== null && `, ${book.year}`}</span>{stageOf(book.key) && <em>{stageOf(book.key)}</em>}
            </button></li>
          ))}
          {view === 'search' && results.status === 'loading' && Array.from({ length: 12 }, (_, i) => <li key={i} className="ghost" aria-hidden="true"><i /><i /><i /></li>)}
        </ul>
        {view === 'search' && results.status === 'error' && <div className="problem" role="alert"><p>{results.error}</p><button type="button" onClick={() => setRequest((r) => ({ ...r, id: r.id + 1 }))}>Try again</button></div>}
        {view === 'search' && (results.status === 'ready' || results.status === 'more') && request.page * PAGE_SIZE < results.total && results.books.length > 0 &&
          <button type="button" className="more" aria-disabled={results.status === 'more'} onClick={() => { if (results.status === 'more') return; focusAt.current = results.books.length; setRequest((r) => ({ page: r.page + 1, id: r.id + 1 })); }}>{results.status === 'more' ? 'Loading…' : 'Load more books'}</button>}
      </main>
      <footer><div className="wrap">Book data and covers from <a href="https://openlibrary.org">Open Library</a>, a project of the Internet Archive.</div></footer>
      {open && <Details book={open} stage={stageOf(open.key)} onStage={(s) => setStage(open, s)} onClose={() => setOpen(null)} />}
    </>
  );
}

function Progress({ counts }: { counts: number[] }) {
  return <ul className="progress">{STAGES.map((s, i) => <li key={s}><b>{counts[i]}</b>{s}<progress max={Math.max(1, counts.reduce((a, b) => a + b, 0))} value={counts[i]} aria-label={`${s}: ${counts[i]}`} /></li>)}</ul>;
}

function Details({ book, stage, onStage, onClose }: { book: Book; stage: Stage | null; onStage: (s: Stage | null) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  // A native modal dialog traps focus, closes on Escape and gives focus back to the book.
  // It must close before React removes it, or the focus is lost. A layout effect cleans up in time.
  useLayoutEffect(() => { const el = ref.current!; el.showModal(); return () => el.close(); }, []);
  return (
    <dialog ref={ref} aria-labelledby="book-title" onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="details">
        <Cover book={book} large />
        <div>
          <h2 id="book-title">{book.title}</h2>
          <p>{book.author}</p>
          <p>{book.year !== null && `First published in ${book.year}. `}{book.editions.toLocaleString()} {book.editions === 1 ? 'edition' : 'editions'}.</p>
          <fieldset><legend>On my shelf</legend>
            {STAGES.map((s) => <label key={s} className="check"><input type="radio" name="stage" checked={stage === s} onChange={() => onStage(s)} /> {s}</label>)}
          </fieldset>
          <p className="actions">{stage && <button type="button" onClick={() => onStage(null)}>Remove from shelf</button>}
            <a className="button" href={`https://openlibrary.org${book.key}`}>{book.free ? 'Read free on Open Library' : 'See on Open Library'}</a>
            <button type="button" onClick={onClose}>Close</button></p>
        </div>
      </div>
    </dialog>
  );
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
