import type { Counts, NewRun, Repo, Result, Run, RunDetail, Status, StoredUser, TestCase, User } from './types.js';

interface Row { caseId: number; status: Status; note: string; updatedBy: number | null; updatedAt: string | null }
interface RunRow { id: number; name: string; environment: string; createdBy: number; createdAt: string; closedAt: string | null; rows: Row[] }

const publicUser = ({ passwordHash: _, ...user }: StoredUser): User => user;

/** In-memory storage for the browser demo and for fast tests. */
export function memoryRepo(): Repo {
  const users: StoredUser[] = [];
  const cases: TestCase[] = [];
  const runs: RunRow[] = [];
  const nameOf = (id: number | null) => users.find((u) => u.id === id)?.name ?? null;

  const summary = (run: RunRow): Run => {
    const counts: Counts = { untested: 0, passed: 0, failed: 0, blocked: 0 };
    for (const row of run.rows) counts[row.status]++;
    const { rows: _, createdBy, ...rest } = run;
    return { ...rest, createdBy: nameOf(createdBy) ?? 'Unknown', counts };
  };
  const detail = (run: RunRow): RunDetail => ({
    ...summary(run),
    results: run.rows
      .map((row): Result => {
        const { id, ...testCase } = cases.find((c) => c.id === row.caseId)!;
        return { ...testCase, caseId: id, status: row.status, note: row.note, updatedBy: nameOf(row.updatedBy), updatedAt: row.updatedAt };
      })
      .sort((a, b) => a.suite.localeCompare(b.suite) || a.caseId - b.caseId),
  });

  return {
    async userByEmail(email) { return users.find((u) => u.email === email) ?? null; },
    async userById(id) { const u = users.find((x) => x.id === id); return u ? publicUser(u) : null; },
    async listUsers() { return users.map(publicUser); },
    async addUser(input) { const u = { ...input, id: users.length + 1 }; users.push(u); return publicUser(u); },
    async setRole(id, role) {
      const u = users.find((x) => x.id === id);
      if (!u) return null;
      u.role = role;
      return publicUser(u);
    },
    async listCases() { return cases.map((c) => ({ ...c })); },
    async addCase(input) { const c = { ...input, id: cases.length + 1 }; cases.push(c); return { ...c }; },
    async updateCase(id, patch) {
      const c = cases.find((x) => x.id === id);
      return c ? { ...Object.assign(c, patch) } : null;
    },
    async listRuns() { return [...runs].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id).map(summary); },
    async getRun(id) { const r = runs.find((x) => x.id === id); return r ? detail(r) : null; },
    async addRun(input: NewRun) {
      const createdAt = input.createdAt ?? new Date().toISOString();
      const run: RunRow = {
        id: runs.length + 1, name: input.name, environment: input.environment, createdBy: input.createdBy, createdAt, closedAt: null,
        rows: input.results.map(({ caseId, status = 'untested', note = '' }) => ({
          caseId, status, note,
          updatedBy: status === 'untested' ? null : input.createdBy,
          updatedAt: status === 'untested' ? null : createdAt,
        })),
      };
      runs.push(run);
      return detail(run);
    },
    async setResult(runId, caseId, status, note, userId) {
      const run = runs.find((r) => r.id === runId);
      const row = run?.rows.find((r) => r.caseId === caseId);
      if (!run || run.closedAt || !row) return false;
      Object.assign(row, { status, note, updatedBy: userId, updatedAt: new Date().toISOString() });
      return true;
    },
    async closeRun(id) {
      const run = runs.find((r) => r.id === id);
      if (!run) return null;
      run.closedAt ??= new Date().toISOString();
      return detail(run);
    },
    async history(limit) {
      return [...runs].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id).slice(0, limit)
        .flatMap((r) => r.rows.map((row) => ({ runId: r.id, caseId: row.caseId, status: row.status })))
        .sort((a, b) => a.runId - b.runId || a.caseId - b.caseId);
    },
    async topFailures(limit) {
      return cases
        .map((c) => {
          const rows = runs.flatMap((r) => r.rows).filter((r) => r.caseId === c.id && r.status !== 'untested');
          return { caseId: c.id, title: c.title, suite: c.suite, failed: rows.filter((r) => r.status === 'failed').length, executed: rows.length };
        })
        .filter((c) => c.failed > 0)
        .sort((a, b) => b.failed - a.failed || a.caseId - b.caseId)
        .slice(0, limit);
    },
  };
}
