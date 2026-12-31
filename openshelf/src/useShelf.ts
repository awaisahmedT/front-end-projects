import { useEffect, useState } from 'react';
import type { Book } from './api.js';

export const STAGES = ['Want to read', 'Reading', 'Finished'] as const;
export type Stage = (typeof STAGES)[number];
export interface Saved { book: Book; stage: Stage }
const KEY = 'openshelf-v1';

export function parseShelf(text: string | null): Saved[] {
  try {
    const data: unknown = JSON.parse(text ?? '[]');
    return Array.isArray(data) ? data.filter((x): x is Saved => typeof x?.book?.key === 'string' && typeof x.book.title === 'string' && typeof x.book.author === 'string' && STAGES.includes(x.stage)) : [];
  } catch { return []; }
}
const read = () => { try { return parseShelf(localStorage.getItem(KEY)); } catch { return []; } };

/** The reading list. It is kept in this browser and stays in step across open tabs. */
export function useShelf() {
  const [shelf, setShelf] = useState(read);
  useEffect(() => {
    const sync = (e: StorageEvent) => { if (e.key === KEY || e.key === null) setShelf(read()); };
    addEventListener('storage', sync);
    return () => removeEventListener('storage', sync);
  }, []);
  const setStage = (book: Book, stage: Stage | null) => {
    const old = read();
    const at = old.findIndex((s) => s.book.key === book.key);
    const next = stage === null ? old.filter((s) => s.book.key !== book.key) : at >= 0 ? old.with(at, { book, stage }) : [...old, { book, stage }];
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage is full or off: keep it for this visit */ }
    setShelf(next);
  };
  return { shelf, setStage };
}
