import { defineConfig } from '@playwright/test';
// The same journeys run against the browser demo and against the real server with PostgreSQL.
const channel = process.env.CHROME_CHANNEL;
export default defineConfig({
  testDir: 'e2e', workers: 1, reporter: 'list', use: { channel, trace: 'retain-on-failure' },
  projects: [
    { name: 'demo', use: { baseURL: 'http://localhost:4171' } },
    { name: 'server', use: { baseURL: 'http://localhost:4172' } },
  ],
  webServer: [
    { command: 'npx vite build --outDir .generated/demo && npx vite preview --outDir .generated/demo --port 4171 --strictPort', url: 'http://localhost:4171' },
    { command: 'npm run build:server && npm start', url: 'http://localhost:4172', env: { PORT: '4172', PGLITE_DIR: 'memory://' }, timeout: 90_000 },
  ],
});
