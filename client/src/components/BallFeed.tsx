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

export default function BallFeed({ balls }: { balls: Ball[] }) {
  if (balls.length === 0) {
    return <p className="muted empty">No balls yet. The next delivery will appear here.</p>;
  }
  return (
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
  );
}