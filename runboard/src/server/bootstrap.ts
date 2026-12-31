import { createApp } from './app.js';
import { hashPassword } from './password.js';
import { pgRepo, type Query } from './pgRepo.js';
import { SCHEMA } from './schema.js';
import { seedDemo } from './seed.js';

/** Creates the tables, makes sure somebody can sign in, and returns the API. */
export async function bootstrap(query: Query, exec: (sql: string) => Promise<unknown>, env: NodeJS.ProcessEnv) {
  const secret = env.JWT_SECRET ?? '';
  if (secret.length < 32) throw new Error('Set JWT_SECRET to a random string of at least 32 characters');
  await exec(SCHEMA);
  const repo = pgRepo(query);
  if (!(await repo.listUsers()).length) {
    if (env.SEED_DEMO === 'true') await seedDemo(repo);
    else if (env.ADMIN_EMAIL && env.ADMIN_PASSWORD) {
      await repo.addUser({ email: env.ADMIN_EMAIL.toLowerCase(), name: 'Admin', role: 'admin', passwordHash: await hashPassword(env.ADMIN_PASSWORD) });
    } else throw new Error('The database is empty. Set ADMIN_EMAIL and ADMIN_PASSWORD, or SEED_DEMO=true');
  }
  return createApp(repo, secret);
}
