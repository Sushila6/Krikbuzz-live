## Architecture

```
 Browser (React + Vite)                  Render (Node + Express + ws)                  Neon (Postgres)
 ┌──────────────────────┐   HTTPS/JSON   ┌───────────────────────────────┐   SQL   ┌──────────────┐
 │ pages, hooks         │ ─────────────► │ routes: auth, matches, chat,  │ ──────► │ users, balls, │
 │ useMatchSocket       │                │ predictions, ask, admin ...   │         │ predictions,  │
 │                      │   WebSocket    │ simulator ─► ballBus ─► hub   │ ◄────── │ chat, news .. │
 │                      │ ◄════════════► │ hub: rooms, replay, buffer    │         └──────────────┘
 └──────────────────────┘                │ AI: commentary, ask, moderation│──► Gemini API
                                         └───────────────────────────────┘
```

- **Frontend:** React 19, Vite, TypeScript. Deployed on Vercel.
- **Backend:** Node, Express 5, TypeScript run with `tsx`, `ws`, `zod` for input checks, `helmet`. Deployed on Render.
- **Database:** Postgres (Neon), plain SQL through `pg`. The full schema is `server/db/schema.sql` and is safe to run again.
- **AI:** Google Gemini over its REST API (free tier). The model names come from the `GEMINI_MODELS` setting.

**Live data: one ball, step by step**

The simulator (or an admin) creates a ball. The server stores it in the balls table with a seq number that only goes up for that match.
The server emits the ball on an internal bus.
The hub turns the ball into JSON once and sends the same text to every fan in that match's room.
Each fan's browser updates the scoreboard, run rate and feed.
AI commentary is made after the ball is sent, so a slow AI call can never delay the feed.

The database is the source of truth. WebSocket messages are only a fast delivery path, so nothing is ever lost because a message was missed.

**A reconnecting fan gets every missed ball**

The browser remembers the last seq it received.
It connects to /ws?matchId=...&since=<lastSeq>.
The server joins the fan to the room first, so no live ball is missed during setup.
It then reads all balls with seq > since from the database and sends them in pages, in order.
Live balls that arrive meanwhile are held in a small buffer, sorted and sent after the replay. Duplicates are skipped by seq.
If a gap is ever seen (for example a ball made on another instance), the hub heals it from the database.
GET /api/matches/:id/balls?since=<seq> returns the same missed balls over plain HTTP.

**Auth and roles**

Passwords are hashed with bcrypt. Login returns a JWT valid for 7 days.
Every request re-reads the user, so a changed role takes effect immediately.
Roles (fan or admin) are checked on the server only, never trusted from the browser.
Google sign-in can never create an admin.
Password reset uses a security question. Guesses are rate-limited per email and per IP.

**Predictions and chat**

Predictions: one per fan per over. They lock when the over starts. After the over, the server scores them from the ball data (10 for the right runs bucket, 3 for the next one) and updates the leaderboard.
Chat: messages go through a rate limit (5 per 10 seconds) and AI moderation. Abusive text is rejected with HTTP 422. Accepted messages are broadcast to the room.

**How the AI is stopped from inventing stats**

Commentary: written from one ball's stored data only, after the ball has already been sent.
Ask the match: the server computes the facts from the balls table, such as top scorer, wickets, run rate and last over. The model sees only those facts. Every number in its reply must appear in the facts, or the reply is rejected. If the data can't answer, the answer is a fixed refusal text written by the server.
Innings recap: the facts are computed first. The model must return exactly 3 highlights. The server rejects a reply with any number or name that is not in the facts, and falls back to a computed recap.
General cricket Q&A (optional mode): answers rules and history questions using Gemini with search. It is not used for live match numbers.
If Gemini is down or slow, every feature falls back to rules or a clear message, and the live feed is unaffected.
