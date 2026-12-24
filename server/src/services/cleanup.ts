// The demo match loops forever (about 29,000 balls a day). This keeps only the newest balls
// of the "demo" match so the table does not grow without limit.
// Real matches are never touched. A reconnecting fan only needs recent balls, so this is safe.
import { pool } from "../config/db";

const KEEP = Math.max(1000, Number(process.env.DEMO_KEEP_BALLS) || 20000);
const EVERY_MS = 60 * 60 * 1000; // once an hour

export async function pruneDemoBalls(): Promise<number> {
  const r = await pool.query(
    `DELETE FROM balls
      WHERE match_id = 'demo'
        AND seq <= (SELECT MAX(seq) FROM balls WHERE match_id = 'demo') - $1`,
    [KEEP]
  );
  return r.rowCount ?? 0;
}

export function startDemoCleanup(): void {
  if (process.env.DEMO_CLEANUP === "off") return;
  const run = () =>
    pruneDemoBalls().then(
      (n) => n > 0 && console.log(`INFO cleanup: removed ${n} old demo balls`),
      (e) => console.error("cleanup failed:", e instanceof Error ? e.message : e)
    );
  setTimeout(run, 30_000); // first run shortly after start
  setInterval(run, EVERY_MS).unref();
}
