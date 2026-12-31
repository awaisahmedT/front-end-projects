import type { FailingCase, HistoryCell, Repo, Result, Run, RunDetail, StoredUser, TestCase, User } from './types.js';

export type Query = <T>(sql: string, params?: unknown[]) => Promise<T[]>;

const USER = 'id, email, name, role';
const RUN = `
  select r.id, r.name, r.environment, u.name as "createdBy", r.created_at as "createdAt", r.closed_at as "closedAt",
    json_build_object(
      'untested', count(*) filter (where s.status = 'untested'),
      'passed',   count(*) filter (where s.status = 'passed'),
      'failed',   count(*) filter (where s.status = 'failed'),
      'blocked',  count(*) filter (where s.status = 'blocked')) as counts
  from runs r join users u on u.id = r.created_by left join results s on s.run_id = r.id`;

const iso = (value: unknown) => (value ? new Date(value as string).toISOString() : null);
const toRun = (row: Run): Run => ({ ...row, createdAt: iso(row.createdAt)!, closedAt: iso(row.closedAt) });

/** PostgreSQL storage. Takes a query function, so node-postgres and PGlite both work. */
export function pgRepo(query: Query): Repo {
  const one = async <T>(sql: string, params?: unknown[]) => (await query<T>(sql, params))[0] ?? null;

  const getRun = async (id: number): Promise<RunDetail | null> => {
    const run = await one<Run>(`${RUN} where r.id = $1 group by r.id, u.name`, [id]);
    if (!run) return null;
    const results = await query<Result>(
      `select c.id as "caseId", c.title, c.suite, c.priority, c.steps, s.status, s.note,
              u.name as "updatedBy", s.updated_at as "updatedAt"
       from results s join test_cases c on c.id = s.case_id left join users u on u.id = s.updated_by
       where s.run_id = $1 order by c.suite, c.id`, [id]);
    return { ...toRun(run), results: results.map((r) => ({ ...r, updatedAt: iso(r.updatedAt) })) };
  };

  return {
    userByEmail: (email) => one<StoredUser>(`select ${USER}, password_hash as "passwordHash" from users where email = $1`, [email]),
    userById: (id) => one<User>(`select ${USER} from users where id = $1`, [id]),
    listUsers: () => query<User>(`select ${USER} from users order by id`),
    addUser: async (u) => (await one<User>(
      `insert into users (email, name, role, password_hash) values ($1, $2, $3, $4) returning ${USER}`,
      [u.email, u.name, u.role, u.passwordHash]))!,
    setRole: (id, role) => one<User>(`update users set role = $2 where id = $1 returning ${USER}`, [id, role]),
    listCases: () => query<TestCase>('select * from test_cases order by id'),
    addCase: async (c) => (await one<TestCase>(
      'insert into test_cases (title, suite, priority, steps) values ($1, $2, $3, $4) returning *',
      [c.title, c.suite, c.priority, c.steps]))!,
    updateCase: (id, p) => one<TestCase>(
      `update test_cases set title = coalesce($2, title), suite = coalesce($3, suite),
         priority = coalesce($4, priority), steps = coalesce($5, steps) where id = $1 returning *`,
      [id, p.title ?? null, p.suite ?? null, p.priority ?? null, p.steps ?? null]),
    listRuns: async () => (await query<Run>(`${RUN} group by r.id, u.name order by r.created_at desc, r.id desc`)).map(toRun),
    getRun,
    // One statement, so a run can never be saved without its results.
    addRun: async (input) => {
      const createdAt = input.createdAt ?? new Date().toISOString();
      const row = await one<{ id: number }>(
        `with run as (
           insert into runs (name, environment, created_by, created_at) values ($1, $2, $3, $4) returning id
         ), rows as (
           insert into results (run_id, case_id, status, note, updated_by, updated_at)
           select run.id, r."caseId", r.status, r.note,
                  case when r.status = 'untested' then null else $3::int end,
                  case when r.status = 'untested' then null else $4::timestamptz end
           from run, json_to_recordset($5::json) as r("caseId" int, status text, note text)
         ) select id from run`,
        [input.name, input.environment, input.createdBy, createdAt,
          JSON.stringify(input.results.map((r) => ({ caseId: r.caseId, status: r.status ?? 'untested', note: r.note ?? '' })))]);
      return (await getRun(row!.id))!;
    },
    setResult: async (runId, caseId, status, note, userId) => (await query(
      `update results s set status = $3, note = $4, updated_by = $5, updated_at = now()
       from runs r where r.id = s.run_id and s.run_id = $1 and s.case_id = $2 and r.closed_at is null returning s.case_id`,
      [runId, caseId, status, note, userId])).length > 0,
    closeRun: async (id) => {
      await query('update runs set closed_at = coalesce(closed_at, now()) where id = $1', [id]);
      return getRun(id);
    },
    history: (limit) => query<HistoryCell>(
      `select run_id as "runId", case_id as "caseId", status from results
       where run_id in (select id from runs order by created_at desc, id desc limit $1) order by run_id, case_id`, [limit]),
    topFailures: (limit) => query<FailingCase>(
      `select c.id as "caseId", c.title, c.suite,
              (count(*) filter (where s.status = 'failed'))::int as failed, count(*)::int as executed
       from results s join test_cases c on c.id = s.case_id where s.status <> 'untested'
       group by c.id having count(*) filter (where s.status = 'failed') > 0
       order by failed desc, c.id limit $1`, [limit]),
  };
}
