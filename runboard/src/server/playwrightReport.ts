import { z } from 'zod';
import type { Status } from './types.js';

// Only the parts of Playwright's JSON reporter output that are used here.
const Spec = z.object({
  title: z.string(),
  tests: z.array(z.object({
    status: z.enum(['expected', 'unexpected', 'flaky', 'skipped']),
    results: z.array(z.object({ error: z.object({ message: z.string().optional() }).optional() })).default([]),
  })),
});
interface Suite { title: string; specs?: z.infer<typeof Spec>[]; suites?: Suite[] }
const Suite: z.ZodType<Suite> = z.lazy(() => z.object({
  title: z.string(), specs: z.array(Spec).optional(), suites: z.array(Suite).optional(),
}));
export const PlaywrightReport = z.object({ suites: z.array(Suite).min(1) });

export interface Imported { title: string; suite: string; status: Status; note: string }

const ansi = /\u001b\[[0-9;]*m/g;

/** Flattens a report. The innermost describe block, or else the file, becomes the suite. */
export function readReport(report: z.infer<typeof PlaywrightReport>): Imported[] {
  const found = new Map<string, Imported>();
  const visit = (suite: Suite) => {
    for (const spec of suite.specs ?? []) {
      const states = spec.tests.map((t) => t.status);
      // The same spec can run in several browsers: one failure fails the case.
      const status: Status = states.includes('unexpected') ? 'failed'
        : states.some((s) => s === 'expected' || s === 'flaky') ? 'passed' : 'untested';
      const error = spec.tests.flatMap((t) => t.results).find((r) => r.error?.message)?.error?.message;
      const note = status === 'failed' ? (error ?? '').replace(ansi, '').split('\n')[0]!.slice(0, 300)
        : states.includes('flaky') ? 'Flaky: passed on retry' : '';
      found.set(`${suite.title}\n${spec.title}`, { title: spec.title.slice(0, 160), suite: (suite.title || 'Imported').slice(0, 60), status, note });
    }
    suite.suites?.forEach(visit);
  };
  report.suites.forEach(visit);
  return [...found.values()];
}
