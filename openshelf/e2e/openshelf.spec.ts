import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Open Library is replaced here, so the tests are repeatable and do not load a free public service.
const books = (q: string, page: number) => Array.from({ length: 24 }, (_, i) => ({ key: `/works/${q}-${page}-${i}`, title: `${q} book ${(page - 1) * 24 + i + 1}`, author_name: ['Sam Example'], first_publish_year: 1980 + i, edition_count: i + 1, ebook_access: i ? 'no_ebook' : 'public' }));
async function fake(page: Page, answer?: (q: string, n: number) => { status?: number; json?: unknown; delay?: number } | 'offline') {
  await page.route('https://openlibrary.org/search.json**', async (route) => {
    const p = new URL(route.request().url()).searchParams;
    const [q, n] = [p.get('q')!, Number(p.get('page'))];
    const custom = answer?.(q, n);
    if (custom === 'offline') return route.abort();
    if (custom?.delay) await new Promise((r) => setTimeout(r, custom.delay));
    await route.fulfill({ status: custom?.status ?? 200, headers: { 'Access-Control-Allow-Origin': '*' }, json: custom?.json ?? { numFound: 60, docs: books(q, n) } }).catch(() => {});
  });
}
const search = async (page: Page, text: string) => { await page.getByRole('searchbox').fill(text); await page.getByRole('searchbox').press('Enter'); };

test('searches, keeps the address in step and works with Back', async ({ page }) => {
  await fake(page);
  await page.goto('/?q=dune&sort=old');
  await expect(page.getByRole('status')).toHaveText('60 books for dune, showing 24');
  await expect(page.getByLabel('Sort')).toHaveValue('old');
  await search(page, 'emma');
  await expect(page.getByRole('button', { name: /emma book 1 / })).toBeVisible();
  await expect(page).toHaveURL(/q=emma/);
  await page.goBack();
  await expect(page.getByRole('status')).toContainText('for dune');
});
test('a slow old answer never replaces a newer one', async ({ page }) => {
  await fake(page, (q) => (q === 'slow' ? { delay: 900 } : {}));
  await page.goto('/?q=slow');
  await search(page, 'fast');
  await expect(page.getByRole('status')).toContainText('for fast');
  await page.waitForTimeout(1200);
  await expect(page.getByRole('status')).toContainText('for fast');
});
test('loading more moves focus to the first new book', async ({ page }) => {
  await fake(page);
  await page.goto('/?q=dune');
  await page.getByRole('button', { name: 'Load more books' }).press('Enter');
  await expect(page.getByRole('button', { name: /dune book 25 / })).toBeFocused();
  await expect(page.getByRole('status')).toContainText('showing 48');
});
test('explains a failure and recovers', async ({ page }) => {
  let broken = true;
  await fake(page, () => (broken ? 'offline' : {}));
  await page.goto('/?q=dune');
  await expect(page.getByRole('alert')).toContainText('cannot be reached');
  broken = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('status')).toContainText('60 books');
  await expect(page.getByRole('alert')).toHaveCount(0);
});
test('says so when nothing matches', async ({ page }) => {
  await fake(page, () => ({ json: { numFound: 0, docs: [] } }));
  await page.goto('/?q=zzz');
  await expect(page.getByRole('status')).toHaveText('No books for zzz');
  await expect(page.getByText('Check the spelling')).toBeVisible();
});
test('the shelf works by keyboard and survives a reload', async ({ page }) => {
  await fake(page);
  await page.goto('/?q=dune');
  const book = page.getByRole('button', { name: /dune book 2 / });
  await book.press('Enter');
  await page.getByRole('radio', { name: 'Reading' }).check();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(book).toBeFocused();
  await page.reload();
  await page.getByRole('button', { name: 'My shelf (1)' }).click();
  await expect(page.locator('main').getByText('dune book 2', { exact: true }).last()).toBeVisible();
  await page.getByLabel('Show').selectOption('Finished');
  await expect(page.getByText('Nothing under “Finished” yet')).toBeVisible();
});
for (const scheme of ['light', 'dark'] as const) test(`no accessibility violations or sideways scroll in ${scheme} mode`, async ({ page }) => {
  await fake(page);
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
  for (const width of [1200, 360]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/?q=dune');
    await expect(page.getByRole('status')).toContainText('60 books');
    const check = async () => {
      expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    };
    await check();
    await page.getByRole('button', { name: /dune book 2 / }).click();
    await check();
  }
});
