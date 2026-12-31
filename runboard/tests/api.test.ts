import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/server/app.js';
import { memoryRepo } from '../src/server/memoryRepo.js';
import { pgRepo } from '../src/server/pgRepo.js';
import { SCHEMA } from '../src/server/schema.js';
import { DEMO_PASSWORD, seedDemo } from '../src/server/seed.js';
import type { FailingCase, HistoryCell, Repo, Run, RunDetail, TestCase, User } from '../src/server/types.js';

const stores: [string, () => Promise<Repo>][] = [
  ['in-memory storage', async () => memoryRepo()],
  ['PostgreSQL', async () => {
    const db = await PGlite.create();
    await db.exec(SCHEMA);
    return pgRepo(async <T>(sql: string, params?: unknown[]) => (await db.query<T>(sql, params)).rows);
  }],
];

describe.each(stores)('API on %s', (_name, makeRepo) => {
  let app: ReturnType<typeof createApp>;
  const tokens: Record<string, string> = {};
  const call = async <T = { error: string }>(who: string, method: string, path: string, json?: unknown) => {
    const res = await app.request(`/api${path}`, {
      method, body: json === undefined ? undefined : JSON.stringify(json),
      headers: { 'Content-Type': 'application/json', ...(tokens[who] && { Authorization: `Bearer ${tokens[who]}` }) },
    });
    return { status: res.status, body: (await res.json()) as T };
  };

  beforeAll(async () => {
    const repo = await makeRepo();
    await seedDemo(repo, 1000);
    app = createApp(repo, 'test-secret-test-secret-test-secret');
    for (const who of ['admin', 'tester', 'viewer']) {
      tokens[who] = (await call<{ token: string }>('nobody', 'POST', '/auth/login', { email: `${who}@demo.test`, password: DEMO_PASSWORD })).body.token;
    }
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const wrong = await call('nobody', 'POST', '/auth/login', { email: 'admin@demo.test', password: 'nope' });
    const unknown = await call('nobody', 'POST', '/auth/login', { email: 'who@demo.test', password: 'nope' });
    expect(wrong).toEqual({ status: 401, body: { error: 'Email or password is wrong' } });
    expect(unknown).toEqual(wrong);
  });

  it('needs a valid token', async () => {
    expect((await call('nobody', 'GET', '/runs')).status).toBe(401);
    tokens.forged = `${tokens.admin!.slice(0, -4)}AAAA`;
    expect((await call('forged', 'GET', '/runs')).status).toBe(401);
  });

  it('never returns password hashes', async () => {
    expect(JSON.stringify((await call('admin', 'GET', '/users')).body)).not.toMatch(/hash/i);
    expect(JSON.stringify((await call('admin', 'GET', '/me')).body)).not.toMatch(/hash/i);
  });

  it('lets a viewer read but not write', async () => {
    expect((await call('viewer', 'GET', '/runs')).status).toBe(200);
    for (const [method, path] of [['POST', '/cases'], ['PATCH', '/cases/1'], ['POST', '/runs'], ['POST', '/runs/import'], ['PUT', '/runs/8/results/6'], ['POST', '/runs/8/close']] as const) {
      expect((await call('viewer', method, path, {})).status, `${method} ${path}`).toBe(403);
    }
  });

  it('lists runs newest first, with counts', async () => {
    const { body } = await call<Run[]>('viewer', 'GET', '/runs');
    expect(body.map((r) => r.id)).toEqual([8, 7, 6, 5, 4, 3, 2, 1]);
    expect(body[0]).toMatchObject({ createdBy: 'Demo Tester', closedAt: null, counts: { passed: 6, failed: 1, blocked: 0, untested: 5 } });
  });

  it('ranks the cases that fail most', async () => {
    const { body } = await call<FailingCase[]>('viewer', 'GET', '/failures');
    expect(body.map((c) => [c.title, c.failed, c.executed])).toEqual([
      ['Discount code changes the total', 6, 8], ['Declined card keeps the basket', 4, 7],
      ['Pay with a saved card', 2, 8], ['Password reset email arrives', 1, 8], ['Filter by size and colour', 1, 8],
    ]);
  });

  it('returns the history of every case for the failure map', async () => {
    const { body } = await call<HistoryCell[]>('viewer', 'GET', '/history');
    expect(body).toHaveLength(96);
    expect(body[0]).toEqual({ runId: 1, caseId: 1, status: 'passed' });
    expect(body.filter((x) => x.caseId === 8).map((x) => x.status)).toEqual(['failed', 'failed', 'passed', 'failed', 'failed', 'passed', 'failed', 'failed']);
  });

  it('adds and edits a test case, and rejects a bad one', async () => {
    const made = await call<TestCase>('tester', 'POST', '/cases', { title: ' Guest checkout ', suite: 'Checkout', priority: 'high' });
    expect(made).toMatchObject({ status: 201, body: { title: 'Guest checkout', steps: '' } });
    const edit = await call<TestCase>('tester', 'PATCH', `/cases/${made.body.id}`, { ...made.body, priority: 'low', steps: 'Go' });
    expect(edit.body).toMatchObject({ id: made.body.id, priority: 'low', steps: 'Go' });
    expect((await call('tester', 'POST', '/cases', { title: '', suite: 'x', priority: 'high' })).body.error).toMatch(/title/);
    expect((await call('tester', 'PATCH', '/cases/9999', { title: 'a', suite: 'b', priority: 'low' })).status).toBe(404);
  });

  it('runs a whole test cycle and then locks it', async () => {
    const { body: run } = await call<RunDetail>('tester', 'POST', '/runs', { name: 'Smoke', environment: 'QA', caseIds: [1, 2, 2] });
    expect(run.counts).toEqual({ untested: 2, passed: 0, failed: 0, blocked: 0 });
    const noNote = await call('tester', 'PUT', `/runs/${run.id}/results/1`, { status: 'failed' });
    expect(noNote).toMatchObject({ status: 400, body: { error: 'note: say what went wrong' } });
    const saved = await call<RunDetail>('tester', 'PUT', `/runs/${run.id}/results/1`, { status: 'failed', note: 'Blank page' });
    expect(saved.body.results[0]).toMatchObject({ status: 'failed', note: 'Blank page', updatedBy: 'Demo Tester' });
    expect((await call('tester', 'PUT', `/runs/${run.id}/results/3`, { status: 'passed' })).status).toBe(404);
    expect((await call<RunDetail>('tester', 'POST', `/runs/${run.id}/close`)).body.closedAt).toBeTruthy();
    expect((await call('tester', 'PUT', `/runs/${run.id}/results/2`, { status: 'passed' })).status).toBe(409);
  });

  it('rejects unknown cases and odd ids', async () => {
    expect((await call('tester', 'POST', '/runs', { name: 'x', environment: 'y', caseIds: [999] })).status).toBe(400);
    for (const id of ['abc', '0', '99999999999', '1;drop']) expect((await call('tester', 'GET', `/runs/${id}`)).status).toBe(404);
  });

  it('imports a Playwright report, reusing cases it already knows', async () => {
    const before = (await call<TestCase[]>('tester', 'GET', '/cases')).body.length;
    const spec = (title: string, status: string, message?: string) => ({ title, tests: [{ status, results: message ? [{ error: { message } }] : [] }] });
    const report = { suites: [{ title: 'shop.spec.ts', specs: [spec('home loads', 'expected')], suites: [{ title: 'Checkout', specs: [
      spec('Pay with a saved card', 'unexpected', '\u001b[31mTimed out\u001b[39m\nmore'), spec('gift wrap', 'flaky'), spec('later', 'skipped')] }] }] };
    const { status, body } = await call<RunDetail>('tester', 'POST', '/runs/import', { name: 'CI 1', environment: 'CI', report });
    expect(status).toBe(201);
    expect(body.counts).toEqual({ passed: 2, failed: 1, untested: 1, blocked: 0 });
    expect(body.results.find((r) => r.caseId === 7)).toMatchObject({ status: 'failed', note: 'Timed out' });
    expect((await call<TestCase[]>('tester', 'GET', '/cases')).body.length).toBe(before + 3);
    expect((await call('tester', 'POST', '/runs/import', { name: 'x', environment: 'y', report: { nope: 1 } })).status).toBe(400);
  });

  it('applies a changed role at once, and protects your own', async () => {
    expect((await call('tester', 'GET', '/users')).status).toBe(403);
    expect((await call<User>('admin', 'PATCH', '/users/2', { role: 'viewer' })).body.role).toBe('viewer');
    expect((await call('tester', 'POST', '/cases', { title: 'a', suite: 'b', priority: 'low' })).status).toBe(403);
    expect((await call('admin', 'PATCH', '/users/1', { role: 'viewer' })).status).toBe(409);
  });
});
