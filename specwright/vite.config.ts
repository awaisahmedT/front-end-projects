import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { handle } from './src/server/handler.js';

/** Serves /api during development and end-to-end tests with the same handler that runs on Netlify. */
const api = (): Plugin => {
  const use = (server: { middlewares: { use: (fn: (req: any, res: any, next: () => void) => void) => void } }) => { server.middlewares.use(async (req, res, next) => {
    if (!req.url.startsWith('/api/')) return next();
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    const answer = await handle(new Request(`http://localhost${req.url}`, { method: req.method, body: chunks.length ? Buffer.concat(chunks) : undefined }), process.env);
    res.statusCode = answer.status;
    res.setHeader('Content-Type', 'application/json');
    res.end(await answer.text());
  }); };
  return { name: 'api', configureServer: use, configurePreviewServer: use };
};
export default defineConfig({ base: './', plugins: [react(), api()], test: { include: ['tests/**/*.test.ts'] } });
