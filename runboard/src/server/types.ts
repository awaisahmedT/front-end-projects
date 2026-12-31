export const ROLES = ['admin', 'tester', 'viewer'] as const;
export const PRIORITIES = ['high', 'medium', 'low'] as const;
export const STATUSES = ['untested', 'passed', 'failed', 'blocked'] as const;
export type Role = (typeof ROLES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type Status = (typeof STATUSES)[number];

export interface User { id: number; email: string; name: string; role: Role }
export interface StoredUser extends User { passwordHash: string }
export interface TestCase { id: number; title: string; suite: string; priority: Priority; steps: string }
export type Counts = Record<Status, number>;
export interface Run {
  id: number; name: string; environment: string; createdBy: string;
  createdAt: string; closedAt: string | null; counts: Counts;
}
export interface Result {
  caseId: number; title: string; suite: string; priority: Priority; steps: string;
  status: Status; note: string; updatedBy: string | null; updatedAt: string | null;
}
export interface RunDetail extends Run { results: Result[] }
/** How often a case failed across the runs in which it was actually executed. */
export interface FailingCase { caseId: number; title: string; suite: string; failed: number; executed: number }

/** One square of the failure map: how one case did in one run. */
export interface HistoryCell { runId: number; caseId: number; status: Status }

export interface NewCase { title: string; suite: string; priority: Priority; steps: string }
export interface NewRun {
  name: string; environment: string; createdBy: number; createdAt?: string;
  results: { caseId: number; status?: Status; note?: string }[];
}

/** Storage contract. Both implementations are held to the same tests in tests/api.test.ts. */
export interface Repo {
  userByEmail(email: string): Promise<StoredUser | null>;
  userById(id: number): Promise<User | null>;
  listUsers(): Promise<User[]>;
  addUser(user: Omit<StoredUser, 'id'>): Promise<User>;
  setRole(id: number, role: Role): Promise<User | null>;
  listCases(): Promise<TestCase[]>;
  addCase(input: NewCase): Promise<TestCase>;
  updateCase(id: number, patch: Partial<NewCase>): Promise<TestCase | null>;
  listRuns(): Promise<Run[]>;
  getRun(id: number): Promise<RunDetail | null>;
  addRun(input: NewRun): Promise<RunDetail>;
  /** Resolves false if the run is closed or the case is not part of it. */
  setResult(runId: number, caseId: number, status: Status, note: string, userId: number): Promise<boolean>;
  closeRun(id: number): Promise<RunDetail | null>;
  topFailures(limit: number): Promise<FailingCase[]>;
  /** Every result in the newest runs, ordered by run and then case. */
  history(runs: number): Promise<HistoryCell[]>;
}
