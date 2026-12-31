import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import type { Counts, Status } from '../server/types.js';

export const LABEL: Record<Status, string> = { passed: 'Passed', failed: 'Failed', blocked: 'Blocked', untested: 'Not run' };
export const ORDER: Status[] = ['passed', 'failed', 'blocked', 'untested'];
export const total = (c: Counts) => ORDER.reduce((sum, s) => sum + c[s], 0);
/** Share of executed cases that passed, or null when nothing has run yet. */
export const passRate = (c: Counts) => { const ran = total(c) - c.untested; return ran ? Math.round((c.passed / ran) * 100) : null; };
export const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export function Bar({ counts }: { counts: Counts }) {
  return (
    <span className="bar" role="img" aria-label={ORDER.filter((s) => counts[s]).map((s) => `${counts[s]} ${LABEL[s].toLowerCase()}`).join(', ')}>
      {ORDER.map((s) => counts[s] > 0 && <i key={s} className={s} style={{ flexGrow: counts[s] }} />)}
    </span>
  );
}
export function Field({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return <div className="field"><label htmlFor={id}>{label}</label>{children(id)}</div>;
}
export function Problem({ error, retry }: { error: unknown; retry?: () => void }) {
  if (!error) return null;
  return <p className="problem" role="alert">{(error as Error).message} {retry && <button type="button" onClick={retry}>Try again</button>}</p>;
}
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  // Close before React removes the element, so the browser can give focus back.
  useLayoutEffect(() => { const el = ref.current!; el.showModal(); return () => el.close(); }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <header><h2 id={id}>{title}</h2><button type="button" className="quiet" onClick={onClose}>Close</button></header>
      {children}
    </dialog>
  );
}

const ICON = {
  overview: 'M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z', runs: 'M6 4l14 8-14 8z', cases: 'M8 4h12v16H8zM4 8v12h4M11 9h6M11 13h6',
  team: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-7 7-7s7 3 7 7M16 4a4 4 0 010 7M18 14c2.5 1 4 3.5 4 7', check: 'M4 12l5 6L20 6', alert: 'M12 3l10 18H2zM12 10v5M12 18v.5',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM8.5 12l2.5 3 4.5-5', user: 'M12 12a5 5 0 100-10 5 5 0 000 10zM3 22c0-5 4-8 9-8s9 3 9 8', grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  cart: 'M2 4h4l3 11h9l3-8H7M10 20v.5M17 20v.5', box: 'M12 3l9 5v9l-9 5-9-5V8zM3 8l9 5 9-5M12 13v9', flask: 'M9 3h6M10 3v6L4 20h16L14 9V3M7 15h10',
};
export type IconName = keyof typeof ICON;
export const Icon = ({ name }: { name: IconName }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON[name]} /></svg>;
const SUITE: Record<string, IconName> = { Accounts: 'user', Catalogue: 'grid', Checkout: 'cart', Orders: 'box' };
/** A picture and colour for each suite. Suites the app has never seen share a flask. */
export const SuiteIcon = ({ name }: { name: string }) => <span className={`suite ${SUITE[name] ?? 'flask'}`} aria-hidden="true"><Icon name={SUITE[name] ?? 'flask'} /></span>;
export const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

/** A pass rate as a ring. The number is always written out, so colour is never the only signal. */
export function Ring({ value, large }: { value: number | null; large?: boolean }) {
  return (
    <span className={`ring${large ? ' large' : ''}`}>
      <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" />{!!value && <circle className="on" cx="20" cy="20" r="17" pathLength={100} strokeDasharray={`${value} 100`} />}</svg>
      <b>{value === null ? 'New' : `${value}%`}</b>
    </span>
  );
}
