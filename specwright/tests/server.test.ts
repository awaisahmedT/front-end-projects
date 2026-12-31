import { describe, expect, it, vi } from 'vitest';
import { FetchError, fetchPage, isPublic, type Answer } from '../src/server/fetchPage.js';
import { handle } from '../src/server/handler.js';
import { askModel } from '../src/server/suggest.js';

const PUBLIC = async () => [{ address: '93.184.215.14', family: 4 }];
const html: Answer = { status: 200, type: 'text/html', body: '<h1>Hi</h1>' };

describe('fetching a page safely', () => {
  it('knows public addresses from private ones', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', '::', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '64:ff9b::7f00:1', '2002:7f00:1::']) expect(isPublic(ip), ip).toBe(false);
    for (const ip of ['93.184.215.14', '1.1.1.1', '2606:4700:4700::1111']) expect(isPublic(ip), ip).toBe(true);
  });
  it('refuses private targets, however they are written', async () => {
    const send = vi.fn(async () => html);
    for (const url of ['http://127.0.0.1/', 'http://2130706433/', 'http://0x7f.1/', 'http://[::1]/', 'http://[::ffff:127.0.0.1]/', 'http://example.com:22/', 'http://a:b@example.com/', 'file:///etc/passwd', 'ftp://example.com/']) await expect(fetchPage(url, PUBLIC, send), url).rejects.toThrow(FetchError);
    await expect(fetchPage('inside.test', async () => [{ address: '93.184.215.14', family: 4 }, { address: '10.0.0.1', family: 4 }], send)).rejects.toThrow(/public internet/);
    expect(send).not.toHaveBeenCalled();
  });
  it('checks every redirect too', async () => {
    const send = vi.fn(async (): Promise<Answer> => ({ status: 302, location: 'http://169.254.169.254/latest', type: '', body: '' }));
    await expect(fetchPage('example.com', PUBLIC, send)).rejects.toThrow(/public internet/);
    expect(send).toHaveBeenCalledTimes(1);
    await expect(fetchPage('example.com', PUBLIC, async () => ({ status: 302, location: '/again', type: '', body: '' }))).rejects.toThrow(/too many/);
  });
  it('returns the final address and the HTML', async () => {
    let first = true;
    const send = async (): Promise<Answer> => { if (first) { first = false; return { status: 301, location: '/home', type: '', body: '' }; } return html; };
    expect(await fetchPage('example.com', PUBLIC, send)).toEqual({ url: 'https://example.com/home', html: '<h1>Hi</h1>' });
    await expect(fetchPage('example.com/a.pdf', PUBLIC, async () => ({ ...html, type: 'application/pdf' }))).rejects.toThrow(/not a web page/);
  });
});

describe('the AI endpoint', () => {
  const env = { AI_API_KEY: 'k', AI_MODEL: 'm', AI_ACCESS_CODE: 'open' };
  const post = (body: unknown, settings: Record<string, string> = env, ask = vi.fn(async () => 'ok')) =>
    handle(new Request('https://x.test/api/suggest', { method: 'POST', body: JSON.stringify(body) }), settings, { fetchPage, askModel: ask });
  it('is off without settings, and needs the access code', async () => {
    expect((await post({ code: 'open' }, {})).status).toBe(503);
    expect((await post({ code: 'guess' })).status).toBe(403);
    expect((await post({})).status).toBe(403);
    expect(await (await post({ code: 'open', page: {} })).json()).toEqual({ text: 'ok' });
  });
  it('speaks to both kinds of AI service', async () => {
    const send = vi.fn(async (url: string) => Response.json(url.includes('messages') ? { content: [{ type: 'text', text: 'A' }] } : { choices: [{ message: { content: 'B' } }] }));
    expect(await askModel('{}', env, send as never)).toBe('A');
    expect(await askModel('{}', { ...env, AI_PROVIDER: 'openai', AI_BASE_URL: 'https://api.deepseek.com' }, send as never)).toBe('B');
    expect(send.mock.calls[1]![0]).toBe('https://api.deepseek.com/v1/chat/completions');
  });
});
