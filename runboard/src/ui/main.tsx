import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { User } from '../server/types.js';
import { ApiError, DEMO, api } from './api.js';
import { Field, Icon, Problem, Ring, initials, type IconName } from './bits.js';
import { Cases } from './Cases.js';
import { Overview } from './Overview.js';
import { RunPage, Runs } from './Runs.js';
import { Team } from './Team.js';
import './style.css';

const client = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: (count, error) => count < 2 && error instanceof ApiError && (error.status === 0 || error.status >= 500) } },
});

function useHash() {
  const [hash, setHash] = useState(location.hash.slice(1));
  useEffect(() => {
    const update = () => setHash(location.hash.slice(1));
    addEventListener('hashchange', update);
    return () => removeEventListener('hashchange', update);
  }, []);
  return hash || 'overview';
}

const Logo = () => <svg className="logo" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" /><path d="M9 24v-9M16 24V8M23 24v-5" /></svg>;

function SignIn({ onDone }: { onDone: (user: User) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const signIn = async (mail: string, pass: string) => {
    setBusy(true); setError(null);
    try { onDone(await api.signIn(mail, pass)); } catch (e) { setError(e); setBusy(false); }
  };
  return (
    <main className="signin">
      <div className="pitch"><p className="brand"><Logo />Runboard</p><div className="say"><h1>See which tests keep failing, before you release</h1><p>Plan runs, record results and import Playwright reports in one place.</p></div>
        <div className="scene" aria-hidden="true">
          <div className="glass big"><b>Pass rate by release</b>
            <svg viewBox="0 0 400 170"><path className="fill" d="M0 120C40 116 50 70 100 66S160 104 200 92 260 40 300 44 360 20 400 14V170H0z" /><path className="line" d="M0 120C40 116 50 70 100 66S160 104 200 92 260 40 300 44 360 20 400 14" /><circle cx="300" cy="44" r="7" /></svg>
            <div className="cols">{[58, 75, 92, 67, 83, 100, 83, 86].map((h, i) => <span key={i}><i style={{ height: `${100 - h}%` }} /></span>)}</div></div>
          <div className="glass ringcard"><Ring value={86} large /><span>Release 2.6</span></div>
          <div className="glass toast fail"><Icon name="alert" /><span>Discount applied twice<small>Checkout, failed</small></span></div>
          <div className="glass toast ok"><Icon name="check" /><span>Pay with a saved card<small>Checkout, passed</small></span></div>
        </div></div>
      <div className="panel">
        {DEMO && <section aria-labelledby="try"><h2 id="try">Try the demo</h2><p>Sample data. Changes stay in this tab and reset when you reload.</p>
          <div className="roles">{(['Tester', 'Admin', 'Viewer'] as const).map((r) => <button type="button" key={r} className={r === 'Tester' ? 'primary' : ''} disabled={busy} onClick={() => signIn(`${r.toLowerCase()}@demo.test`, 'demo-pass')}>Open as {r.toLowerCase()}</button>)}</div></section>}
        <form onSubmit={(e) => { e.preventDefault(); void signIn(email, password); }}>
          <h2>Sign in</h2>
          <Field label="Email">{(id) => <input id={id} type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />}</Field>
          <Field label="Password">{(id) => <input id={id} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />}</Field>
          <Problem error={error} />
          <button disabled={busy}>Sign in</button>
        </form>
      </div>
    </main>
  );
}

function Shell({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const view = useHash();
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  // After a page change, move focus so keyboard and screen reader users start at the new content.
  useEffect(() => { if (first.current) first.current = false; else { main.current?.focus(); scrollTo(0, 0); } }, [view]);
  const canEdit = user.role !== 'viewer';
  const run = /^run-(\d+)$/.exec(view)?.[1];
  const links = [['overview', 'Overview'], ['runs', 'Runs'], ['cases', 'Test cases'], ...(user.role === 'admin' ? [['team', 'Team']] : [])] as [string, string][];
  return (
    <>
      <header className="top"><a className="brand" href="#overview"><Logo />Runboard</a>
        <nav aria-label="Main">{links.map(([id, label]) => <a key={id} href={`#${id}`} aria-current={view === id || (run && id === 'runs') ? 'page' : undefined}><Icon name={id as IconName} />{label}</a>)}</nav>
        <span className="who"><span className="avatar" aria-hidden="true">{initials(user.name)}</span>{user.name}<button type="button" onClick={onSignOut}>Sign out</button></span></header>
      <main ref={main} tabIndex={-1} className="page">
        {run ? <RunPage key={run} id={Number(run)} canEdit={canEdit} /> : view === 'runs' ? <Runs canEdit={canEdit} /> : view === 'cases' ? <Cases canEdit={canEdit} /> : view === 'team' && user.role === 'admin' ? <Team me={user} /> : <Overview />}
      </main>
      {DEMO && <footer>Demo with sample data. Changes stay in this tab and reset when you reload.</footer>}
    </>
  );
}

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(api.hasSession());
  useEffect(() => { if (checking) api.me().then(setUser, () => api.signOut()).finally(() => setChecking(false)); }, [checking]);
  const signOut = () => { api.signOut(); client.clear(); setUser(null); };
  useEffect(() => client.getQueryCache().subscribe((event) => {
    const error = event.query.state.error;
    if (error instanceof ApiError && error.status === 401) signOut();
  }), []);
  if (checking) return <p className="wait" role="status">Signing you in…</p>;
  return user ? <Shell user={user} onSignOut={signOut} /> : <SignIn onDone={setUser} />;
}

createRoot(document.getElementById('root')!).render(<StrictMode><QueryClientProvider client={client}><App /></QueryClientProvider></StrictMode>);
