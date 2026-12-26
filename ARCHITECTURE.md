# Krikbuzz Live: architecture

A real-time cricket match centre. Every ball reaches every fan within about a second, and a fan who loses the connection gets every missed ball, in order, when they come back.

## 1. The big picture

```
 Browser (React, Vercel)
   |  HTTPS  REST: login, matches, predictions, chat, ask, summaries
   |  WSS    /ws?matchId=&since=   (live balls, chat, leaderboard)
   v
 Server (Node + Express, Render)  ----->  Gemini (commentary, moderation, ask, recap)
   |   - REST routes + auth/roles          Open-Meteo (weather)
   |   - WebSocket hub (rooms per match)
   |   - Match simulator (writes balls)
   |   - optional Redis bridge (2+ instances)
   v
 PostgreSQL (Neon)   users, matches, balls, predictions, chat, news, fixtures
```


Same picture as a diagram (GitHub draws this automatically):

```mermaid
flowchart LR
  subgraph Browser["Browser (React, Vercel)"]
    UI[Screens: feed, chat, predictions, Ask AI]
  end
  subgraph Server["Server (Node + Express, Render)"]
    API[REST routes + auth/roles]
    HUB[WebSocket hub: one room per match]
    SIM[Match simulator]
    BUS((Ball bus))
    AI[AI services: commentary, moderation, ask, recap]
  end
  DB[(PostgreSQL on Neon)]
  REDIS[(Redis, optional)]
  GEM[Gemini]
  METEO[Open-Meteo]

  UI -- HTTPS --> API
  UI <-- WSS live balls, chat --> HUB
  SIM -- 1. save ball with seq --> DB
  SIM -- 2. emit --> BUS
  BUS --> HUB
  API --> DB
  HUB -- replay since=seq --> DB
  AI --> GEM
  API --> METEO
  BUS --> AI
  HUB <-- pub/sub --> REDIS
```

| Part | Tech | Job |
|---|---|---|
| Client | React 19, Vite, TypeScript, three.js | Screens, live feed, chat, predictions, Ask AI, 3D hero |
| Server | Node, Express 5, TypeScript, `ws` | REST API, WebSocket hub, simulator, AI calls |
| Database | PostgreSQL (Neon), plain SQL (`pg`) | The source of truth for every ball |
| AI | Gemini free tier | Commentary, chat moderation, Ask the match, innings recap |
| Scale-out | Redis pub/sub (optional) | Lets several server instances act as one |


## 2. Data model

Everything is in PostgreSQL. These are the main tables and the columns that matter (`schema.sql` has the full definition).

```mermaid
erDiagram
  users ||--o{ predictions : makes
  users ||--o{ chat_messages : writes
  matches ||--o{ balls : has
  matches ||--o{ predictions : has
  matches ||--o{ chat_messages : has
  tournaments ||--o{ matches : groups
  matches { text id PK "demo, or an id"
            text team_a
            text team_b
            text status
            text highlights_url
            text toss_winner
            text pitch_report
            text weather_place }
  balls { text match_id FK
          int seq "only goes up, per match"
          int innings
          int over_no
          int ball_in_over
          text batter
          text bowler
          int runs
          int extras
          text extra_type "wide, no_ball, bye, leg_bye"
          bool is_legal
          bool is_wicket }
  users { uuid id PK
          text email "unique"
          text password_hash
          text role "fan or admin"
          text security_question
          text security_answer_hash }
  predictions { uuid user_id FK
                text match_id FK
                int over_no
                text bucket "runs bucket"
                int points }
```

Design choices in the model:

- **`balls` is append-only.** A ball is never edited, so replay is always the same.
- **`(match_id, seq)` is indexed.** Replay is one fast range query: all balls with `seq` greater than the fan's last one.
- **The scoreboard is not stored.** Runs, wickets, overs and run rate are computed from `balls`, counting only legal balls for overs, so it is always correct to the ball.
- **One prediction per fan per over** is enforced by a unique key on user, match and over, not only in code.
- **Passwords and security answers are stored only as hashes.**
- **Tournaments, fixtures and news** are small supporting tables for the Cricbuzz-style pages.

## 3. Live data: one ball, step by step

1. The simulator (or an admin) creates a ball. The server stores it in the `balls` table with a `seq` number that only goes up for that match.
2. The server emits the ball on an internal bus.
3. The hub turns the ball into JSON once and sends the same text to every fan in that match's room.
4. Each fan's browser updates the scoreboard, run rate and feed.
5. AI commentary is made after the ball is sent, so a slow AI call can never delay the feed.

The database is the source of truth. WebSocket messages are only a fast delivery path, so nothing is ever lost because a message was missed.

## 4. A reconnecting fan gets every missed ball

- The browser remembers the last `seq` it received.
- It connects to `/ws?matchId=...&since=<lastSeq>`.
- The server joins the fan to the room first, so no live ball is missed during setup.
- It then reads all balls with `seq > since` from the database and sends them in pages, in order.
- Live balls that arrive meanwhile are held in a small buffer, sorted and sent after the replay. Duplicates are skipped by `seq`.
- If a gap is ever seen (for example a ball made on another instance), the hub heals it from the database.
- `GET /api/matches/:id/balls?since=<seq>` returns the same missed balls over plain HTTP.

## 5. Auth and roles

- Passwords are hashed with bcrypt. Login returns a JWT valid for 7 days.
- Every request re-reads the user, so a changed role takes effect immediately.
- Roles (fan or admin) are checked on the server only, never trusted from the browser.
- Google sign-in can never create an admin.
- Password reset uses a security question. Guesses are rate-limited per email and per IP.

## 6. Predictions and chat

- Predictions: one per fan per over. They lock when the over starts. After the over, the server scores them from the ball data (10 for the right runs bucket, 3 for the next one) and updates the leaderboard.
- Chat: messages go through a rate limit (5 per 10 seconds) and AI moderation. Abusive text is rejected with HTTP 422. Accepted messages are broadcast to the room.

## 7. How the AI is stopped from inventing stats

- **Commentary:** written from one ball's stored data only, after the ball has already been sent.
- **Ask the match:** the server computes the facts from the `balls` table, such as top scorer, wickets, run rate and last over. The model sees only those facts. Every number in its reply must appear in the facts, or the reply is rejected. If the data can't answer, the answer is a fixed refusal text written by the server.
- **Innings recap:** the facts are computed first. The model must return exactly 3 highlights. The server rejects a reply with any number or name that is not in the facts, and falls back to a computed recap.
- **General cricket Q&A (optional mode):** answers rules and history questions using Gemini with search. It is not used for live match numbers.
- If Gemini is down or slow, every feature falls back to rules or a clear message, and the live feed is unaffected.

## 8. Scaling: what happens with more fans

- Each server instance keeps its fans in memory, in one room per match, and sends one shared JSON string to the whole room.
- **Two or more instances (G1):** with `REDIS_URL` set, each instance publishes its balls and chat messages to Redis and receives the others'. Each instance ignores its own messages. One instance wins a Redis lock and is the leader, and only the leader runs the simulator. If the leader dies, another takes over in about 10 seconds. Without `REDIS_URL`, the server runs as a single instance.
- **What breaks first at 100,000 fans:**
  1. The outgoing bandwidth and CPU of one server sending the same ball to many sockets. Fix: many instances behind a load balancer, joined by Redis.
  2. The database during mass reconnects, because every fan replays from `seq`. Fix: cache the latest balls in Redis and use read replicas.
  3. Gemini limits for commentary, ask and moderation. Fix: cache, queue and rate-limit AI calls, and run them off the live path.
  4. In-memory rate limiters and caches. Fix: move them to Redis.

## 9. Security basics

- Secrets are only in environment variables and are never committed.
- `helmet`, CORS locked to the frontend address, and input checks with `zod`.
- Rate limits on login, password reset, chat and ask.

## 10. Trade-offs

| Decision | Why I chose it | What it costs | When I would change it |
|---|---|---|---|
| Postgres is the source of truth, WebSocket is only delivery | Replay is exact and nothing is lost if a message is missed | Every reconnect reads the database | Cache the latest balls in Redis at very large scale |
| Plain SQL with `pg`, no ORM | Fast, simple, easy to explain queries | More hand-written SQL | A team that wants migrations and type-safe queries |
| One shared JSON message per ball | Cheap: serialise once, send to everyone | One server's CPU and bandwidth is the limit | Several instances with Redis (built, optional) |
| Hub rooms and rate limits kept in memory | No extra service, very fast | Lost on restart, not shared between instances | Move limiters and caches to Redis |
| AI only words facts the server computes | It cannot invent stats, and answers are checkable | Less flexible than a free-form AI | Keep it; add more fact types instead |
| Reject any AI answer with a number not in the facts | Hard guarantee against made-up numbers | Some good answers are rejected and fall back to rules | Tune the check, never remove it |
| AI commentary runs after the ball is sent | A slow AI can never delay the live feed | Commentary may appear a moment later | Keep it |
| Security question for password reset (no email) | Render free blocks SMTP, and reset must work in the site | Weaker than an emailed link, and tokens stay valid up to 7 days | Email reset with a real mail provider, and a token version check |
| Gemini free tier | No cost | Quota and speed limits, so answers are cached and rate-limited | A paid model with higher limits |
| Redis is optional (`REDIS_URL`) | Works as a single instance with no extra setup | A true two-instance demo needs a second service or a paid plan | Always on in production |
| Render free plan | No cost for the project | Sleeps when idle, small CPU, so the 50-fan test can miss the 1-second spread | A paid plan or a closer region for the evaluation week |
| Sample data for fixtures, news and squads | Real feeds need paid APIs | Labelled as sample, not real | A licensed cricket data API |

## 11. Known limits

- Fixtures, news and squads are sample data and are labelled so.
- The Render free plan is slow for the 50-client test, because of a small CPU and a sleeping service.
- Free hit is a display tag and does not change the simulated score.
- Push notifications and the PWA are not built.
