export interface Book { key: string; title: string; author: string; year: number | null; coverId: number | null; editions: number; free: boolean }
export type Sort = '' | 'new' | 'old';
export interface Search { q: string; sort: Sort; free: boolean }
export interface Page { total: number; books: Book[] }
export const PAGE_SIZE = 24;

export class SearchError extends Error {}

export function searchUrl({ q, sort, free }: Search, page: number) {
  const params = new URLSearchParams({
    q: free ? `${q} ebook_access:public` : q, page: String(page), limit: String(PAGE_SIZE),
    fields: 'key,title,author_name,first_publish_year,cover_i,edition_count,ebook_access',
  });
  if (sort) params.set('sort', sort);
  return `https://openlibrary.org/search.json?${params}`;
}

const isNumber = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** Open Library does not promise a stable format, so every value is checked and a broken entry is skipped. */
export function readPage(data: unknown): Page {
  const { docs, numFound, num_found } = (data ?? {}) as Record<string, unknown>;
  if (!Array.isArray(docs)) throw new SearchError('Open Library sent an answer this app does not understand.');
  const seen = new Set<string>();
  const books = docs.flatMap((doc): Book[] => {
    if (typeof doc?.key !== 'string' || typeof doc.title !== 'string' || seen.has(doc.key)) return [];
    seen.add(doc.key);
    const authors: unknown[] = Array.isArray(doc.author_name) ? doc.author_name : [];
    return [{
      key: doc.key, title: doc.title, author: authors.filter((a) => typeof a === 'string').slice(0, 2).join(' and ') || 'Unknown author',
      year: isNumber(doc.first_publish_year) ? doc.first_publish_year : null, coverId: isNumber(doc.cover_i) && doc.cover_i > 0 ? doc.cover_i : null,
      editions: isNumber(doc.edition_count) ? doc.edition_count : 1, free: doc.ebook_access === 'public',
    }];
  });
  const total = isNumber(numFound) ? numFound : isNumber(num_found) ? num_found : books.length;
  return { total, books };
}

export async function searchBooks(search: Search, page: number, signal: AbortSignal): Promise<Page> {
  let res: Response;
  try { res = await fetch(searchUrl(search, page), { signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]) }); } catch (error) {
    if (signal.aborted) throw error;
    throw new SearchError((error as Error).name === 'TimeoutError' ? 'Open Library is taking too long to answer.' : 'Open Library cannot be reached. Check your connection.');
  }
  if (res.status === 429) throw new SearchError('Too many searches in a short time. Wait a minute and try again.');
  if (!res.ok) throw new SearchError(`Open Library has a problem right now (error ${res.status}).`);
  return readPage(await res.json().catch(() => null));
}
export const coverUrl = (id: number, size: 'M' | 'L') => `https://covers.openlibrary.org/b/id/${id}-${size}.jpg`;
