# Front-end projects

[![CI](https://github.com/awaisahmedT/front-end-projects/actions/workflows/ci.yml/badge.svg)](https://github.com/awaisahmedT/front-end-projects/actions/workflows/ci.yml)

Three web apps in React and TypeScript. All are live, responsive, and checked for accessibility in light and dark mode.

| Project | What it does | Live site |
| --- | --- | --- |
| [Runboard](runboard) | Test management dashboard | [Open](https://runboard-qa-dashboard.netlify.app) |
| [Specwright](specwright) | Turns a web page into a Playwright test file | [Open](https://specwright-test-generator.netlify.app) |
| [Openshelf](openshelf) | Book finder with a reading list | [Open](https://openshelf-book-finder.netlify.app) |

## Runboard

[![Runboard overview with a pass-rate chart and key figures](screenshots/runboard.png)](https://runboard-qa-dashboard.netlify.app)

**React, TypeScript, TanStack Query, CSS, Node.js, Hono, PostgreSQL.** Three roles, a failure map of every test across runs, and Playwright report import. The live site is a demo with sample data.

## Specwright

[![Specwright showing a map of a checkout page and the tests it wrote](screenshots/specwright.png)](https://specwright-test-generator.netlify.app)

**React, TypeScript, CSS, Node.js, Netlify Functions, Zod, Playwright.** Reads a page's forms, links and headings, writes the tests, and lists accessibility problems.

## Openshelf

[![Openshelf with an illustrated bookcase filled from search results](screenshots/openshelf.png)](https://openshelf-book-finder.netlify.app)

**React, TypeScript, CSS, Open Library API.** Fast search that handles slow networks, errors and keyboards well. The screenshot uses sample data.

## Run a project

```bash
cd openshelf   # or runboard, specwright
npm install
npm run dev
```

Each project's README explains its design decisions and known limits.

## How these were built

With Claude as an AI coding assistant.
