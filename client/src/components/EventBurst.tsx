import { useEffect, useRef, useState } from "react";
import type { Ball } from "../types";

// Floating emojis for fours and sixes, and flying bails for a wicket.
// It only reacts to balls that arrive AFTER the page opened, never to the history.

interface Particle {
  id: number;
  emoji: string;
  left: number; // percent
  delay: number; // seconds
  size: number; // rem
  drift: number; // px
}
interface Burst {
  id: number;
  kind: "four" | "six" | "wicket";
  particles: Particle[];
}

const EMOJIS = {
  four: ["🏏", "🔥", "👏", "✨"],
  six: ["🚀", "🎆", "🎉", "💥", "🔥"],
  wicket: ["💥", "☝️", "😮"],
};

let nextId = 1;

function make(kind: Burst["kind"]): Burst {
  const count = kind === "six" ? 16 : kind === "four" ? 10 : 6;
  const list = EMOJIS[kind];
  return {
    id: nextId++,
    kind,
    particles: Array.from({ length: count }, (_, i) => ({
      id: i,
      emoji: list[Math.floor(Math.random() * list.length)],
      left: 8 + Math.random() * 84,
      delay: Math.random() * 0.5,
      size: 1.4 + Math.random() * 1.4,
      drift: Math.round((Math.random() - 0.5) * 120),
    })),
  };
}

function Stumps() {
  return (
    <svg className="bails" viewBox="0 0 120 90" aria-hidden="true">
      <rect x="30" y="30" width="6" height="56" rx="2" className="stump s1" />
      <rect x="57" y="30" width="6" height="56" rx="2" className="stump s2" />
      <rect x="84" y="30" width="6" height="56" rx="2" className="stump s3" />
      <rect x="30" y="24" width="30" height="5" rx="2" className="bail b1" />
      <rect x="60" y="24" width="30" height="5" rx="2" className="bail b2" />
    </svg>
  );
}

export default function EventBurst({ ball, enabled }: { ball: Ball | null; enabled: boolean }) {
  const [burst, setBurst] = useState<Burst | null>(null);
  const seen = useRef<number>(ball?.seq ?? 0); // the ball already on screen at page load is not celebrated
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!ball || ball.seq <= seen.current) return;
    seen.current = ball.seq;
    if (!enabled) return;
    let kind: Burst["kind"] | null = null;
    if (ball.isWicket) kind = "wicket";
    else if (!ball.extraType && ball.runs === 6) kind = "six";
    else if (!ball.extraType && ball.runs === 4) kind = "four";
    if (!kind) return;
    setBurst(make(kind));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setBurst(null), 2800);
  }, [ball, enabled]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (!burst) return null;
  return (
    <div className="burst" aria-hidden="true" key={burst.id}>
      <div className={`burst-word ${burst.kind}`}>
        {burst.kind === "wicket" ? "WICKET!" : burst.kind === "six" ? "SIX!" : "FOUR!"}
        {burst.kind === "wicket" && <Stumps />}
      </div>
      {burst.particles.map((p) => (
        <span
          key={p.id}
          className="burst-emoji"
          style={{
            left: `${p.left}%`,
            fontSize: `${p.size}rem`,
            animationDelay: `${p.delay}s`,
            ["--drift" as string]: `${p.drift}px`,
          }}
        >
          {p.emoji}
        </span>
      ))}
    </div>
  );
}