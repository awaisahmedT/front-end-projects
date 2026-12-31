# Specwright

Give it a web page and it writes a Playwright test file. It also lists what makes the page hard to test, such as fields without labels.

**Stack:** React, TypeScript, Node.js (Netlify Functions), Zod, Vitest, Playwright, GitHub Actions, optional Claude, OpenAI or DeepSeek

## Run it

```bash
npm install
npm run dev
```

## Tests

```bash
npm test        # page reading, test writing, safe fetching, AI checks
npm run e2e     # the site itself, plus the generated tests
```

`e2e/generated.spec.ts` is the important one. It serves each sample page, writes its tests, then runs them with Playwright. If Specwright writes a broken test, this fails.

## How it works

1. **Read.** The page's HTML becomes a small model: headings, forms, fields, links and problems. Page scripts never run.
2. **Write.** Rules turn the model into steps, and steps into code. Every piece of page text is quoted, so a hostile page cannot insert code into your test file.
3. **Suggest (optional).** An AI model gets the model of the page and proposes extra tests as structured steps, not code. A test that uses an element the page does not have is rejected, and the site says why.

## Decisions

- **The AI never writes code.** It can only choose from a fixed list of steps, checked with Zod and compared with the page. This stops invented buttons, which are the usual problem with AI-written tests.
- **The server fetches addresses that strangers type**, so it refuses private networks, checks every redirect, and connects only to the address it checked. This prevents server-side request forgery.
- **Unknown outcomes become a TODO.** The tool cannot know what should happen after "Place order", so it asks you instead of guessing.

## Turn on AI suggestions

Set these in the site's environment variables, then redeploy:

| Variable | Value |
| --- | --- |
| `AI_API_KEY` | Your key |
| `AI_MODEL` | A model name from your provider |
| `AI_ACCESS_CODE` | A code that visitors must enter, so strangers cannot spend your credit |
| `AI_PROVIDER` | `anthropic` (default) or `openai` for any OpenAI-style service |
| `AI_BASE_URL` | Only for other services, such as `https://api.deepseek.com` |

The automated tests use a stand-in for the AI service.

## Known limits

- Pages built entirely by JavaScript look empty from the outside. Paste their HTML instead.
- Element names follow a practical part of the accessible name standard, not all of it.
- A page with two elements of the same role and name needs a manual fix in the generated file.
