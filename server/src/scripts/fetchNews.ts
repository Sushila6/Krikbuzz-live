// Fetch the news feeds once, right now, and print what happened.   npm run news:fetch
import "dotenv/config";
import { pool } from "../config/db";
import { feedSources, refreshNews } from "../services/newsFeed";

(async () => {
  console.log("Feeds:", feedSources().map((f) => `${f.name} (${f.url})`).join("\n       "));
  const report = await refreshNews();
  for (const r of report) console.log(`${r.error ? "FAIL" : "OK  "} ${r.source}: ${r.error ?? `${r.found} stories found, ${r.added} new`}`);
  await pool.end();
})().catch((e) => { console.error(e); process.exit(1); });
