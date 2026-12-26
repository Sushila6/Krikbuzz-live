import { useEffect, useState } from "react";
import { api, ApiError } from "../api/client";

interface Item {
  innings: number;
  battingTeam: string;
  headline: string;
  highlights: string[];
  source: "ai" | "computed";
}

// The recap of every finished innings: a headline and three highlights.
// `currentInnings` changes when a new innings starts, which is when the last one has just finished.
export default function InningsRecap({ matchId, currentInnings }: { matchId: string; currentInnings: number }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      api<{ summaries: Item[] }>(`/api/matches/${encodeURIComponent(matchId)}/innings-summary`)
        .then((r) => {
          if (!cancelled) {
            setItems(r.summaries);
            setError(null);
          }
        })
        .catch((e) => !cancelled && setError(e instanceof ApiError ? e.message : "Could not load the innings recap."));
    void load();
    const t = window.setInterval(load, 20000);
    return () => {
      cancelled = true;
      window.clearInterval(t);
    };
  }, [matchId, currentInnings]);

  if (error && !items) return <p className="error" role="alert">{error}</p>;
  if (!items) return <p className="muted loading" role="status">Loading…</p>;
  if (items.length === 0) return <p className="card muted">The recap appears when an innings ends.</p>;

  return (
    <div className="recap">
      {[...items].reverse().map((s) => (
        <article className="card" key={s.innings} aria-label={`Innings ${s.innings} recap`}>
          <h3>
            Innings {s.innings}: {s.battingTeam}
            <span className={s.source === "ai" ? "chip ai" : "chip calc"}>{s.source === "ai" ? "AI recap" : "Computed"}</span>
          </h3>
          <p className="recap-head">{s.headline}</p>
          <ol className="recap-list">
            {s.highlights.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ol>
          <p className="muted small">
            {s.source === "ai"
              ? "Written by AI from this innings' ball data only. Any recap with a number or name not in the data is thrown away."
              : "Worked out from this innings' ball data by simple rules."}
          </p>
        </article>
      ))}
    </div>
  );
}
