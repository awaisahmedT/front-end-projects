import pg from 'pg';
import { bootstrap } from '../../src/server/bootstrap.js';

// The site calls this only when it is built with VITE_API=server. The public demo does not need it.
let app: ReturnType<typeof bootstrap> | undefined;
function start() {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3 });
  return bootstrap(async (sql, params) => (await pool.query(sql, params)).rows, (sql) => pool.query(sql), process.env);
}

export default async (request: Request) => {
  if (!process.env.DATABASE_URL) return Response.json({ error: 'This site runs in demo mode, without a server database' }, { status: 503 });
  try {
    return (await (app ??= start())).fetch(request);
  } catch (error) {
    app = undefined; // try a fresh start on the next request
    console.error(error);
    return Response.json({ error: 'The server is not set up correctly' }, { status: 500 });
  }
};
export const config = { path: '/api/*' };
