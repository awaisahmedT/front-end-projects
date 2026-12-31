import { Hono, type MiddlewareHandler } from 'hono';
import { sign, verify } from 'hono/jwt';
import { z } from 'zod';
import { verifyPassword } from './password.js';
import { PlaywrightReport, readReport } from './playwrightReport.js';
import { PRIORITIES, ROLES, STATUSES, type Repo, type Role, type User } from './types.js';

type Env = { Variables: { user: User } };
const TOKEN_HOURS = 8;

const text = (max: number) => z.string().trim().min(1, 'Required').max(max);
const Login = z.object({ email: z.string().trim().toLowerCase(), password: z.string().max(200) });
const Case = z.object({ title: text(160), suite: text(60), priority: z.enum(PRIORITIES), steps: z.string().max(4000).default('') });
const RunInput = z.object({ name: text(120), environment: text(60), caseIds: z.array(z.number().int()).min(1, 'Choose at least one test case').max(1000) });
const ResultInput = z.object({ status: z.enum(STATUSES), note: z.string().max(1000).default('') });
const Import = z.object({ name: text(120), environment: text(60), report: PlaywrightReport });

class HttpError extends Error { constructor(readonly status: 400 | 401 | 403 | 404 | 409, message: string) { super(message); } }

async function body<T extends z.ZodType>(req: { json(): Promise<unknown> }, schema: T): Promise<z.output<T>> {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0]!;
  throw new HttpError(400, issue.path.length ? `${issue.path.join('.')}: ${issue.message}` : issue.message);
}
const idOf = (value: string) => {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) throw new HttpError(404, 'Not found');
  return id;
};
const found = <T>(value: T | null): T => { if (value === null) throw new HttpError(404, 'Not found'); return value; };

/** The whole API. It has no idea whether it runs in Node, on a serverless host or in a browser tab. */
export function createApp(repo: Repo, secret: string) {
  const app = new Hono<Env>().basePath('/api');

  const signedIn: MiddlewareHandler<Env> = async (c, next) => {
    const token = c.req.header('Authorization')?.replace(/^Bearer /, '') ?? '';
    const payload = await verify(token, secret, 'HS256').catch(() => null);
    // Read the user on every request: a changed role applies at once, not when the token expires.
    const user = payload ? await repo.userById(Number(payload.sub)) : null;
    if (!user) throw new HttpError(401, 'Please sign in again');
    c.set('user', user);
    await next();
  };
  const allow = (...roles: Role[]): MiddlewareHandler<Env> => async (c, next) => {
    if (!roles.includes(c.get('user').role)) throw new HttpError(403, 'Your role does not allow this');
    await next();
  };
  const canEdit = allow('admin', 'tester');

  app.onError((error, c) => {
    if (error instanceof HttpError) return c.json({ error: error.message }, error.status);
    console.error(error);
    return c.json({ error: 'Something went wrong on the server' }, 500);
  });
  app.notFound((c) => c.json({ error: 'Not found' }, 404));

  app.post('/auth/login', async (c) => {
    const { email, password } = await body(c.req, Login);
    const user = await repo.userByEmail(email);
    if (!user || !(await verifyPassword(password, user.passwordHash))) throw new HttpError(401, 'Email or password is wrong');
    const token = await sign({ sub: String(user.id), exp: Math.floor(Date.now() / 1000) + TOKEN_HOURS * 3600 }, secret, 'HS256');
    return c.json({ token });
  });

  app.use('*', signedIn);
  app.get('/me', (c) => c.json(c.get('user')));

  app.get('/cases', async (c) => c.json(await repo.listCases()));
  app.post('/cases', canEdit, async (c) => c.json(await repo.addCase(await body(c.req, Case)), 201));
  app.patch('/cases/:id', canEdit, async (c) => c.json(found(await repo.updateCase(idOf(c.req.param('id')), await body(c.req, Case)))));

  app.get('/runs', async (c) => c.json(await repo.listRuns()));
  app.get('/runs/:id', async (c) => c.json(found(await repo.getRun(idOf(c.req.param('id'))))));
  app.post('/runs', canEdit, async (c) => {
    const input = await body(c.req, RunInput);
    const known = new Set((await repo.listCases()).map((x) => x.id));
    const ids = [...new Set(input.caseIds)];
    if (ids.some((id) => !known.has(id))) throw new HttpError(400, 'caseIds: unknown test case');
    return c.json(await repo.addRun({ name: input.name, environment: input.environment, createdBy: c.get('user').id, results: ids.map((caseId) => ({ caseId })) }), 201);
  });
  app.post('/runs/import', canEdit, async (c) => {
    const input = await body(c.req, Import);
    const imported = readReport(input.report);
    if (!imported.length) throw new HttpError(400, 'The report has no tests in it');
    const key = (x: { suite: string; title: string }) => `${x.suite}\n${x.title}`;
    const ids = new Map((await repo.listCases()).map((x) => [key(x), x.id]));
    for (const item of imported) {
      if (!ids.has(key(item))) ids.set(key(item), (await repo.addCase({ title: item.title, suite: item.suite, priority: 'medium', steps: '' })).id);
    }
    const results = new Map(imported.map((item) => [ids.get(key(item))!, item]));
    return c.json(await repo.addRun({
      name: input.name, environment: input.environment, createdBy: c.get('user').id,
      results: [...results].map(([caseId, { status, note }]) => ({ caseId, status, note })),
    }), 201);
  });
  app.put('/runs/:id/results/:caseId', canEdit, async (c) => {
    const [runId, caseId] = [idOf(c.req.param('id')), idOf(c.req.param('caseId'))];
    const { status, note } = await body(c.req, ResultInput);
    if (status === 'failed' && !note.trim()) throw new HttpError(400, 'note: say what went wrong');
    if (!(await repo.setResult(runId, caseId, status, note.trim(), c.get('user').id))) {
      const run = found(await repo.getRun(runId));
      throw run.closedAt ? new HttpError(409, 'This run is closed') : new HttpError(404, 'Not found');
    }
    return c.json(found(await repo.getRun(runId)));
  });
  app.post('/runs/:id/close', canEdit, async (c) => c.json(found(await repo.closeRun(idOf(c.req.param('id'))))));

  app.get('/history', async (c) => c.json(await repo.history(12)));
  app.get('/failures', async (c) => c.json(await repo.topFailures(5)));

  app.get('/users', allow('admin'), async (c) => c.json(await repo.listUsers()));
  app.patch('/users/:id', allow('admin'), async (c) => {
    const id = idOf(c.req.param('id'));
    const { role } = await body(c.req, z.object({ role: z.enum(ROLES) }));
    if (id === c.get('user').id) throw new HttpError(409, 'You cannot change your own role');
    return c.json(found(await repo.setRole(id, role)));
  });
  return app;
}
