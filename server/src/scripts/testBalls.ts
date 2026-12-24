import "dotenv/config";
import { pool } from "../config/db";
import { insertBall, ExtraType } from "../services/balls";
import { getScoreboard } from "../services/scoreboard";

type B = [runs: number, extras: number, extraType: ExtraType, wicket: boolean];

const sequence: B[] = [
  [1, 0, null, false],
  [0, 0, null, false],
  [0, 1, "wide", false],     // not a legal ball
  [4, 0, null, false],
  [0, 0, null, true],        // wicket
  [6, 0, null, false],
  [0, 0, null, false],       // 6th legal ball: over 0 complete
  [2, 0, null, false],       // over 1, ball 1
  [1, 1, "no_ball", false],  // not legal, total 2 runs
  [1, 0, null, false],
];

async function reset() {
  await pool.query("DELETE FROM balls WHERE match_id = 'test'");
  await pool.query(
    `INSERT INTO matches (id, team_a, team_b, status)
     VALUES ('test','Team A','Team B','live') ON CONFLICT (id) DO NOTHING`
  );
}

async function main() {
  await reset();

  for (const [runs, extras, extraType, isWicket] of sequence) {
    await insertBall({
      matchId: "test", innings: 1, batter: "Batter", bowler: "Bowler",
      runs, extras, extraType, isWicket,
    });
  }

  const [score] = await getScoreboard("test");
  console.log("Scoreboard:", score);
  const ok =
    score.runs === 17 && score.wickets === 1 &&
    score.legalBalls === 8 && score.overs === "1.2" && score.runRate === 12.75;
  console.log(ok ? "PASS: scoreboard correct" : "FAIL: scoreboard wrong");

  // Concurrency: 20 inserts at once must give seq 11..30 with no gaps or duplicates
  await Promise.all(
    Array.from({ length: 20 }, () =>
      insertBall({
        matchId: "test", innings: 2, batter: "B", bowler: "W",
        runs: 1, extras: 0, extraType: null, isWicket: false,
      })
    )
  );
  const { rows } = await pool.query(
    "SELECT seq FROM balls WHERE match_id='test' ORDER BY seq"
  );
  const seqs = rows.map((r) => r.seq as number);
  const contiguous = seqs.every((s, i) => s === i + 1);
  console.log(contiguous && seqs.length === 30 ? "PASS: seq has no gaps" : "FAIL: seq problem", seqs.length);

  await pool.end();
}

main().catch((e) => { console.error(e); process.exit(1); });