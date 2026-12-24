import { useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import TeamBadge from "./TeamBadge";
import type { MatchSummaryData } from "../types";

// Top scorers and wicket-takers for each innings of a match.
export default function MatchSummary({ matchId, refreshMs }: { matchId: string; refreshMs?: number }) {
  const [data, setData] = useState<MatchSummaryData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    const load = async () => {
      if (document.visibilityState === "visible" || !refreshMs) {
        try {
          const r = await api<MatchSummaryData>(`/api/matches/${encodeURIComponent(matchId)}/summary`);
          if (!cancelled) {
            setData(r);
            setError(null);
          }
        } catch (e) {
          if (!cancelled) setError(e instanceof ApiError ? e.message : "Could not load the summary.");
        }
      }
      if (!cancelled && refreshMs) timer = window.setTimeout(load, refreshMs);
    };
    void load();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [matchId, refreshMs]);

  if (error && !data) return <p className="error" role="alert">{error}</p>;
  if (!data) return <p className="muted loading" role="status">Loading…</p>;
  if (data.innings.length === 0) {
    return (
      <div className="card">
        <p>Scorecard not available for this match.</p>
      </div>
    );
  }

  return (
    <div className="summary">
      {data.innings.map((inn, idx) => {
        const current = data.source === "live" && idx === data.innings.length - 1;
        return (
          <section key={idx} className="card inn" aria-label={`${inn.battingTeam} innings`}>
            <header className="inn-head">
              <TeamBadge name={inn.battingTeam} size={28} />
              <h3>{inn.battingTeam}</h3>
              {current && <span className="live-pill">NOW</span>}
              <span className="inn-score">
                {inn.runs}/{inn.wickets} <small>({inn.overs} ov)</small>
              </span>
            </header>

            <h4>Top batters</h4>
            <table className="board">
              <thead>
                <tr><th>Batter</th><th className="num">Runs</th><th className="num">Balls</th><th className="num">4s</th><th className="num">6s</th></tr>
              </thead>
              <tbody>
                {inn.topBatters.map((b) => (
                  <tr key={b.name}>
                    <td>{b.name}</td>
                    <td className="num"><strong>{b.runs}</strong></td>
                    <td className="num">{b.balls}</td>
                    <td className="num">{b.fours}</td>
                    <td className="num">{b.sixes}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <h4>Top bowlers</h4>
            <table className="board">
              <thead>
                <tr><th>Bowler</th><th className="num">Wkts</th><th className="num">Runs</th><th className="num">Overs</th></tr>
              </thead>
              <tbody>
                {inn.topBowlers.map((b) => (
                  <tr key={b.name}>
                    <td>{b.name}</td>
                    <td className="num"><strong>{b.wickets}</strong></td>
                    <td className="num">{b.runs}</td>
                    <td className="num">{b.overs}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        );
      })}
      <p className="muted small">
        {data.source === "live"
          ? "Worked out from this match's ball data. Wickets are credited to the bowler (run-outs are not separated)."
          : "Sample scorecard for the demo, not a real match."}
      </p>
    </div>
  );
}
