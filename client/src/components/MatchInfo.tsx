import { useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import type { MatchInfoData } from "../types";

// Toss, officials, pitch report, super over and live weather for a match.
export default function MatchInfo({ matchId }: { matchId: string }) {
  const [info, setInfo] = useState<MatchInfoData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api<MatchInfoData>(`/api/matches/${encodeURIComponent(matchId)}/info`)
      .then((r) => !cancelled && setInfo(r))
      .catch((e) => !cancelled && setError(e instanceof ApiError ? e.message : "Could not load the match info."));
    return () => {
      cancelled = true;
    };
  }, [matchId]);

  if (error) return <p className="error" role="alert">{error}</p>;
  if (!info) return <p className="muted loading" role="status">Loading…</p>;

  const nothing = !info.toss && info.umpires.length === 0 && !info.thirdUmpire && !info.referee && !info.pitchReport && !info.superOver && !info.weather;
  if (nothing) return <p className="card muted">No match information has been added yet.</p>;

  return (
    <div className="minfo">
      {info.toss && (
        <section className="card">
          <h3>Toss</h3>
          <p>
            <strong>{info.toss.winner}</strong> won the toss and chose to {info.toss.decision === "bat" ? "bat" : "bowl"} first.
          </p>
        </section>
      )}
      {info.superOver && (
        <section className="card">
          <h3>Super over</h3>
          <p>
            <span className="chip so">SUPER OVER</span> {info.superOver}
          </p>
        </section>
      )}
      {(info.umpires.length > 0 || info.thirdUmpire || info.referee) && (
        <section className="card">
          <h3>Match officials</h3>
          <dl className="kv">
            {info.umpires.length > 0 && (<><dt>On-field umpires</dt><dd>{info.umpires.join(" and ")}</dd></>)}
            {info.thirdUmpire && (<><dt>Third umpire</dt><dd>{info.thirdUmpire}</dd></>)}
            {info.referee && (<><dt>Match referee</dt><dd>{info.referee}</dd></>)}
          </dl>
        </section>
      )}
      {info.pitchReport && (
        <section className="card">
          <h3>Pitch report</h3>
          <p>{info.pitchReport}</p>
        </section>
      )}
      {info.weather && (
        <section className="card">
          <h3>Weather in {info.weather.place}</h3>
          <p className="wx-main">
            <strong>{info.weather.tempC}°C</strong> · {info.weather.summary}
          </p>
          <dl className="kv">
            <dt>Humidity</dt><dd>{info.weather.humidity}%</dd>
            <dt>Wind</dt><dd>{info.weather.windKmh} km/h</dd>
            {info.weather.rainChancePct !== null && (<><dt>Chance of rain today</dt><dd>{info.weather.rainChancePct}%</dd></>)}
          </dl>
          <p className="muted small">Live data from {info.weather.source}, updated every 30 minutes.</p>
        </section>
      )}
      {info.isSample && (info.toss || info.umpires.length > 0 || info.pitchReport || info.referee) && (
        <p className="muted small">Toss, officials and pitch report are typed in by the site admin. For demo and sample matches they are made-up sample details.</p>
      )}
    </div>
  );
}
