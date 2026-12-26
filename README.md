# Krikbuzz Live

A real-time cricket match centre: ball-by-ball scores, live fan chat, an over-by-over prediction game and AI features, built for the Krikbuzz Live hackathon brief.

- **Live site:** https://krikbuzz-live-eta-three.vercel.app/
- **API:** https://krikbuzz-live-lzij.onrender.com/api/health
- **Demo match:** the match with id `demo` bowls one ball every 3 seconds and loops forever, so there is always something to watch.

> **Sample data.** The live match is simulated. Fixtures, results, squads, standings, news summaries and the match-info details (toss, umpires, pitch report) are sample content, and the pages say so. Weather is real and comes from Open-Meteo. News headlines come from public RSS feeds and link to the original stories. Real broadcast video is not available, so the Watch tab only embeds a YouTube link that an admin pastes in.

---

## What it does (mapped to the brief)

| Brief | What is built |
|---|---|
| **M1 Auth and roles** | Sign up and log in with email and password (bcrypt hashes, JWT bearer tokens). Roles `fan` and `admin` are checked on the server on every request, never trusted from the browser. Optional Google sign-in (can only ever create a fan). Forgot password works without email, using a security question. |
| **M2 Live feed** | Every delivery is stored with an increasing `seq`. The scoreboard shows runs, wickets, overs (legal balls only, so a wide or no-ball does not use up a ball) and run rate. |
| **M3 Realtime** | WebSocket `/ws?matchId=&since=`. Every ball goes to every fan of the match. A reconnecting fan gets every missed ball in order before live ones. |
| **M4 Predictions** | Before each over a fan picks a runs bucket (0-5, 6-10, 11+). It locks when the over starts, one prediction per fan per over (a database unique key), scored after the over (10 for the right bucket, 3 for the next one), with a live leaderboard. |
| **M5 Fan chat** | Realtime chat per match, limited to 5 messages per 10 seconds, with a fast word filter and an AI moderation check. Abuse gets HTTP 422 and is never shown to other fans. |
| **M6 AI** | (a) One line of commentary for every ball, written from that ball's data only and generated in the background so it can never hold up the live feed. (b) "Ask the match" answers from the stored data and says so when the data cannot answer. |
| **M7 Product quality** | Responsive layout, loading, empty and error states, keyboard navigation, screen-reader labels, light and dark themes, reduced-motion support. |
| **G2 Innings summary** | When an innings ends, the Stats tab shows a headline and exactly three highlights (see "AI guardrails"). |
| **Bonus: voice "Ask the match"** | A microphone button in the Ask box turns speech into the question, and a switch reads the answer aloud. It uses the browser's built-in speech tools. |
| **Extras** | Match info tab (toss, officials, pitch report, live weather), powerplay and free-hit tags, key-moment highlights, standings, tournaments, news, a 3D home banner. |

## Run it on your computer

Needs Node 20 or newer and Postgres.

```bash
# 1. database
createdb krikbuzz
psql -d krikbuzz -f server/db/schema.sql

# 2. backend
cd server
cp .env.example .env        # fill in DATABASE_URL, JWT_SECRET, GEMINI_API_KEY ...
npm install
npm run dev                  # http://localhost:4000

# 3. frontend (a second terminal)
cd client
npm install
npm run dev                  # http://localhost:5173
```

For a local Postgres without SSL, put `DATABASE_SSL=off` in `server/.env` (never on the host).

### Settings (server `.env`)

| Name | What it does |
|---|---|
| `DATABASE_URL` | Postgres connection string |
| `JWT_SECRET` | long random text used to sign login tokens |
| `GEMINI_API_KEY`, `GEMINI_MODELS` | AI key and a comma-separated list of model names |
| `SIM_INTERVAL_MS` | time between simulated balls (default 3000) |
| `COMMENTARY_MAX_PER_MIN` | cap on AI commentary calls |
| `MODERATION_FAIL_CLOSED` | block chat messages when the AI check is unavailable |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | the admin account |
| `CORS_ORIGIN` | the frontend address allowed to call the API |
| `GOOGLE_CLIENT_ID` | optional Google sign-in |
| `NEWS_FEEDS`, `NEWS_FETCH_MINUTES` | RSS feeds and how often to read them |
| `NODE_ENV` | `production` on the host |

Frontend (`client/.env`): `VITE_API_URL` (the API address) and optionally `VITE_GOOGLE_CLIENT_ID`. Nothing secret goes into a `VITE_` variable.

## Tests

```bash
cd server
npm test                 # unit tests (Vitest): scoreboard rules, key moments, innings recap and its guard
npm run test:admin       # HTTP tests against a running server: admin and roles (more test:* scripts exist, see `npm run`)
npm run test:load        # 50 fans on one match: same balls, same order, within 1 s, reconnect replay
cd ../client
npm test                 # unit tests (Vitest): powerplay and free-hit rules
```

The HTTP tests and the load test call a running server. Point them at a deployed one with `API_BASE=https://your-api npm run test:load`. Locally the load test passes. On Render's free plan the gap between the fastest and slowest fan can exceed 1 second, because of its small CPU share and the network, not because of the broadcast code.

## Folder map

```
client/src   pages, components, hooks, lib (cricket rules), api client
server/src   routes, services (hub, balls, AI, recap), middleware, scripts (tests), __tests__
server/db    schema.sql (everything), check_db.sql (lists anything missing)
```

## Deploying

Neon (database), Render (backend, root directory `server`, build `npm install`, start `npm start`) and Vercel (frontend, root directory `client`, with `VITE_API_URL`). Changes deploy by themselves on `git push`; database changes are run in the Neon SQL editor. The free Render plan sleeps when idle, so a monitor that calls `/api/health` every 5 minutes keeps it awake.

