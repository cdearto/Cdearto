# Yardage

Find a golf course, pick your tees, see where your handicap strokes fall, keep score, and look at each hole's map. Built on the [GolfKit](https://golfkit.dev) API.

- **Search** by name or place, or find courses near you.
- **Scorecard** for any tee set: yards, par, stroke index, Course Rating and Slope.
- **Handicap**: enter a Handicap Index to get your course handicap, the strokes you receive on each hole, and net and Stableford totals as you enter scores.
- **Hole maps**: fairway, green, bunkers, water and tee boxes drawn playing up the page.

## Run it

```sh
cp .env.example .env.local   # then add your GolfKit key
npm install
npm run dev
```

Open http://localhost:3000.

## How it works

- `app/api/golf/[tool]/route.ts` is the only place the API key is used. The browser calls this route, which forwards an allowlist of cheap read-only GolfKit tools and has a small per-client rate limit.
- `lib/golfkit.ts` is the browser client. Responses are cached in `sessionStorage` for up to 24 hours, which is what GolfKit's terms allow; course data is never stored longer.
- `lib/whs.ts` does the World Handicap System arithmetic locally, so changing your index costs no API calls.
- Scores, your tee choice and your index are saved in `localStorage` and never leave the browser.

Rough API cost: about 2 cents to open a course, and under a cent per hole map.

## Deploying

Any Node host that runs Next.js works. Set `GOLFKIT_API_KEY` as a server-side environment variable. The rate limiter is in-memory, so put a shared limiter in front if you run more than one instance.
