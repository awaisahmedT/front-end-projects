# Runboard

A test management dashboard: plan test runs, record results, see which cases keep failing, and import Playwright reports.

**Stack:** React, TypeScript, TanStack Query, Hono (Node.js), PostgreSQL, Zod, Vitest, Playwright, Docker, GitHub Actions, Netlify

## Run it

```bash
npm install
npm run dev            # demo mode: the API runs inside the browser tab
```

Full stack, with real PostgreSQL and no database to install (it uses PGlite):

```bash
npm run build:server && npm start      # http://localhost:8787
```

With Docker and a PostgreSQL server:

```bash
JWT_SECRET=$(openssl rand -hex 32) docker compose up --build
```

Demo accounts are `admin@demo.test`, `tester@demo.test` and `viewer@demo.test`. The password is `demo-pass`.

## Tests

```bash
npm test        # every API test runs on in-memory storage and on PostgreSQL
npm run e2e     # the same journeys run on the demo and on the real server
```

The browser tests also check accessibility with axe, in light and dark mode, and check for sideways scrolling at 360px.

## Decisions

- **One API, two homes.** `createApp(repo, secret)` knows nothing about where it runs. The hosted demo runs it in the browser with in-memory storage, so strangers cannot fill a shared database. `VITE_API=server` switches the site to the real server.
- **Shared tests for both storage types.** This is what makes the demo trustworthy: both must behave identically.
- **Roles are checked on the server on every request**, and read from the database rather than the token. Removing someone's access works at once.
- **The failure map shows patterns that averages hide.** One row per test and one column per run, so a test that keeps failing stands out at once.
- **A failure needs a note.** The API refuses a failed result without one, because a bare "failed" helps nobody.
- **A run and its results are saved in one SQL statement**, so a half-created run cannot exist.

## Known limits

- The session token is in `sessionStorage`. An HTTP-only cookie would be safer against script injection, but the in-browser demo cannot use one.
- Sign-in has no rate limit yet. Add one before real use.
- `topFailures` counts every run ever made. A large installation would want a date range.

## Hosting the full version on Netlify

Set `VITE_API=server`, `DATABASE_URL`, `JWT_SECRET`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the site's environment variables, then redeploy.
