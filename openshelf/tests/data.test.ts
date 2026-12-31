import { describe, expect, it } from 'vitest';
import { readPage, searchUrl, type Book } from '../src/api.js';
import { START, reduce } from '../src/useSearch.js';
import { parseShelf } from '../src/useShelf.js';

const book = (key: string): Book => ({ key, title: key, author: 'A', year: 1, coverId: null, editions: 1, free: false });

describe('talking to Open Library', () => {
  it('builds the address, with the text safely encoded', () => {
    const url = new URL(searchUrl({ q: 'war & peace', sort: 'new', free: true }, 2));
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ q: 'war & peace ebook_access:public', sort: 'new', page: '2', limit: '24' });
    expect(new URL(searchUrl({ q: 'x', sort: '', free: false }, 1)).searchParams.has('sort')).toBe(false);
  });
  it('fills gaps and skips broken entries', () => {
    const page = readPage({ numFound: 9, docs: [{ key: '/works/1', title: 'Bare' }, { key: '/works/1', title: 'Twice' }, { title: 'No key' }, null,
      { key: '/works/2', title: 'Full', author_name: ['A', 'B', 'C'], first_publish_year: 1965, cover_i: 5, edition_count: 3, ebook_access: 'public' }, { key: '/works/3', title: 'Odd', cover_i: -1, first_publish_year: '1999' }] });
    expect(page.total).toBe(9);
    expect(page.books).toEqual([
      { key: '/works/1', title: 'Bare', author: 'Unknown author', year: null, coverId: null, editions: 1, free: false },
      { key: '/works/2', title: 'Full', author: 'A and B', year: 1965, coverId: 5, editions: 3, free: true },
      { key: '/works/3', title: 'Odd', author: 'Unknown author', year: null, coverId: null, editions: 1, free: false }]);
  });
  it('rejects an answer in another format', () => { for (const bad of [null, {}, { docs: 'x' }, []]) expect(() => readPage(bad)).toThrow(/does not understand/); });
});
it('adds a second page without repeating books, and keeps them if a later page fails', () => {
  let state = reduce(START, { type: 'done', books: [book('a'), book('b')], total: 4 });
  state = reduce(reduce(state, { type: 'start', page: 2 }), { type: 'done', books: [book('b'), book('c')], total: 4 });
  expect(state.books.map((b) => b.key)).toEqual(['a', 'b', 'c']);
  state = reduce(reduce(state, { type: 'start', page: 3 }), { type: 'fail', error: 'x' });
  expect([state.status, state.books.length]).toEqual(['error', 3]);
  expect(reduce(state, { type: 'start', page: 1 }).books).toEqual([]);
});
it('survives damaged saved data', () => {
  for (const bad of [null, 'nope', '{}', '[null,{"book":{}},{"book":{"key":"a","title":"t","author":"x"},"stage":"Lost"}]']) expect(parseShelf(bad)).toEqual([]);
  expect(parseShelf(JSON.stringify([{ book: book('a'), stage: 'Reading' }]))).toHaveLength(1);
});
