import type { Field, FieldKind, Form, Issue, PageModel } from './model.js';

const clean = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();
const ROLE: Partial<Record<FieldKind, string>> = { number: 'spinbutton', search: 'searchbox', select: 'combobox', checkbox: 'checkbox', radio: 'radio' };

/** A practical subset of the accessible name rules: enough for getByRole and getByLabel to find the element. */
export function nameOf(el: Element): string {
  const doc = el.ownerDocument;
  const ids = el.getAttribute('aria-labelledby');
  if (ids) { const text = clean(ids.split(/\s+/).map((id) => doc.getElementById(id)?.textContent).join(' ')); if (text) return text; }
  const aria = clean(el.getAttribute('aria-label'));
  if (aria) return aria;
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) {
    const type = el.getAttribute('type')?.toLowerCase();
    if (type === 'submit') return clean(el.getAttribute('value')) || 'Submit';
    if (type === 'image') return clean(el.getAttribute('alt'));
    const label = (el.id && [...doc.querySelectorAll('label')].find((l) => l.htmlFor === el.id)) || el.closest('label');
    if (label) {
      const copy = label.cloneNode(true) as Element;
      copy.querySelectorAll('input,select,textarea').forEach((x) => x.remove());
      const text = clean(copy.textContent);
      if (text) return text;
    }
    return clean(el.getAttribute('title')) || clean(el.getAttribute('placeholder'));
  }
  const copy = el.cloneNode(true) as Element;
  copy.querySelectorAll('[aria-hidden=true],[hidden],style,script').forEach((x) => x.remove());
  copy.querySelectorAll('img[alt]').forEach((img) => img.replaceWith(` ${img.getAttribute('alt')} `));
  return clean(copy.textContent) || clean(el.getAttribute('title'));
}

const hidden = (el: Element) => !!el.closest('[hidden],[aria-hidden=true],template,noscript');
const tagOf = (el: Element) => { const copy = el.cloneNode(false) as Element; return copy.outerHTML.replace(/<\/[^>]+>$/, '').slice(0, 140); };

function readField(el: Element, issues: Issue[]): Field | null {
  const type = el.getAttribute('type')?.toLowerCase() ?? 'text';
  if (['hidden', 'submit', 'button', 'reset', 'image', 'file', 'range', 'color'].includes(type) || hidden(el) || el.hasAttribute('disabled')) return null;
  const kinds: FieldKind[] = ['email', 'password', 'tel', 'url', 'number', 'date', 'search', 'checkbox', 'radio'];
  const kind: FieldKind = el.tagName === 'SELECT' ? 'select' : el.tagName === 'TEXTAREA' ? 'textarea' : kinds.find((k) => k === type) ?? 'text';
  const name = nameOf(el);
  if (!name) { issues.push({ problem: 'This field has no label, so no reliable test can target it', element: tagOf(el) }); return null; }
  if (name === clean(el.getAttribute('placeholder'))) issues.push({ problem: `“${name}” is only a placeholder, which disappears while typing. Add a label`, element: tagOf(el) });
  const options = el.tagName === 'SELECT' ? [...el.querySelectorAll('option')].filter((o) => (o.getAttribute('value') ?? clean(o.textContent)) !== '' && !o.hasAttribute('disabled')).map((o) => clean(o.textContent)) : [];
  const minLength = Number(el.getAttribute('minlength')) || undefined;
  return {
    name, kind, options, minLength, role: ROLE[kind] ?? 'textbox',
    required: el.hasAttribute('required'), pattern: el.hasAttribute('pattern'),
    min: el.getAttribute('min') ?? undefined, max: el.getAttribute('max') ?? undefined,
  };
}

export function analyse(doc: Document, url: string): PageModel {
  const issues: Issue[] = [];
  const all = (selector: string, root: ParentNode = doc) => [...root.querySelectorAll(selector)].filter((el) => !hidden(el));

  const headings = all('h1,h2,h3').map((h) => ({ level: Number(h.tagName[1]), name: nameOf(h) })).filter((h) => h.name);
  if (!headings.some((h) => h.level === 1)) issues.push({ problem: 'The page has no main heading (h1)', element: '<body>' });
  if (!doc.documentElement.getAttribute('lang')) issues.push({ problem: 'The page does not say which language it is in', element: '<html>' });
  for (const img of all('img:not([alt])')) issues.push({ problem: 'This image has no alt text', element: tagOf(img) });

  const forms = all('form').map((form, i): Form => {
    const submit = all('button:not([type]),button[type=submit],input[type=submit]', form).map(nameOf).find(Boolean) ?? null;
    if (!submit) issues.push({ problem: 'This form has no named submit button', element: tagOf(form) });
    const heading = form.querySelector('h1,h2,h3,legend');
    const name = clean(form.getAttribute('aria-label')) || (heading ? nameOf(heading) : '') || (submit ? `${submit} form` : `Form ${i + 1}`);
    return { name, submit, fields: all('input,select,textarea', form).map((el) => readField(el, issues)).filter((f): f is Field => f !== null) };
  });

  const links = new Map<string, string>();
  for (const a of all('a[href]')) {
    const name = nameOf(a);
    if (!name) issues.push({ problem: 'This link has no text, so screen readers cannot announce it', element: tagOf(a) });
    else if (!links.has(name)) links.set(name, a.getAttribute('href')!);
  }
  const buttons = [...new Set(all('button,input[type=submit],[role=button]').map((b) => {
    const name = nameOf(b);
    if (!name) issues.push({ problem: 'This button has no name, so screen readers cannot announce it', element: tagOf(b) });
    return name;
  }).filter(Boolean))];

  return { url, title: clean(doc.title), headings, forms, links: [...links].map(([name, href]) => ({ name, href })), buttons, issues };
}
