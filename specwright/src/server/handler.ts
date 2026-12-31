import { timingSafeEqual, createHash } from 'node:crypto';
import { FetchError, fetchPage } from './fetchPage.js';
import { aiReady, askModel } from './suggest.js';

type Env = Record<string, string | undefined>;
const digest = (text: string) => createHash('sha256').update(text).digest();
const fail = (status: number, error: string) => Response.json({ error }, { status });

export async function handle(request: Request, env: Env, deps = { fetchPage, askModel }): Promise<Response> {
  const path = new URL(request.url).pathname;
  if (path === '/api/status') return Response.json({ fetch: true, ai: aiReady(env) });
  if (request.method !== 'POST') return fail(404, 'Not found');
  const raw = await request.text();
  if (raw.length > 60_000) return fail(413, 'That request is too large');
  let input: { url?: unknown; page?: unknown; code?: unknown } | null;
  try { input = JSON.parse(raw); } catch { return fail(400, 'Send JSON'); }
  try {
    if (path === '/api/fetch') {
      if (typeof input?.url !== 'string' || input.url.length > 2000) return fail(400, 'Enter a web address');
      return Response.json(await deps.fetchPage(input.url));
    }
    if (path === '/api/suggest') {
      if (!aiReady(env)) return fail(503, 'AI suggestions are switched off on this site');
      // Without a code, anyone who found the site could spend the owner's AI credit.
      if (typeof input?.code !== 'string' || !timingSafeEqual(digest(input.code), digest(env.AI_ACCESS_CODE!))) return fail(403, 'That access code is wrong');
      return Response.json({ text: await deps.askModel(JSON.stringify(input.page ?? {}), env) });
    }
  } catch (error) {
    if (error instanceof FetchError) return fail(422, error.message);
    console.error(error);
    return fail(502, error instanceof Error ? error.message : 'Something went wrong');
  }
  return fail(404, 'Not found');
}
