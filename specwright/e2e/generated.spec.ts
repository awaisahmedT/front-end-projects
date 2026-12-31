import { execFile } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';
import { JSDOM } from 'jsdom';
import { analyse } from '../src/core/analyse.js';
import { generate, toSpec } from '../src/core/generate.js';
import { SAMPLES } from '../src/core/samples.js';

// The real proof: serve each sample page, write its tests, then run them with Playwright.
const dir = '.generated';
let server: Server;
test.beforeAll(async () => {
  server = createServer((req, res) => { res.setHeader('Content-Type', 'text/html'); res.end(SAMPLES[Number(req.url!.slice(1))]?.html ?? ''); });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
});
test.afterAll(() => { server.close(); });

for (const [i, sample] of SAMPLES.entries()) test(`the tests written for ${sample.name} pass on the real page`, async () => {
  test.setTimeout(60_000);
  const folder = `${dir}/${i}`;
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/${i}`;
  const page = analyse(new JSDOM(sample.html).window.document, url);
  const cases = generate(page);
  writeFileSync(`${folder}/page.spec.ts`, toSpec(page, cases));
  writeFileSync(`${folder}/playwright.config.ts`, `export default { reporter: 'json', use: { channel: ${JSON.stringify(process.env.CHROME_CHANNEL)} } };`);
  const { stdout } = await promisify(execFile)('npx', ['playwright', 'test', '-c', folder], { env: { ...process.env, TEST_WORKER_INDEX: '' } }).catch((e) => e);
  const report = JSON.parse(stdout);
  expect(report.errors).toEqual([]);
  expect(report.stats).toMatchObject({ expected: cases.length, unexpected: 0, flaky: 0, skipped: 0 });
});
