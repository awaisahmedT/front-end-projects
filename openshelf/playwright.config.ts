import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'e2e', reporter: 'list', workers: 1,
  use: { baseURL: 'http://127.0.0.1:4174', channel: process.env.CHROME_CHANNEL, trace: 'retain-on-failure' },
  webServer: { command: 'npm run build && npx vite preview --port 4174 --strictPort --host 127.0.0.1', url: 'http://127.0.0.1:4174' },
});
