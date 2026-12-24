import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import MatchCard from "../components/MatchCard";
import TeamBadge from "../components/TeamBadge";
import { useTitle } from "../hooks/useTitle";
import type { Match, Player, TeamInfo } from "../types";

interface Detail {
  team: TeamInfo;
  players: Player[];
  matches: Match[];
}

const ROLES: Player["role"][] = ["Batter", "Wicketkeeper", "All-rounder", "Bowler"];
const ROLE_TITLE: Record<Player["role"], string> = {
  Batter: "Batters",
  Wicketkeeper: "Wicketkeepers",
  "All-rounder": "All-rounders",
  Bowler: "Bowlers",
};

export default function TeamPage() {
  const { id = "" } = useParams();
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  useTitle(data?.team.name ?? "Team");

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);
    api<Detail>(`/api/teams/${encodeURIComponent(id)}`).then(
      (d) => !cancelled && setData(d),
      (e) => !cancelled && setError(e instanceof ApiError && e.status === 404 ? "Team not found." : "Could not load the team.")
    );
    return () => {
      cancelled = true;
    };
  }, [id]);

  return (
    <div className="container page">
      <p className="crumbs">
        <Link to="/tournaments">Tournaments</Link> / {data?.team.name ?? "Team"}
      </p>
      {error && <p className="error" role="alert">{error}</p>}
      {!data && !error && <p className="muted loading" role="status">Loading…</p>}
      {data && (
        <>
          <div className="match-head">
            <TeamBadge name={data.team.name} size={56} />
            <h1>{data.team.name}</h1>
            {data.team.gender === "women" && <span className="gender-pill">Women</span>}
          </div>

          <section className="section" aria-label="Squad">
            <h2>Squad</h2>
            {data.players.length === 0 ? (
              <div className="card">
                <p>The squad has not been added yet.</p>
              </div>
            ) : (
              <>
                <p className="muted small">Sample squad. It may not match the official squad.</p>
                {ROLES.map((role) => {
                  const list = data.players.filter((p) => p.role === role);
                  if (list.length === 0) return null;
                  return (
                    <div key={role}>
                      <h3 className="role-title">{ROLE_TITLE[role]}</h3>
                      <div className="grid squad">
                        {list.map((p) => (
                          <div key={p.id} className="card player-card">
                            <strong>{p.name}</strong>
                            <span className="muted small">{[p.battingStyle, p.bowlingStyle].filter(Boolean).join(" · ")}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </>
            )}
          </section>

          {data.matches.length > 0 && (
            <section className="section" aria-label="Matches">
              <h2>Matches</h2>
              <div className="grid">
                {data.matches.map((m) => (
                  <MatchCard key={m.id} match={m} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
