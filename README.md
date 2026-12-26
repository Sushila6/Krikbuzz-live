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
