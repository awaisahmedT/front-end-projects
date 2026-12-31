import type { ReactNode } from 'react';
import type { Book } from './api.js';

const CLOTHS = 8;
const MOTIFS = 7;
const hash = (text: string) => [...text].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) % 99991, 7);
export const cloth = (key: string) => `c${hash(key) % CLOTHS}`;

/** Drawings for books without a cover. A book always gets the same one, because it is chosen from its key. */
const DRAWINGS: ReactNode[] = [
  <><circle cx="60" cy="44" r="24" className="a" /><path className="b" d="M0 66q15-12 30 0t30 0 30 0 30 0v44H0z" /><path className="a" d="M0 84q15-12 30 0t30 0 30 0 30 0v26H0z" /></>,
  <><circle cx="86" cy="26" r="14" className="a" /><path className="b" d="M0 110V82l34-42 26 32 18-20 42 48v10z" /><path className="a" d="M34 40l-12 15 8 5 6-6 8 6z" /></>,
  <><path className="b" d="M14 110V60a46 46 0 0192 0v50z" /><path className="a" d="M32 110V62a28 28 0 0156 0v48z" /><path className="b" d="M48 110V66a12 12 0 0124 0v44z" /></>,
  <><path className="b" d="M58 110V34h5v76z" /><path className="a" d="M60 50C30 50 22 34 22 18c24 0 38 10 38 32zM61 72c30 0 38-14 38-30-24 0-38 10-38 30zM60 96c-26 0-36-12-36-28 22 0 36 8 36 28z" /></>,
  <><path className="a" d="M60 8l9 26 27 1-21 17 8 27-23-16-23 16 8-27-21-17 27-1z" /><path className="b" d="M18 78l4 10 10 1-8 6 3 10-9-6-9 6 3-10-8-6 10-1zM102 76l4 10 10 1-8 6 3 10-9-6-9 6 3-10-8-6 10-1z" /></>,
  <><circle cx="60" cy="60" r="48" className="b" /><circle cx="60" cy="60" r="34" className="a" /><circle cx="60" cy="60" r="20" className="b" /><circle cx="60" cy="60" r="8" className="a" /></>,
  <><path className="a" d="M60 14a38 38 0 1032 58A32 32 0 0160 14z" /><circle cx="92" cy="26" r="4" className="b" /><circle cx="104" cy="50" r="3" className="b" /><circle cx="20" cy="20" r="3" className="b" /><path className="b" d="M0 96h120v14H0z" /></>,
];
export const Drawing = ({ seed }: { seed: string }) => <svg className="drawing" viewBox="0 0 120 110" aria-hidden="true">{DRAWINGS[((hash(seed) * 7919) >>> 5) % MOTIFS]}</svg>;

const Cat = () => <svg className="thing cat" viewBox="0 0 90 100"><path d="M70 96c16-6 18-26 8-36" className="tail" /><path d="M24 98c-8-22-4-44 14-52 22-4 38 16 36 52z" /><path d="M14 20l4-18 14 10h12L58 2l4 18c2 18-8 30-24 30S12 38 14 20z" /><circle cx="29" cy="27" r="3.5" className="eye" /><circle cx="48" cy="27" r="3.5" className="eye" /></svg>;
const Globe = () => <svg className="thing" viewBox="0 0 90 100"><path d="M28 94h34v5H28zM43 80h5v16h-5z" fill="#ffc629" /><circle cx="45" cy="44" r="34" fill="#3aa6c9" /><path d="M24 28c8-10 22-8 24 0s-10 8-10 16-12 6-16 0 0-14 2-16zM52 48c8-4 20-2 22 4s-8 18-14 18-14-18-8-22z" fill="#c9e36a" /><path d="M45 4a40 40 0 010 80" fill="none" stroke="#ffc629" strokeWidth="4" /></svg>;
const Plant = () => <svg className="thing" viewBox="0 0 90 100"><path d="M46 70C44 40 30 20 12 16c0 26 14 42 34 54zM46 70c0-34 12-54 32-60 2 30-12 48-32 60zM46 72C40 54 44 20 46 6c12 18 10 48 0 66z" fill="#58b368" /><path d="M24 66h44l-6 33H30z" fill="#f2602b" /><path d="M21 62h50v10H21z" fill="#ff8450" /></svg>;
const Lamp = () => <svg className="lamp" viewBox="0 0 200 170"><path d="M100 0v40" stroke="#ffc629" strokeWidth="4" /><path d="M56 78a44 44 0 0188 0z" fill="#ffc629" /><path d="M84 78a16 14 0 0032 0z" fill="#fff6d6" /></svg>;

/** The bookcase is drawn from the books on the page, so every search refills it. */
export function Bookcase({ books }: { books: Book[] }) {
  const each = Math.min(8, Math.ceil(books.length / 3)); // fill all three shelves evenly
  const row = (from: number, count: number) => books.slice(from, from + count).map((b, i) => {
    const n = hash(b.key + b.title);
    return <span key={b.key} className={`spine ${cloth(b.key)} s${n % 4}${i === count - 1 && n % 2 ? ' lean' : ''}`} style={{ height: `${76 + (n % 24)}%` }}><b>{b.title}</b></span>;
  });
  return (
    <div className="room" aria-hidden="true">
      <Lamp />
      <div className="case">
        <div>{row(0, each)}<Cat /></div>
        <div><Globe />{row(each, each)}</div>
        <div>{row(each * 2, each)}<Plant /></div>
      </div>
    </div>
  );
}

export const SUBJECTS: { name: string; cloth: string; art: ReactNode }[] = [
  { name: 'Mystery', cloth: 'c1', art: <><circle cx="50" cy="46" r="27" fill="#ffc629" /><circle cx="50" cy="46" r="18" fill="#fff6d6" /><path d="M70 66l24 26" stroke="#ffc629" strokeWidth="11" strokeLinecap="round" /></> },
  { name: 'Space travel', cloth: 'c4', art: <><path d="M60 6c20 16 24 42 14 66H46C36 48 40 22 60 6z" fill="#fff" /><circle cx="60" cy="38" r="9" fill="#3aa6c9" /><path d="M44 52L28 76l18-4zM76 52l16 24-18-4z" fill="#ff5b8d" /><path d="M50 76h20l-10 26z" fill="#ffc629" /></> },
  { name: 'Ancient history', cloth: 'c5', art: <><path d="M14 36L60 10l46 26z" fill="#1d1233" /><path d="M22 40h12v42H22zM54 40h12v42H54zM86 40h12v42H86z" fill="#fff6d6" /><path d="M12 84h96v12H12z" fill="#1d1233" /></> },
  { name: 'Poetry', cloth: 'c0', art: <><path d="M96 8C52 12 30 44 28 84c34-4 64-30 68-76z" fill="#fff" /><path d="M20 100C36 66 56 42 84 22" stroke="#ffc629" strokeWidth="5" fill="none" strokeLinecap="round" /></> },
  { name: 'Cooking', cloth: 'c2', art: <><path d="M22 46h76v28a22 22 0 01-22 22H44a22 22 0 01-22-22z" fill="#ffc629" /><path d="M10 50h14M96 50h14" stroke="#ffc629" strokeWidth="9" strokeLinecap="round" /><path d="M44 34c-8-10 8-14 0-26M62 34c-8-10 8-14 0-26M80 34c-8-10 8-14 0-26" stroke="#fff" strokeWidth="5" fill="none" strokeLinecap="round" /></> },
  { name: 'Ocean life', cloth: 'c6', art: <><path d="M10 54c20-34 58-34 78 0-20 34-58 34-78 0z" fill="#f2602b" /><path d="M80 54l30-24v48z" fill="#c2185b" /><circle cx="32" cy="48" r="5" fill="#1d1233" /></> },
];
