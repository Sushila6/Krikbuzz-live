import { Link } from "react-router-dom";
import { formatRange } from "../lib/format";
import type { Tournament } from "../types";

const KIND: Record<Tournament["kind"], string> = { league: "League", series: "Series", world_cup: "World Cup" };

export default function TournamentCard({ t }: { t: Tournament }) {
  return (
    <Link to={`/tournaments/${t.slug}`} className="card tournament-card">
      <p className="mc-series">
        {KIND[t.kind]} · {t.format}
        {t.gender === "women" && <span className="gender-pill">Women</span>}
        {t.status === "live" && <span className="live-pill">ON NOW</span>}
      </p>
      <h3>{t.name}</h3>
      <p className="muted small">{formatRange(t.startDate, t.endDate)}</p>
      {t.location && <p className="muted small">{t.location}</p>}
      <p className="mc-foot">
        {t.teamCount ?? 0} teams · {t.matchCount ?? 0} fixtures listed
      </p>
    </Link>
  );
}