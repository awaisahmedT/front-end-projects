import type { Field, PageModel, Step, TestCase } from './model.js';

export function sample(field: Field): string {
  const label = field.name.toLowerCase();
  switch (field.kind) {
    case 'email': return 'alex@example.com';
    case 'password': return 'Correct-horse-9'.padEnd(field.minLength ?? 0, 'x');
    case 'tel': return '+1 202 555 0143';
    case 'url': return 'https://example.com';
    case 'number': return field.min ?? (field.max && Number(field.max) < 1 ? field.max : '1');
    case 'date': return field.min ?? field.max ?? '2030-01-15';
    case 'select': return field.options[0] ?? '';
    case 'textarea': return 'A short message for this test.'.padEnd(field.minLength ?? 0, '.');
    default: {
      const text = /first/.test(label) ? 'Alex' : /last|surname/.test(label) ? 'Morgan' : /name/.test(label) ? 'Alex Morgan'
        : /post|zip/.test(label) ? '90210' : /city|town/.test(label) ? 'Springfield' : /address|street/.test(label) ? '12 Example Street' : 'Example';
      return text.padEnd(field.minLength ?? 0, 'x');
    }
  }
}
const fillStep = (f: Field): Step => f.kind === 'select' ? { do: 'select', name: f.name, value: sample(f) }
  : f.kind === 'checkbox' || f.kind === 'radio' ? { do: 'check', role: f.role, name: f.name }
  : { do: 'fill', role: f.role, name: f.name, value: sample(f) };
const isText = (f: Field) => !['select', 'checkbox', 'radio'].includes(f.kind);

/** Rule-based tests. Each checks only what the page itself promises, so they should pass on a healthy page. */
export function generate(page: PageModel): TestCase[] {
  const cases: Omit<TestCase, 'id'>[] = [];
  const h1 = page.headings.find((h) => h.level === 1);
  const basics: Step[] = [];
  if (page.title) basics.push({ do: 'title', value: page.title });
  if (h1) basics.push({ do: 'see', role: 'heading', name: h1.name });
  if (basics.length) cases.push({ title: 'page loads with its title and main heading', kind: 'Page', steps: basics });

  for (const form of page.forms) {
    const required = form.fields.filter((f) => f.required);
    // One radio button of a group is enough. The first is used.
    const fields = form.fields.filter((f, i) => f.kind !== 'radio' || !form.fields.slice(0, i).some((x) => x.kind === 'radio'));
    if (!fields.length) continue;
    if (form.submit && required.length) {
      cases.push({ title: `${form.name}: required fields stop an empty form`, kind: 'Form',
        steps: [{ do: 'click', role: 'button', name: form.submit }, ...required.filter((f) => f.kind !== 'select').map((f): Step => ({ do: 'invalid', role: f.role, name: f.name }))] });
    }
    const email = fields.find((f) => f.kind === 'email');
    if (email) cases.push({ title: `${form.name}: rejects a badly written email`, kind: 'Form',
      steps: [{ do: 'fill', role: email.role, name: email.name, value: 'not-an-email' }, { do: 'invalid', role: email.role, name: email.name }] });
    cases.push({ title: `${form.name}: accepts valid details`, kind: 'Form',
      steps: [...fields.map(fillStep), ...fields.filter((f) => isText(f) && !f.pattern).map((f): Step => ({ do: 'valid', role: f.role, name: f.name }))],
      todo: form.submit ? `Click “${form.submit}”, then check what your app should show. Only you know the right outcome.` : undefined });
  }
  const links = page.links.filter((l) => !/^(javascript:|#$)/i.test(l.href)).slice(0, 8);
  if (links.length) cases.push({ title: 'main links point to the right place', kind: 'Links', steps: links.map((l) => ({ do: 'href', name: l.name, value: l.href })) });
  return cases.map((c, i) => ({ ...c, id: `r${i + 1}` }));
}

/** Everything from the page becomes a quoted string here, so page text can never turn into code. */
const q = (text: string) => `'${JSON.stringify(text).slice(1, -1).replace(/\\"/g, '"').replace(/'/g, "\\'").replace(/[\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16)}`)}'`;
const by = (role: string, name: string) => `page.getByRole(${q(role)}, { name: ${q(name)}, exact: true })`;
// Password and date inputs have no role that Playwright can find them by.
const field = (page: PageModel, role: string, name: string) => {
  const known = page.forms.flatMap((f) => f.fields).find((f) => f.name === name && f.role === role);
  return known?.kind === 'password' || known?.kind === 'date' ? `page.getByLabel(${q(name)}, { exact: true })` : by(role, name);
};
const validity = (locator: string, expected: boolean) => `expect(await ${locator}.evaluate((el: HTMLInputElement) => el.checkValidity())).toBe(${expected});`;

function line(step: Step, page: PageModel): string {
  switch (step.do) {
    case 'fill': return `await ${field(page, step.role, step.name)}.fill(${q(step.value)});`;
    case 'select': return `await ${by('combobox', step.name)}.selectOption({ label: ${q(step.value)} });`;
    case 'check': return `await ${by(step.role, step.name)}.check();`;
    case 'click': return `await ${by(step.role, step.name)}.click();`;
    case 'see': return `await expect(${by(step.role, step.name)}.first()).toBeVisible();`;
    case 'value': return `await expect(${field(page, step.role, step.name)}).toHaveValue(${q(step.value)});`;
    case 'invalid': return validity(field(page, step.role, step.name), false);
    case 'valid': return validity(field(page, step.role, step.name), true);
    case 'title': return `await expect(page).toHaveTitle(${q(step.value)});`;
    case 'href': return `await expect(${by('link', step.name)}.first()).toHaveAttribute('href', ${q(step.value)});`;
  }
}

export function toSpec(page: PageModel, cases: TestCase[]): string {
  const tests = cases.map((c) => [
    `  test(${q(c.title)}, async ({ page }) => {`,
    ...c.steps.map((s) => `    ${line(s, page)}`),
    ...(c.todo ? [`    // TODO: ${c.todo.replace(/\s+/g, ' ')}`] : []), '  });'].join('\n'));
  return `import { expect, test } from '@playwright/test';\n\ntest.describe(${q(page.title || 'Page')}, () => {\n  test.beforeEach(async ({ page }) => {\n    await page.goto(${q(page.url)});\n  });\n\n${tests.join('\n\n')}\n});\n`;
}
