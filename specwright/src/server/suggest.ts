import { PROMPT } from '../core/ai.js';

type Env = Record<string, string | undefined>;
export const aiReady = (env: Env) => !!(env.AI_API_KEY && env.AI_MODEL && env.AI_ACCESS_CODE);

/** AI_PROVIDER=anthropic, or any service with an OpenAI-style API such as OpenAI or DeepSeek (set AI_BASE_URL). */
export async function askModel(page: string, env: Env, send: typeof fetch = fetch): Promise<string> {
  const anthropic = (env.AI_PROVIDER ?? 'anthropic') === 'anthropic';
  const [url, headers, body] = anthropic
    ? [`${env.AI_BASE_URL ?? 'https://api.anthropic.com'}/v1/messages`, { 'x-api-key': env.AI_API_KEY!, 'anthropic-version': '2023-06-01' },
        { model: env.AI_MODEL, max_tokens: 3000, system: PROMPT, messages: [{ role: 'user', content: page }] }]
    : [`${env.AI_BASE_URL ?? 'https://api.openai.com'}/v1/chat/completions`, { Authorization: `Bearer ${env.AI_API_KEY}` },
        { model: env.AI_MODEL, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: PROMPT }, { role: 'user', content: page }] }];
  const res = await send(url as string, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(headers as Record<string, string>) }, body: JSON.stringify(body), signal: AbortSignal.timeout(50_000) });
  if (!res.ok) throw new Error(`The AI service answered with an error (${res.status})`);
  const data = await res.json() as { content?: { type: string; text?: string }[]; choices?: { message: { content: string } }[] };
  const text = anthropic ? data.content?.filter((c) => c.type === 'text').map((c) => c.text).join('') : data.choices?.[0]?.message.content;
  if (!text) throw new Error('The AI service sent an empty answer');
  return text;
}
