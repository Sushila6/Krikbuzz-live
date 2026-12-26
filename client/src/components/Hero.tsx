import { lazy, Suspense } from "react";
import { Link } from "react-router-dom";
import { useLiveScore } from "../hooks/useLiveScore";
import type { Match } from "../types";
import TeamBadge from "./TeamBadge";

// three.js is big, so it loads in its own chunk after the page is already usable.
const Hero3D = lazy(() => import("./Hero3D"));

function LiveCard({ match }: { match: Match }) {
  const scores = useLiveScore(match.id);
  const cur = scores?.[scores.length - 1];
  const batting = cur ? (cur.innings % 2 === 1 ? match.team_a : match.team_b) : null;

  return (
    <Link to={`/match/${match.id}`} className="hero-card" aria-label={`Live: ${match.team_a} versus ${match.team_b}`}>
      <p className="hc-top">
        <span className="live-pill">LIVE</span>
        <span>{[match.series, match.format].filter(Boolean).join(" · ")}</span>
      </p>
      <div className="hc-teams">
        <div>
          <TeamBadge name={match.team_a} size={44} />
          <span>{match.team_a}</span>
        </div>
        <span className="vs">vs</span>
        <div>
          <TeamBadge name={match.team_b} size={44} />
          <span>{match.team_b}</span>
        </div>
      </div>
      {cur ? (
        <>
          <p className="hc-score">
            {cur.runs}/{cur.wickets}
            <small> ({cur.overs} ov)</small>
          </p>
          <p className="hc-sub">
            {batting} batting · Run rate {cur.runRate.toFixed(2)}
          </p>
        </>
      ) : (
        <p className="hc-sub">Waiting for the first ball…</p>
      )}
      <span className="hc-cta">Open match centre →</span>
    </Link>
  );
}

export default function Hero({ live }: { live: Match | null }) {
  return (
    <section className="hero" aria-labelledby="hero-title" style={{ position: "relative", overflow: "hidden", isolation: "isolate" }}>
      <Suspense fallback={null}>
        <Hero3D />
      </Suspense>
      <div className="container hero-grid" style={{ position: "relative", zIndex: 2 }}>
        <div>
          <p className="eyebrow">Live cricket, ball by ball</p>
          <h1 id="hero-title">Every ball. Every fan. Live.</h1>
          <p className="lead">
            Follow the score the moment it changes, predict the next over, chat with fans and ask the match anything.
            If your signal drops, you pick up exactly where you left off.
          </p>
          <div className="cta-row">
            <Link to={`/match/${live ? live.id : "demo"}?tab=feed`} className="btn big solid">
              Jump to the live match →
            </Link>
            <Link to={`/match/${live ? live.id : "demo"}?tab=predict`} className="btn big outline">
              Predict &amp; win
            </Link>
          </div>
        </div>
        {live && <LiveCard match={live} />}
      </div>
      <p className="hero-note">Move your mouse over the banner to tilt the view. Ball tracking shown is an illustration.</p>
    </section>
  );
}
