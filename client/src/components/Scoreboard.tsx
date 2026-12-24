import type { Ball, InningsScore, Match } from "../types";

const MAX_BALLS = 120; // 20 overs

function announcement(b: Ball | null): string {
  if (!b) return "";
  const at = `at ${b.over}.${b.ballInOver}`;
  if (b.isWicket) return `Wicket! ${b.batter} is out, bowled by ${b.bowler}, ${at}`;
  if (b.runs === 6) return `Six by ${b.batter} ${at}`;
  if (b.runs === 4) return `Four by ${b.batter} ${at}`;
  return "";
}

export default function Scoreboard({
  scores,
  match,
  lastBall,
}: {
  scores: InningsScore[];
  match: Match;
  lastBall: Ball | null;
}) {
  const cur = scores[scores.length - 1];
  if (!cur) {
    return (
      <section className="card score" aria-label="Scoreboard">
        <p className="muted">Waiting for the first ball…</p>
      </section>
    );
  }

  const team = (innings: number) => (innings % 2 === 1 ? match.team_a : match.team_b);
  const prev = cur.innings % 2 === 0 ? scores.find((s) => s.innings === cur.innings - 1) : undefined;
  const target = prev ? prev.runs + 1 : null;
  const need = target !== null ? target - cur.runs : null;
  const ballsLeft = MAX_BALLS - cur.legalBalls;

  return (
    <section className="card score" aria-label="Scoreboard">
      <p className="team">{team(cur.innings)}</p>
      <p className="big" aria-label={`${cur.runs} for ${cur.wickets}, ${cur.overs} overs`}>
        {cur.runs}
        <span className="slash">/</span>
        {cur.wickets}
        <span className="overs"> ({cur.overs} ov)</span>
      </p>
      <p className="muted">Run rate {cur.runRate.toFixed(2)}</p>
      {prev && target !== null && need !== null && (
        <p className="chase">
          {need > 0 ? `Target ${target}. Need ${need} from ${ballsLeft} balls` : `Target ${target} reached`}
        </p>
      )}
      {prev && (
        <p className="muted small">
          {team(prev.innings)} {prev.runs}/{prev.wickets} ({prev.overs} ov)
        </p>
      )}
      {/* Announces only wickets and boundaries, so a screen reader is not flooded every 2 seconds */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement(lastBall)}
      </div>
    </section>
  );
}