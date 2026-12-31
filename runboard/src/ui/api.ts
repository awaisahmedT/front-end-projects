import type { FailingCase, HistoryCell, NewCase, Role, Run, RunDetail, Status, TestCase, User } from '../server/types.js';

/** VITE_API=server talks to the real back end. Otherwise the same API runs inside this browser tab. */
export const DEMO = import.meta.env.VITE_API !== 'server';
type Fetch = (path: string, init: RequestInit) => Response | Promise<Response>;

const backend: Promise<Fetch> = DEMO
  ? (async () => {
      const [{ createApp }, { memoryRepo }, { seedDemo }] = await Promise.all([
        import('../server/app.js'), import('../server/memoryRepo.js'), import('../server/seed.js')]);
      const repo = memoryRepo();
      await seedDemo(repo, 1000);
      const app = createApp(repo, crypto.randomUUID());
      return (path, init) => app.request(path, init);
    })()
  : Promise.resolve((path, init) => fetch(path, init));

let token = '';
const KEY = 'runboard-token';
if (!DEMO) try { token = sessionStorage.getItem(KEY) ?? ''; } catch { /* storage is off */ }
function keep(value: string) {
  token = value;
  if (!DEMO) try { sessionStorage.setItem(KEY, value); } catch { /* storage is off */ }
}

export class ApiError extends Error { constructor(readonly status: number, message: string) { super(message); } }

async function call<T>(method: string, path: string, json?: unknown): Promise<T> {
  const send = await backend;
  let res: Response;
  try {
    res = await send(`/api${path}`, {
      method, body: json === undefined ? undefined : JSON.stringify(json),
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    });
  } catch { throw new ApiError(0, 'The server cannot be reached. Check your connection and try again.'); }
  const data = await res.json().catch(() => ({ error: `The server answered with an error (${res.status})` }));
  if (!res.ok) throw new ApiError(res.status, data.error);
  return data as T;
}

export const api = {
  hasSession: () => token !== '',
  signIn: async (email: string, password: string) => {
    keep((await call<{ token: string }>('POST', '/auth/login', { email, password })).token);
    return api.me();
  },
  signOut: () => keep(''),
  me: () => call<User>('GET', '/me'),
  cases: () => call<TestCase[]>('GET', '/cases'),
  saveCase: (input: NewCase, id?: number) => call<TestCase>(id ? 'PATCH' : 'POST', id ? `/cases/${id}` : '/cases', input),
  runs: () => call<Run[]>('GET', '/runs'),
  run: (id: number) => call<RunDetail>('GET', `/runs/${id}`),
  addRun: (input: { name: string; environment: string; caseIds: number[] }) => call<RunDetail>('POST', '/runs', input),
  importRun: (input: { name: string; environment: string; report: unknown }) => call<RunDetail>('POST', '/runs/import', input),
  setResult: (runId: number, caseId: number, input: { status: Status; note: string }) => call<RunDetail>('PUT', `/runs/${runId}/results/${caseId}`, input),
  closeRun: (id: number) => call<RunDetail>('POST', `/runs/${id}/close`),
  failures: () => call<FailingCase[]>('GET', '/failures'),
  history: () => call<HistoryCell[]>('GET', '/history'),
  users: () => call<User[]>('GET', '/users'),
  setRole: (id: number, role: Role) => call<User>('PATCH', `/users/${id}`, { role }),
};
