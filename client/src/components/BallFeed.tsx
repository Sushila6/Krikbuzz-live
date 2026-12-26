import { freeHitSeqs, powerplayOf, powerplayOvers } from "../lib/cricket";
import type { Ball } from "../types";

function describe(b: Ball): { text: string; label: string; kind: string } {
  if (b.isWicket) return { text: "W", label: "Wicket", kind: "w" };
  switch (b.extraType) {
    case "wide":
      return { text: `${b.totalRuns}wd`, label: `Wide, ${b.totalRuns} runs`, kind: "extra" };
    case "no_ball":
      return { text: `${b.totalRuns}nb`, label: `No ball, ${b.totalRuns} runs`, kind: "extra" };
    case "bye":
      return { text: `${b.totalRuns}b`, label: `${b.totalRuns} byes`, kind: "extra" };
    case "leg_bye":
      return { text: `${b.totalRuns}lb`, label: `${b.totalRuns} leg byes`, kind: "extra" };
  }
  if (b.runs === 6) return { text: "6", label: "Six", kind: "six" };
  if (b.runs === 4) return { text: "4", label: "Four", kind: "four" };
  if (b.runs === 0) return { text: "•", label: "Dot ball", kind: "dot" };
  return { text: String(b.runs), label: `${b.runs} runs`, kind: "run" };
}

export default function BallFeed({ balls, format }: { balls: Ball[]; format?: string }) {
  if (balls.length === 0) {
    return <p className="muted empty">No balls yet. The next delivery will appear here.</p>;
  }
  const free = freeHitSeqs(balls);
  const ppOvers = powerplayOvers(format);
  const pp = powerplayOf(balls, format);
  return (
    <>
    {pp && (
      <p className={pp.running ? "pp-bar live" : "pp-bar"} role="status">
        <strong>Powerplay</strong> (overs 1 to {pp.overs}): {pp.runs}/{pp.wickets}
        {pp.running ? " · in progress" : " · over"}
      </p>
    )}
    <ol className="feed" aria-label="Ball by ball, newest first">
      {[...balls].reverse().map((b) => {
        const d = describe(b);
        return (
          <li key={b.seq} className="ball">
            <span className={`badge ${d.kind}`} role="img" aria-label={d.label}>
              {d.text}
            </span>
            <div>
              <div className="meta">
                {b.over}.{b.ballInOver} · {b.bowler} to {b.batter}
                {ppOvers > 0 && b.over < ppOvers && <span className="chip pp">PP</span>}
                {free.has(b.seq) && <span className="chip fh">FREE HIT</span>}
              </div>
              <div className="comm">
                {b.commentary ?? <span className="muted">…</span>}
                {b.commentarySource === "ai" && (
                  <span className="ai" title="Written by AI from this ball's data">
                    AI
                  </span>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
    </>
  );
}
