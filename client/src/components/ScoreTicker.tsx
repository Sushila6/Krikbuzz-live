import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { formatKickoff } from "../lib/format";
import type { Match } from "../types";

const REFRESH_MS = 20_000;

function detail(m: Match): string {
  if (m.status === "live") return "LIVE";
  if (m.status === "upcoming") return formatKickoff(m.scheduled_at);
  return m.result ?? "Completed";
}

/** A thin strip under the header: live matches first, then next up, then latest results. */
export default function ScoreTicker() {
  const [items, setItems] = useState<Match[]>([]);

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      api<{ matches: Match[] }>("/api/matches").then(
        (r) => {
          if (cancelled) return;
          const by = (s: string) => r.matches.filter((m) => m.status === s);
          setItems([...by("live"), ...by("upcoming").slice(0, 4), ...by("completed").slice(0, 3)]);
        },
        () => undefined // a ticker must never show errors
      );
    void load();
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, REFRESH_MS);
    return () => {
      cancelled = true;
      window.clearInterval(t);
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <nav className="ticker" aria-label="Matches at a glance">
      <ul className="ticker-row">
        {items.map((m) => (
          <li key={m.id}>
            <Link to={`/match/${m.id}`} className={m.status === "live" ? "tk live" : "tk"}>
              <strong>
                {m.team_a} v {m.team_b}
              </strong>
              <span className="tk-detail">{detail(m)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
