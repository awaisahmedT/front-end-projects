import { StrictMode, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { readReply } from '../core/ai.js';
import { analyse } from '../core/analyse.js';
import { generate, toSpec } from '../core/generate.js';
import type { PageModel, TestCase } from '../core/model.js';
import { SAMPLES } from '../core/samples.js';
import './style.css';

type Source = 'url' | 'html';
interface Loaded { page: PageModel; tests: TestCase[]; rejected: { title: string; reason: string }[] }

// DOMParser never runs scripts or loads images, so untrusted HTML is safe to read this way.
const load = (html: string, url: string): Loaded => {
  const page = analyse(new DOMParser().parseFromString(html, 'text/html'), url);
  return { page, tests: generate(page), rejected: [] };
};
async function post<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try { res = await fetch(`/api/${path}`, { method: 'POST', body: JSON.stringify(body) }); } catch { throw new Error('The server cannot be reached. Check your connection and try again.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? (res.status === 429 ? 'Too many requests. Wait a minute and try again.' : `The server answered with an error (${res.status})`));
  return data;
}

function App() {
  const [loaded, setLoaded] = useState(() => load(SAMPLES[0]!.html, SAMPLES[0]!.url));
  const [off, setOff] = useState<Set<string>>(new Set());
  const [source, setSource] = useState<Source>('html');
  const [server, setServer] = useState({ fetch: false, ai: false });
  const [url, setUrl] = useState('');
  const [html, setHtml] = useState(SAMPLES[0]!.html);
  const [htmlUrl, setHtmlUrl] = useState(SAMPLES[0]!.url);
  const [busy, setBusy] = useState<'page' | 'ai' | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const latest = useRef(0);

  useEffect(() => {
    fetch('/api/status').then((r) => (r.ok ? r.json() : null)).then((s) => { if (s?.fetch === true) { setServer(s); setSource('url'); } }).catch(() => {});
  }, []);

  const show = (next: Loaded) => {
    setLoaded(next); setOff(new Set()); setError('');
    setMessage(`${next.tests.length} tests written for ${next.page.title || next.page.url}`);
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const turn = ++latest.current;
    if (source === 'html') return show(load(html, htmlUrl.trim() || 'https://example.com/'));
    setBusy('page'); setError(''); setMessage('Loading the page');
    try {
      const got = await post<{ url: string; html: string }>('fetch', { url });
      if (turn !== latest.current) return; // a newer choice replaced this one
      setHtml(got.html); setHtmlUrl(got.url);
      show(load(got.html, got.url));
    } catch (e) { if (turn === latest.current) { setError((e as Error).message); setMessage(''); } } finally { setBusy(null); }
  };
  const sample = (s: (typeof SAMPLES)[number]) => { latest.current++; setHtml(s.html); setHtmlUrl(s.url); show(load(s.html, s.url)); };

  const { page, tests, rejected } = loaded;
  const spec = useMemo(() => toSpec(page, tests.filter((t) => !off.has(t.id))), [page, tests, off]);
  const count = tests.length - off.size;
  const named = page.forms.reduce((n, f) => n + f.fields.length, 0);
  const reach = { named, total: named + page.issues.filter((i) => i.problem.startsWith('This field has no label')).length };

  return (
    <>
      <header>
        <div className="wrap">
          <p className="brand"><svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" /><path d="M8 17l5 5 11-12" /></svg>Specwright</p>
          <div className="lead">
          <h1>Turn a web page into Playwright tests</h1>
          <p className="intro">It reads the page the way a tester does, writes the test file, and points out what would trip your tests up.</p>
          <form onSubmit={submit}>
            {server.fetch && (
              <div className="switch" role="group" aria-label="Where the page comes from">
                <button type="button" aria-pressed={source === 'url'} onClick={() => setSource('url')}>Web address</button>
                <button type="button" aria-pressed={source === 'html'} onClick={() => setSource('html')}>Paste HTML</button>
              </div>
            )}
            {source === 'url' ? (
              <div className="line"><label className="sr" htmlFor="url">Web address</label>
                <input id="url" type="text" inputMode="url" autoCapitalize="none" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="example.com/contact" required />
                <button className="go" disabled={busy === 'page'}>{busy === 'page' ? 'Loading page…' : 'Write tests'}</button></div>
            ) : (
              <div className="paste">
                <label htmlFor="html">Page HTML</label><textarea id="html" rows={5} value={html} onChange={(e) => setHtml(e.target.value)} spellCheck={false} required />
                <label htmlFor="page-url">Address of this page</label>
                <div className="line"><input id="page-url" value={htmlUrl} onChange={(e) => setHtmlUrl(e.target.value)} /><button className="go">Write tests</button></div>
              </div>
            )}
          </form>
          <p className="samples">Or try a sample: {SAMPLES.map((s) => <button type="button" key={s.name} onClick={() => sample(s)}>{s.name}</button>)}</p>
          {error && <p role="alert" className="error">{error}</p>}
          <p role="status" className="sr">{message}</p>
          </div>
          <PageMap page={page} tests={tests.filter((t) => !off.has(t.id))} />
        </div>
      </header>
      <main>
      <ul className="stats wrap">
        <Stat icon="M4 12l5 6L20 6" value={count} label={count === 1 ? 'test written' : 'tests written'} />
        <Stat icon="M4 6h16M4 12h16M4 18h10" value={tests.filter((t) => !off.has(t.id)).reduce((n, t) => n + t.steps.length, 0)} label="steps and checks" />
        <Stat icon="M3 7h18v10H3zM7 10v4" value={reach.total ? `${reach.named} of ${reach.total}` : 'None'} label="fields a test can find" />
        <Stat icon="M12 3l10 18H2zM12 10v5M12 18v.5" value={page.issues.length} label={page.issues.length === 1 ? 'problem to fix' : 'problems to fix'} warn={page.issues.length > 0} />
      </ul>
      <div className="work wrap">
        <section aria-labelledby="tests">
          <h2 id="tests">{count} of {tests.length} tests for {page.title || page.url}</h2>
          {!tests.length && <p>Nothing to test was found. Pages built entirely by JavaScript often look empty here. Open the page, copy its HTML from the developer tools and paste it instead.</p>}
          <ul className="tests">{tests.map((t) => (
            <li key={t.id} className={`t-${t.kind.toLowerCase()}`}><label><input type="checkbox" checked={!off.has(t.id)} onChange={() => setOff((old) => { const next = new Set(old); if (!next.delete(t.id)) next.add(t.id); return next; })} />
              <span>{t.title}<small><b className="kind">{t.kind}</b>{t.steps.length} {t.steps.length === 1 ? 'step' : 'steps'}{t.todo && ', needs your input'}</small></span></label></li>
          ))}</ul>
          {server.ai && <Suggest page={page} busy={busy === 'ai'} run={async (code) => {
            const turn = latest.current;
            setBusy('ai'); setError('');
            try {
              const { text } = await post<{ text: string }>('suggest', { page: { ...page, links: page.links.slice(0, 40) }, code });
              if (turn !== latest.current) return;
              const { cases, rejected } = readReply(text, page);
              setLoaded((old) => ({ ...old, tests: [...old.tests.filter((t) => t.kind !== 'AI'), ...cases], rejected }));
              setMessage(`${cases.length} AI tests added, ${rejected.length} rejected`);
            } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
          }} />}
          {rejected.length > 0 && <><h3>Rejected AI ideas</h3><ul className="issues">{rejected.map((r) => <li key={r.title}>{r.title}<small>{r.reason}</small></li>)}</ul></>}
          <h2>{page.issues.length ? `${page.issues.length} things make this page harder to test` : 'No testability problems found'}</h2>
          <ul className="issues">{page.issues.map((issue, i) => <li key={i}>{issue.problem}<code>{issue.element}</code></li>)}</ul>
        </section>
        <Code spec={spec} />
      </div>
      <section className="how" aria-labelledby="how"><div className="wrap"><h2 id="how">How it works</h2><ol>
        <li><svg viewBox="0 0 200 110" aria-hidden="true"><rect x="20" y="10" width="160" height="92" rx="8" className="w" /><path d="M20 28h160" className="k" /><rect x="36" y="42" width="90" height="12" rx="4" className="y" /><rect x="36" y="62" width="128" height="12" rx="4" className="y" /><path d="M10 82h180" className="r" /></svg><h3>It reads the page</h3><p>Headings, forms, links and labels become a small model. Page scripts never run.</p></li>
        <li><svg viewBox="0 0 200 110" aria-hidden="true"><rect x="20" y="10" width="160" height="92" rx="8" className="b" /><path d="M36 32h40M84 32h70M48 50h60M116 50h40M48 68h34M90 68h56M36 86h20" className="c" /></svg><h3>It writes the tests</h3><p>Each test uses roles and labels, so it survives a redesign better than CSS selectors do.</p></li>
        <li><svg viewBox="0 0 200 110" aria-hidden="true"><circle cx="86" cy="52" r="36" className="w" /><path d="M112 78l34 26" className="k thick" /><path d="M70 52l12 13 22-26" className="r" /></svg><h3>You check the result</h3><p>Anything it cannot know, such as what follows “Place order”, is left as a clear TODO.</p></li>
      </ol></div></section>
      </main>
      <footer><div className="wrap">Specwright checks the page’s HTML without running its scripts. Read every test before you rely on it.</div></footer>
    </>
  );
}

function Stat({ icon, value, label, warn }: { icon: string; value: string | number; label: string; warn?: boolean }) {
  return <li className={warn ? 'warn' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} /></svg><p><b>{value}</b> {label}</p></li>;
}

/** A drawing of the page, made only from what was found in it. A tick means a chosen test uses that part. */
function PageMap({ page, tests }: { page: PageModel; tests: TestCase[] }) {
  const used = new Set(tests.flatMap((t) => t.steps.map((s) => ('name' in s ? s.name : ''))));
  const tick = (name: string) => used.has(name) && <i className="tick" />;
  const lost = page.issues.filter((i) => i.problem.startsWith('This field has no label')).length;
  const form = page.forms.find((f) => f.fields.length);
  const heading = page.headings.find((h) => h.level === 1);
  return (
    <figure className="map" role="img" aria-label={`Map of the page: ${form?.fields.length ?? 0} labelled fields in the first form, ${page.links.length} links, ${lost} fields without a label`}>
      <div className="chrome"><i /><i /><i /><span>{page.url.replace(/^https?:\/\//, '')}</span></div>
      <div className="paper">
        <p className="links">{page.links.slice(0, 4).map((l) => <span key={l.name}>{l.name}{tick(l.name)}</span>)}</p>
        <p className="h">{heading?.name ?? 'No main heading'}{heading && tick(heading.name)}</p>
        <div className="fields">
          {form?.fields.slice(0, 7).map((f, i) => <span key={i} className={f.kind === 'checkbox' || f.kind === 'radio' ? 'box' : ''}><em>{f.name}</em><u />{tick(f.name)}</span>)}
          {lost > 0 && <span className="lost"><em>{lost === 1 ? 'Field without a label' : `${lost} fields without a label`}</em><u /></span>}
        </div>
        {form && form.fields.length > 7 && <p className="rest">and {form.fields.length - 7} more fields</p>}
        {form?.submit && <p className="submit">{form.submit}{tick(form.submit)}</p>}
        {!form && <p className="rest">No form was found on this page.</p>}
      </div>
      <div className="scan" />
    </figure>
  );
}

function Suggest({ page, busy, run }: { page: PageModel; busy: boolean; run: (code: string) => void }) {
  const [code, setCode] = useState('');
  return (
    <form className="ai" onSubmit={(e) => { e.preventDefault(); run(code); }}>
      <label htmlFor="ai-code">Access code for AI suggestions</label>
      <div className="line"><input id="ai-code" type="password" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} required /><button disabled={busy || !page.forms.length}>{busy ? 'Asking…' : 'Suggest more'}</button></div>
    </form>
  );
}

function Code({ spec }: { spec: string }) {
  const [copied, setCopied] = useState('');
  useEffect(() => setCopied(''), [spec]);
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([spec], { type: 'text/plain' }));
    a.download = 'page.spec.ts';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (
    <section className="code" aria-labelledby="file">
      <div className="bar"><h2 id="file">page.spec.ts</h2><span role="status">{copied}</span>
        <button type="button" onClick={() => navigator.clipboard.writeText(spec).then(() => setCopied('Copied'), () => setCopied('Select the text to copy it'))}>Copy</button>
        <button type="button" onClick={download}>Download</button></div>
      <pre tabIndex={0} aria-label="Generated test file"><code>{spec.split(/('(?:\\.|[^'\\\n])*'|\/\/[^\n]*|\b(?:import|from|await|async|const|test|expect|page)\b)/g).map((part, i) => i % 2 ? <span key={i} className={part[0] === "'" ? 's' : part[0] === '/' ? 'c' : 'k'}>{part}</span> : part)}</code></pre>
    </section>
  );
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
