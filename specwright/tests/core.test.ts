import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { readReply } from '../src/core/ai.js';
import { analyse } from '../src/core/analyse.js';
import { generate, toSpec } from '../src/core/generate.js';
import { SAMPLES } from '../src/core/samples.js';

const read = (html: string, url = 'https://x.test/') => analyse(new JSDOM(html).window.document, url);
const form = (inner: string) => read(`<html lang=en><h1>T</h1><form>${inner}<button>Go</button></form>`).forms[0]!;

describe('reading a page', () => {
  it('finds names from every kind of label', () => {
    const { fields } = form(`<label for=a>For</label><input id=a><label>Wrapped <input></label><input aria-label=Aria>
      <b id=x>By</b><b id=y>id</b><input aria-labelledby="x y"><input placeholder=Hint><input type=hidden><input disabled aria-label=Off>`);
    expect(fields.map((f) => f.name)).toEqual(['For', 'Wrapped', 'Aria', 'By id', 'Hint']);
  });
  it('reports what makes a page hard to test', () => {
    const { issues } = read('<form><input><input placeholder=Hint></form><img src=a><a href=/x></a><button><svg></svg></button>');
    expect(issues.map((i) => i.problem).join('\n')).toMatch(/no main heading[\s\S]*language[\s\S]*image has no alt[\s\S]*no named submit[\s\S]*no label[\s\S]*only a placeholder[\s\S]*link has no text[\s\S]*button has no name/);
  });
  it('leaves out the empty choice of a select', () => {
    expect(form('<select aria-label=C><option value="">Pick</option><option>One</option></select>').fields[0]!.options).toEqual(['One']);
  });
});

describe('writing tests', () => {
  it('covers the checkout sample', () => {
    const page = read(SAMPLES[0]!.html, SAMPLES[0]!.url);
    expect(generate(page).map((c) => c.title)).toEqual(['page loads with its title and main heading', 'Delivery details: required fields stop an empty form',
      'Delivery details: rejects a badly written email', 'Delivery details: accepts valid details', 'main links point to the right place']);
  });
  it('never lets page text become code', () => {
    const nasty = `'); process.exit(1); ('\\ \n\u2028 \${x} */`;
    const page = read('<title></title><h1></h1><form><input><button>Go</button></form>');
    page.title = nasty; page.url = `https://x.test/${nasty}`; page.headings = [{ level: 1, name: nasty }];
    const spec = toSpec(page, [...generate(page), { id: 'z', kind: 'AI', title: nasty, steps: [{ do: 'see', role: 'heading', name: nasty }], todo: `x\nprocess.exit(1)\u2028process.exit(1)` }]);
    const seen: string[] = [];
    const record = new Proxy(() => record, { get: () => record, apply: (_t, _s, args) => { args.forEach((a) => typeof a === 'string' && seen.push(a)); return record; } }) as never;
    const run = new Function('test', 'expect', 'process', `return (() => {${spec.replace(/^import.*\n/, '').replace(/: HTMLInputElement/g, '')}})()`);
    let exits = 0;
    const test = Object.assign((title: string, body: (x: unknown) => Promise<void>) => { seen.push(title); void body({ page: record }).catch(() => {}); },
      { describe: (title: string, body: () => void) => { seen.push(title); body(); }, beforeEach: () => {} });
    run(test, record, { exit: () => { exits++; } });
    expect(exits).toBe(0);
    expect(seen).toContain(nasty);
  });
});

describe('checking what the AI says', () => {
  const page = read(SAMPLES[1]!.html);
  const reply = (steps: unknown[], title = 'A test') => JSON.stringify({ tests: [{ title, steps }] });
  it('keeps a test that uses real elements, even inside a code fence', () => {
    const { cases, rejected } = readReply('```json\n' + reply([{ do: 'fill', role: 'textbox', name: 'Password', value: 'short' }, { do: 'invalid', role: 'textbox', name: 'Password' }]) + '\n```', page);
    expect([cases.length, rejected.length]).toEqual([1, 0]);
  });
  it('drops a test that uses an invented element, and says why', () => {
    const { cases, rejected } = readReply(reply([{ do: 'click', role: 'button', name: 'Log in with Google' }]), page);
    expect(cases).toEqual([]);
    expect(rejected[0]!.reason).toContain('Log in with Google');
  });
  it('refuses anything outside the agreed format', () => {
    expect(() => readReply('Sorry, no', page)).toThrow(/valid JSON/);
    expect(() => readReply(reply([{ do: 'eval', code: 'x' }]), page)).toThrow(/wrong format/);
  });
});
