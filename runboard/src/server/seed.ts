import { hashPassword } from './password.js';
import type { Priority, Repo, Status } from './types.js';

export const DEMO_PASSWORD = 'demo-pass';
export const DEMO_USERS = [
  { email: 'admin@demo.test', name: 'Demo Admin', role: 'admin' },
  { email: 'tester@demo.test', name: 'Demo Tester', role: 'tester' },
  { email: 'viewer@demo.test', name: 'Demo Viewer', role: 'viewer' },
] as const;

const CASES: [string, string, Priority, string][] = [
  ['Sign in with a valid account', 'Accounts', 'high', '1. Open the sign-in page\n2. Enter a valid email and password\n3. The account page opens'],
  ['Wrong password shows an error', 'Accounts', 'high', '1. Enter a valid email with a wrong password\n2. An error appears and the email stays filled in'],
  ['Password reset email arrives', 'Accounts', 'medium', '1. Request a reset\n2. The email arrives within two minutes\n3. The link works once'],
  ['Search finds a product by name', 'Catalogue', 'high', '1. Search for an exact product name\n2. It is the first result'],
  ['Filter by size and colour', 'Catalogue', 'medium', '1. Apply both filters\n2. Every result matches both'],
  ['Out-of-stock items cannot be added', 'Catalogue', 'medium', '1. Open a sold-out product\n2. The add button is disabled'],
  ['Pay with a saved card', 'Checkout', 'high', '1. Choose the saved card\n2. Place the order\n3. The confirmation shows the right total'],
  ['Discount code changes the total', 'Checkout', 'high', '1. Apply a valid code\n2. The total drops by the right amount'],
  ['Declined card keeps the basket', 'Checkout', 'high', '1. Pay with a declined card\n2. An error appears\n3. The basket is unchanged'],
  ['Address form checks the postcode', 'Checkout', 'low', '1. Enter an invalid postcode\n2. A message appears beside the field'],
  ['Cancel an order before dispatch', 'Orders', 'medium', '1. Cancel a new order\n2. The status changes to Cancelled'],
  ['Order history loads 50 orders', 'Orders', 'low', '1. Open history on an account with 50 orders\n2. The page is usable within three seconds'],
];
// One letter per case above: p passed, f failed, b blocked, - not run yet.
const RUNS: [string, string, number, string][] = [
  ['Release 2.1 regression', 'Staging', 41, 'ppfpppfffpbp'],
  ['Release 2.2 regression', 'Staging', 34, 'pppppfpffppp'],
  ['Hotfix 2.2.1 smoke test', 'Production', 30, 'ppppppppfppp'],
  ['Release 2.3 regression', 'Staging', 23, 'ppppfpffppfp'],
  ['Release 2.4 regression', 'Staging', 15, 'pppppppfpppb'],
  ['Hotfix 2.4.1 smoke test', 'Production', 11, 'pppppppppppp'],
  ['Release 2.5 regression', 'Staging', 5, 'pppppppffppp'],
  ['Release 2.6 regression', 'Staging', 0, 'ppppp-pf----'],
];
const STATUS: Record<string, Status> = { p: 'passed', f: 'failed', b: 'blocked', '-': 'untested' };
const NOTES: Record<number, string> = {
  2: 'Email took nine minutes', 4: 'Size filter ignored', 5: 'Add button still enabled', 6: 'Confirmation shows the old total',
  7: 'Discount applied twice', 8: 'Basket emptied after the decline', 10: 'Status stayed on Processing',
};

/** Sample data for the demo. Every name and result here is made up. */
export async function seedDemo(repo: Repo, iterations?: number) {
  const passwordHash = await hashPassword(DEMO_PASSWORD, iterations);
  const users = [];
  for (const user of DEMO_USERS) users.push(await repo.addUser({ ...user, passwordHash }));
  const ids: number[] = [];
  for (const [title, suite, priority, steps] of CASES) ids.push((await repo.addCase({ title, suite, priority, steps })).id);
  for (const [name, environment, daysAgo, marks] of RUNS) {
    const run = await repo.addRun({
      name, environment, createdBy: users[1]!.id, createdAt: new Date(Date.now() - daysAgo * 86_400_000 - 3_600_000).toISOString(),
      results: [...marks].map((mark, i) => ({ caseId: ids[i]!, status: STATUS[mark]!, note: mark === 'f' ? NOTES[i]! : mark === 'b' ? 'Test data missing' : '' })),
    });
    if (daysAgo) await repo.closeRun(run.id);
  }
}
