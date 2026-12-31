# Openshelf

Search millions of books from Open Library and keep a reading list. A small app that tries to get the details right: slow networks, errors, keyboards and screen readers.

**Stack:** React, TypeScript, Vite, Open Library API, Vitest, Playwright, axe, GitHub Actions

## Run it

```bash
npm install
npm run dev
```

## Tests

```bash
npm test        # data handling
npm run e2e     # full journeys, including failures and accessibility
```

## Decisions

- **A late answer never replaces a newer one.** Each search cancels the one before it. A test makes the first search slow to prove it.
- **Data from outside is not trusted.** Open Library does not promise a fixed format, so every value is checked and a broken entry is skipped.
- **Focus goes where the change is.** "Load more" moves to the first new book. Closing a book returns to where you were. A test caught this second one failing: React removed the dialog before the browser could give the focus back.
- **The address holds the search**, so results can be shared and Back works.
- **The bookcase is drawn from the results.** Books without a cover get a drawing chosen from their key, so a book always looks the same.
- **No state library.** One reducer and two hooks are enough here.

## Known limits

- The reading list is saved in one browser and does not follow you to another device.
- The end-to-end tests use stand-in data, to be repeatable and to avoid loading a free public service.
