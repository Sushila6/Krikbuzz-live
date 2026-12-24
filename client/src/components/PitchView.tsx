import type { CSSProperties } from "react";
import type { Ball } from "../types";

// Animated top-down view of the ground. It only DRAWS the last ball from the real ball data.
// Nothing here is invented: the direction of a shot is cosmetic, the result text is from the data.

const CX = 200;
const CY = 150;
const RX = 185; // boundary rope radii
const RY = 135;

function describe(b: Ball): { label: string; kind: "dot" | "run" | "four" | "six" | "wicket" | "extra" } {
  if (b.isWicket) return { label: "WICKET!", kind: "wicket" };
  if (b.extraType === "wide") return { label: b.extras > 1 ? `Wide + ${b.extras - 1}` : "Wide", kind: "extra" };
  if (b.extraType === "no_ball") return { label: b.runs > 0 ? `No ball + ${b.runs}` : "No ball", kind: "extra" };
  if (b.extraType === "bye" || b.extraType === "leg_bye") {
    return { label: `${b.extras} ${b.extraType === "bye" ? "bye" : "leg bye"}${b.extras === 1 ? "" : "s"}`, kind: "extra" };
  }
  if (b.runs === 6) return { label: "SIX!", kind: "six" };
  if (b.runs === 4) return { label: "FOUR!", kind: "four" };
  if (b.runs === 0) return { label: "Dot ball", kind: "dot" };
  return { label: `${b.runs} run${b.runs === 1 ? "" : "s"}`, kind: "run" };
}

// Same ball always gives the same direction, so a refresh replays the same picture.
function shotVector(b: Ball, kind: string): { dx: number; dy: number } {
  const angle = (((b.seq * 137) % 360) * Math.PI) / 180;
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const reach =
    kind === "four" || kind === "six" ? 0.98 : kind === "run" ? 0.25 + 0.13 * Math.min(b.runs, 3) : kind === "extra" ? 0.35 : 0.06;
  return { dx: Math.round(ux * RX * reach), dy: Math.round(uy * RY * reach) };
}

export default function PitchView({ ball }: { ball: Ball | null }) {
  if (!ball) {
    return (
      <div className="pitch-wrap">
        <p className="muted">Waiting for the first ball…</p>
      </div>
    );
  }

  const { label, kind } = describe(ball);
  const { dx, dy } = shotVector(ball, kind);
  const ballNo = `${ball.over}.${ball.ballInOver}`;
  const shotStyle = { "--dx": `${dx}px`, "--dy": `${dy}px` } as CSSProperties;
  const showShot = kind !== "wicket";

  return (
    <div className="pitch-wrap">
      <svg className="pitch" viewBox="0 0 400 300" role="img" aria-label={`Last ball: ${label}`} key={ball.seq}>
        <ellipse cx={CX} cy={CY} rx={RX + 8} ry={RY + 8} className="pitch-out" />
        <ellipse cx={CX} cy={CY} rx={RX} ry={RY} className="pitch-grass" />
        <ellipse cx={CX} cy={CY} rx={RX * 0.5} ry={RY * 0.5} className="pitch-ring" />
        <ellipse cx={CX} cy={CY} rx={RX} ry={RY} className="pitch-rope" />
        <rect x={CX - 11} y={CY - 52} width={22} height={104} rx={3} className="pitch-strip" />
        {/* stumps at both ends */}
        <g className={kind === "wicket" ? "stumps hit" : "stumps"}>
          <rect x={CX - 5} y={CY - 56} width={10} height={4} />
          <rect x={CX - 5} y={CY + 52} width={10} height={4} />
        </g>
        {/* bowler end is the top, batter end the bottom */}
        <circle cx={CX} cy={CY - 66} r={6} className="player bowler" />
        <circle cx={CX + 14} cy={CY + 46} r={6} className="player batter" />

        <circle cx={CX} cy={CY + 40} r={4.5} className="ball deliver" />
        {showShot && (
          <g transform={`translate(${CX} ${CY + 40})`}>
            <circle r={4.5} className={`ball shot ${kind}`} style={shotStyle} />
          </g>
        )}
        {kind === "wicket" && <circle cx={CX} cy={CY + 52} r={4.5} className="ball wicket-ball" />}
      </svg>

      <div className={`pitch-result ${kind}`} role="status">
        <strong>{label}</strong>
        <span>
          {ball.batter} v {ball.bowler} · {ballNo}
        </span>
      </div>
      {ball.commentary && <p className="pitch-comment">{ball.commentary}</p>}
    </div>
  );
}