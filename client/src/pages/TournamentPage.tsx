import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import MatchCard from "../components/MatchCard";
import TeamBadge from "../components/TeamBadge";
import { useTitle } from "../hooks/useTitle";
import { formatRange } from "../lib/format";
import type { Match, StandingRow, TeamInfo, Tournament } from "../types";

interface Detail {
  tournament: Tournament;
  teams: TeamInfo[];
  matches: Match[];
}

const TABS = [
  { id: "fixtures", label: "Fixtures" },
  { id: "table", label: "Points table" },
  { id: "teams", label: "Teams" },
] as const;
type TabId = (typeof TABS)[number]["id"];

function Table({ rows, kind, teams }: { rows: StandingRow[]; kind: Tournament["kind"]; teams: TeamInfo[] }) {
  const full = kind !== "series";
  const idOf = (name: string) => teams.find((t) => t.name === name)?.id;
  return (
    <div className="card table-scroll">
      <table className="board standings">
        <thead>
          <tr>
            <th>#</th>
            <th>Team</th>
            <th className="num">P</th>
            <th className="num">W</th>
            <th className="num">L</th>
            {full && <th className="num">T</th>}
            {full && <th className="num">NR</th>}
            {full && <th className="num">Pts</th>}
            {full && <th className="num">NRR</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.team}>
              <td>{i + 1}</td>
              <td>
                <span className="team-cell">
                  <TeamBadge name={r.team} size={24} />
                  {idOf(r.team) ? <Link to={`/teams/${idOf(r.team)}`}>{r.team}</Link> : r.team}
                </span>
              </td>
              <td className="num">{r.played}</td>
              <td className="num">{r.won}</td>
              <td className="num">{r.lost}</td>
              {full && <td className="num">{r.tied}</td>}
              {full && <td className="num">{r.noResult}</td>}
              {full && <td className="num"><strong>{r.points}</strong></td>}
              {full && <td className="num">{r.nrr > 0 ? `+${r.nrr.toFixed(3)}` : r.nrr.toFixed(3)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {full && <p className="muted small">Win = 2 points. Tie or no result = 1 point each. NRR = net run rate.</p>}
    </div>
  );
}

export default function TournamentPage() {
  const { slug = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const raw = params.get("tab");
  const tab: TabId = TABS.some((t) => t.id === raw) ? (raw as TabId) : "fixtures";
  const [data, setData] = useState<Detail | null>(null);
  const [table, setTable] = useState<StandingRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useTitle(data?.tournament.name ?? "Tournament");

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setTable(null);
    setError(null);
    Promise.all([
      api<Detail>(`/api/tournaments/${encodeURIComponent(slug)}`),
      api<{ table: StandingRow[] }>(`/api/tournaments/${encodeURIComponent(slug)}/standings`),
    ]).then(
      ([d, s]) => {
        if (cancelled) return;
        setData(d);
        setTable(s.table);
      },
      (e) => !cancelled && setError(e instanceof ApiError && e.status === 404 ? "Tournament not found." : "Could not load the tournament.")
    );
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const t = data?.tournament;
  return (
    <div className="container page">
      <p className="crumbs">
        <Link to="/tournaments">Tournaments</Link> / {t?.name ?? slug}
      </p>
      {error && <p className="error" role="alert">{error}</p>}
      {!data && !error && <p className="muted loading" role="status">Loading…</p>}
      {data && t && (
        <>
          <h1>
            {t.name} {t.gender === "women" && <span className="gender-pill">Women</span>}
          </h1>
          <p className="muted">
            {formatRange(t.startDate, t.endDate)}
            {t.location ? ` · ${t.location}` : ""} · {t.format}
          </p>
          {t.note && <p className="devhint">{t.note}</p>}
          {t.isSample && <p className="muted small">Sample data, not an official schedule or result.</p>}

          <div className="seg" role="tablist" aria-label="Tournament sections">
            {TABS.map((x) => (
              <button key={x.id} role="tab" aria-selected={tab === x.id} onClick={() => setParams({ tab: x.id })}>
                {x.label}
              </button>
            ))}
          </div>

          {tab === "fixtures" &&
            (data.matches.length === 0 ? (
              <div className="card">
                <p>Fixtures to be announced.</p>
              </div>
            ) : (
              <div className="grid">
                {data.matches.map((m) => (
                  <MatchCard key={m.id} match={m} />
                ))}
              </div>
            ))}

          {tab === "table" && table && <Table rows={table} kind={t.kind} teams={data.teams} />}

          {tab === "teams" && (
            <div className="grid">
              {data.teams.map((tm) => (
                <Link key={tm.id} to={`/teams/${tm.id}`} className="card team-tile">
                  <TeamBadge name={tm.name} size={44} />
                  <div>
                    <strong>{tm.name}</strong>
                    <span className="muted small">{tm.shortName}</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
