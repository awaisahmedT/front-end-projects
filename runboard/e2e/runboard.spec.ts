import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function open(page: Page, role: 'admin' | 'tester' | 'viewer') {
  await page.goto('/');
  await page.getByLabel('Email').fill(`${role}@demo.test`);
  await page.getByLabel('Password').fill('demo-pass');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('failed in');
}
const go = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name }).click();

test('a wrong password is explained', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Email').fill('tester@demo.test');
  await page.getByLabel('Password').fill('wrong');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/Email or password is wrong/);
});

test('a tester starts a run, records results and closes it', async ({ page }) => {
  await open(page, 'tester');
  await go(page, 'Runs');
  await page.getByRole('button', { name: 'New run' }).click();
  await page.getByLabel('Name').fill('E2E run');
  for (const suite of ['Accounts', 'Catalogue', 'Orders']) await page.getByLabel(new RegExp(`^${suite}`)).uncheck();
  await page.getByRole('button', { name: 'Start run with 4 cases' }).click();
  await expect(page.getByRole('heading', { name: 'E2E run' })).toBeVisible();

  await page.getByRole('group', { name: 'Result for Pay with a saved card' }).getByRole('button', { name: 'Pass' }).click();
  await page.getByRole('group', { name: 'Result for Discount code' }).getByRole('button', { name: 'Fail' }).click();
  await page.getByLabel('What went wrong?').fill('Total did not change');
  await page.getByRole('button', { name: 'Save failure' }).click();
  await expect(page.getByText('Total did not change')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Not run 2' })).toBeVisible();

  await page.getByRole('button', { name: 'Close run' }).click();
  await expect(page.getByText('results are locked')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pass', exact: true })).toHaveCount(0);
});

test('a Playwright report becomes a run', async ({ page }) => {
  await open(page, 'tester');
  await go(page, 'Runs');
  await page.getByRole('button', { name: 'Import Playwright report' }).click();
  await page.getByLabel('Or paste the JSON').fill('nope');
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('not valid JSON');
  await page.getByRole('button', { name: 'Use a sample report' }).click();
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'CI build' })).toBeVisible();
  await expect(page.getByText('Expected "$45.00", received "$40.00"')).toBeVisible();
});

test('a viewer can look but not change anything', async ({ page }) => {
  await open(page, 'viewer');
  await expect(page.getByRole('link', { name: 'Team' })).toHaveCount(0);
  await go(page, 'Test cases');
  await expect(page.getByText('Sign in with a valid account')).toBeVisible();
  await expect(page.getByRole('button', { name: /New case|Edit/ })).toHaveCount(0);
});

test('an admin edits a case and changes a role', async ({ page }) => {
  await open(page, 'admin');
  await go(page, 'Test cases');
  await page.getByRole('button', { name: 'Edit Search finds a product by name' }).click();
  await page.getByLabel('Title', { exact: true }).fill('Search finds a product by its code');
  await page.getByRole('button', { name: 'Save case' }).click();
  await expect(page.getByText('Search finds a product by its code')).toBeVisible();
  await page.getByRole('button', { name: 'New case' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'New case' })).toBeFocused();
  await go(page, 'Team');
  await page.getByLabel('Role for Demo Viewer').selectOption('tester');
  await expect(page.getByLabel('Role for Demo Viewer')).toHaveValue('tester');
  await expect(page.getByLabel('Role for Demo Admin')).toBeDisabled();
  await page.getByLabel('Role for Demo Viewer').selectOption('viewer');
});

for (const scheme of ['light', 'dark'] as const) test(`no accessibility violations or sideways scroll in ${scheme} mode`, async ({ page }) => {
  await page.emulateMedia({ colorScheme: scheme });
  const check = async () => {
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  };
  await page.goto('/');
  await expect(page.getByLabel('Email')).toBeVisible();
  await check();
  await open(page, 'admin');
  await check();
  await page.setViewportSize({ width: 360, height: 740 });
  for (const name of ['Overview', 'Runs', 'Test cases', 'Team']) { await go(page, name); await expect(page.getByRole('heading', { level: 1 })).toBeVisible(); await page.waitForTimeout(200); await check(); }
  await page.goto('/#run-8');
});
