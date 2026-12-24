import { Link } from "react-router-dom";
import { formatKickoff } from "../lib/format";
import type { Match } from "../types";
import TeamBadge from "./TeamBadge";

export default function MatchCard({ match }: { match: Match }) {
  const live = match.status === "live";
  return (
    <Link to={`/match/${match.id}`} className="card match-card" aria-label={`${match.team_a} versus ${match.team_b}`}>
      <p className="mc-series">
        {[match.series, match.format].filter(Boolean).join(" · ")}
        {match.gender === "women" && <span className="gender-pill">Women</span>}
        {live && <span className="live-pill">LIVE</span>}
      </p>
      <div className="mc-team">
        <TeamBadge name={match.team_a} />
        <span>{match.team_a}</span>
      </div>
      <div className="mc-team">
        <TeamBadge name={match.team_b} />
        <span>{match.team_b}</span>
      </div>
      <p className="mc-foot">
        {live && "Follow every ball live"}
        {match.status === "upcoming" && formatKickoff(match.scheduled_at)}
        {match.status === "completed" && (match.result ?? "Match completed")}
      </p>
      {match.venue && <p className="muted small">{match.venue}</p>}
    </Link>
  );
}
