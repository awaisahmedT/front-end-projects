import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('writes a file for a sample, and leaves out tests that are switched off', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Sign in' }).click();
  const file = page.getByLabel('Generated test file');
  await expect(file).toContainText("getByLabel('Password', { exact: true })");
  await page.getByLabel(/main links point/).uncheck();
  await expect(file).not.toContainText('main links');
});
test('loads a web address, and explains a refusal', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Web address', { exact: true }).fill('http://127.0.0.1:4173/');
  await page.getByRole('button', { name: 'Write tests' }).click();
  await expect(page.getByRole('alert')).toContainText('not allowed');
  await page.route('**/api/fetch', (route) => route.fulfill({ json: { url: 'https://real.example/', html: '<html lang="en"><title>Real page</title><h1>Hello</h1></html>' } }));
  await page.getByRole('button', { name: 'Write tests' }).click();
  await expect(page.getByLabel('Generated test file')).toContainText("page.goto('https://real.example/')");
  await expect(page.getByRole('alert')).toHaveCount(0);
});
test('adds AI ideas that fit the page and rejects the rest', async ({ page }) => {
  await page.route('**/api/status', (route) => route.fulfill({ json: { fetch: true, ai: true } }));
  await page.route('**/api/suggest', (route) => route.fulfill({ json: { text: JSON.stringify({ tests: [
    { title: 'quantity above nine is refused', steps: [{ do: 'fill', role: 'spinbutton', name: 'Quantity', value: '10' }, { do: 'invalid', role: 'spinbutton', name: 'Quantity' }] },
    { title: 'pays with a wallet', steps: [{ do: 'click', role: 'button', name: 'Pay with wallet' }] }] }) } }));
  await page.goto('/');
  await page.getByLabel('Access code').fill('x');
  await page.getByRole('button', { name: 'Suggest more' }).click();
  await expect(page.getByLabel(/quantity above nine/)).toBeChecked();
  await expect(page.getByText('“Pay with wallet”, which is not on the page')).toBeVisible();
});
for (const scheme of ['light', 'dark'] as const) test(`no accessibility violations or sideways scroll in ${scheme} mode`, async ({ page }) => {
  await page.emulateMedia({ colorScheme: scheme });
  for (const width of [1200, 360]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Paste HTML' }).click();
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});
