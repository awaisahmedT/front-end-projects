import { useEffect, useReducer } from 'react';
import { searchBooks, type Book, type Search } from './api.js';

export interface State { status: 'loading' | 'more' | 'ready' | 'error'; books: Book[]; total: number; page: number; error: string }
export type Action = { type: 'start'; page: number } | { type: 'done'; books: Book[]; total: number } | { type: 'fail'; error: string };
export const START: State = { status: 'loading', books: [], total: 0, page: 1, error: '' };

export function reduce(state: State, action: Action): State {
  switch (action.type) {
    case 'start': return action.page === 1 ? START : { ...state, status: 'more', page: action.page, error: '' };
    case 'done': {
      const known = new Set(state.books.map((b) => b.key)); // the same book can appear on two pages
      return { ...state, status: 'ready', total: action.total, books: [...state.books, ...action.books.filter((b) => !known.has(b.key))] };
    }
    case 'fail': return { ...state, status: 'error', error: action.error };
  }
}

/** Runs a search. A newer request always cancels the older one, so late answers cannot overwrite it. */
export function useSearch(search: Search, request: { page: number; id: number }) {
  const [state, dispatch] = useReducer(reduce, START);
  useEffect(() => {
    const control = new AbortController();
    dispatch({ type: 'start', page: request.page });
    searchBooks(search, request.page, control.signal).then(
      ({ books, total }) => { if (!control.signal.aborted) dispatch({ type: 'done', books, total }); },
      (error: Error) => { if (!control.signal.aborted) dispatch({ type: 'fail', error: error.message }); });
    return () => control.abort();
  }, [search, request]);
  return state;
}
