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
