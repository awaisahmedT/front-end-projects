import { existsSync, mkdirSync } from 'node:fs';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import pg from 'pg';
import { bootstrap } from './bootstrap.js';
import type { Query } from './pgRepo.js';

const env = { ...process.env };
let query: Query;
let exec: (sql: string) => Promise<unknown>;
if (env.DATABASE_URL) {
  const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
  query = async (sql, params) => (await pool.query(sql, params)).rows;
  exec = (sql) => pool.query(sql);
} else {
  // Local development needs no database server: PGlite is real PostgreSQL running inside Node.
  const { PGlite } = await import('@electric-sql/pglite');
  mkdirSync('.data', { recursive: true });
  const db = await PGlite.create(env.PGLITE_DIR ?? '.data/pg');
  query = async <T>(sql: string, params?: unknown[]) => (await db.query<T>(sql, params)).rows;
  exec = (sql) => db.exec(sql);
  env.JWT_SECRET ??= 'local-development-only-secret-000000';
  env.SEED_DEMO ??= 'true';
}
const api = await bootstrap(query, exec, env);
const app = new Hono();
app.route('/', api);
if (existsSync('dist')) app.use('*', serveStatic({ root: './dist' }));
serve({ fetch: app.fetch, port: Number(env.PORT ?? 8787) }, ({ port }) => console.log(`Runboard is on http://localhost:${port}`));
