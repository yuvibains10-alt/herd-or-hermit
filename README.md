# Herd or Hermit

A free daily browser game. Every day everyone gets the same five everyday questions. Each one is either:

- **🐑 Herd:** give the answer most people give.
- **🏮 Hermit:** give a real answer almost nobody gives.
- **🎲 Your call** (question 5): pick Herd or Hermit yourself, for double points.

Before each question you see a category hint and stake points on how well you'll do.

The full design is in the game design doc (Claude Doc shared with the project).

## How it works

- `src/app/`: the game screens (Svelte 5 + Vite), built into `dist/`.
- `src/worker/`: a Cloudflare Worker with the game API (`/api/day`, `/api/start`, `/api/answer`). It checks answers on the server, so answer lists never reach the browser.
- `src/shared/`: the rules: answer matching with strict autocorrect, and scoring.
- `content/days/`: one JSON file per day of questions, answers, aliases and seed estimates.
- `scripts/build-content.ts`: checks the content and compiles it for the Worker, including the list of real English words that must never be autocorrected.
- `migrations/`: the D1 database (live answer counts, Your-call choices, plays).

### Scoring in short

- Each answer's share is `(live count + 100 × seed share) / (players + 100)`, so the first players of a day are scored against realistic estimates, not an empty board.
- **Herd:** `100 × share / top share`. **Hermit:** a log scale from the top answer (5) to the rarest answer on the list (100).
- Question 5 is doubled, plus 20% if you picked the mode fewer players chose.
- **Wager:** stake up to your total (or 50). Result = `stake × (score − 50) / 50`.
- Scores are recalculated from live counts on every view, so they settle as players arrive and lock in when the day ends at midnight UK time.

### Autocorrect

Exact names, aliases, plurals and spacing always match. A typo is only fixed when the word is 5+ letters, starts with the same letter, is 1 edit away (2 for 9+ letters), exactly one answer is closest, and what was typed isn't a real English word. One-edit fixes apply automatically; anything else asks "Did you mean…?". Wrong answers just say "not on our list", with unlimited retries.

## Running it locally

```sh
npm install
npm run db:local      # create the local database
npm run dev           # build and serve on http://localhost:8787
npm test              # rules tests
npm run check         # type check
```

## Deploying (Cloudflare free plan)

Every push to `main` deploys automatically through GitHub Actions (`.github/workflows/deploy.yml`). On the first run it creates the D1 database. It needs two repository secrets:

- `CLOUDFLARE_ACCOUNT_ID`: shown on the Cloudflare dashboard's Workers & Pages overview.
- `CLOUDFLARE_API_TOKEN`: a token made from the "Edit Cloudflare Workers" template, with **Account > D1 > Edit** added.

`LAUNCH_DATE` in `wrangler.jsonc` is the date of puzzle #1.
