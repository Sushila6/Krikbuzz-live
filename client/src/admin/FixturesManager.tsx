import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "../api/client";
import { useAuth } from "../auth";
import { formatKickoff } from "../lib/format";
import type { Match, MatchInfoData, Tournament } from "../types";
import { errMsg } from "./errMsg";

function FixtureRow({ m, onChanged, onError }: { m: Match; onChanged: () => Promise<void>; onError: (s: string | null) => void }) {
  const { token } = useAuth();
  const [stream, setStream] = useState(m.stream_url ?? "");
  const [result, setResult] = useState(m.result ?? "");
  const [hl, setHl] = useState("");
  const [busy, setBusy] = useState(false);

  async function patch(body: Record<string, unknown>) {
    setBusy(true);
    onError(null);
    try {
      await api(`/api/admin/matches/${encodeURIComponent(m.id)}`, { method: "PATCH", body, token });
      await onChanged();
    } catch (e) {
      onError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  const [infoOpen, setInfoOpen] = useState(false);
  const [f, setF] = useState({ tossWinner: "", tossDecision: "bat", umpire1: "", umpire2: "", thirdUmpire: "", matchReferee: "", pitchReport: "", weatherPlace: "", superOver: "" });
  const setField = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  // Load the saved values the first time the section is opened.
  useEffect(() => {
    if (!infoOpen) return;
    api<MatchInfoData & { weatherPlace: string | null }>(`/api/matches/${encodeURIComponent(m.id)}/info`)
      .then((i) =>
        setF({
          tossWinner: i.toss?.winner ?? "",
          tossDecision: i.toss?.decision ?? "bat",
          umpire1: i.umpires[0] ?? "",
          umpire2: i.umpires[1] ?? "",
          thirdUmpire: i.thirdUmpire ?? "",
          matchReferee: i.referee ?? "",
          pitchReport: i.pitchReport ?? "",
          weatherPlace: i.weatherPlace ?? "",
          superOver: i.superOver ?? "",
        })
      )
      .catch(() => undefined);
  }, [infoOpen, m.id]);

  async function remove() {
    if (!window.confirm(`Delete ${m.team_a} vs ${m.team_b}?`)) return;
    setBusy(true);
    onError(null);
    try {
      await api(`/api/admin/matches/${encodeURIComponent(m.id)}`, { method: "DELETE", token });
      await onChanged();
    } catch (e) {
      onError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="fixture-row">
      <div>
        <strong>
          {m.team_a} vs {m.team_b}
        </strong>
        <span className="muted small">
          {[m.series, m.format].filter(Boolean).join(" · ")} · {formatKickoff(m.scheduled_at)}
        </span>
      </div>
      <div className="fx-controls">
        <label>
          Status
          <select value={m.status} disabled={busy || m.id === "demo"} onChange={(e) => void patch({ status: e.target.value })}>
            <option value="upcoming">Upcoming</option>
            <option value="live">Live</option>
            <option value="completed">Completed</option>
          </select>
        </label>
        <label>
          YouTube link (watch, live or youtu.be)
          <span className="row">
            <input type="url" placeholder="https://www.youtube.com/watch?v=…" value={stream} onChange={(e) => setStream(e.target.value)} />
            <button className="btn" disabled={busy} onClick={() => void patch({ streamUrl: stream.trim() === "" ? null : stream.trim() })}>
              Save
            </button>
          </span>
        </label>
        <label>
          Highlights video (YouTube link, optional)
          <span className="row">
            <input type="url" placeholder="https://www.youtube.com/watch?v=…" value={hl} onChange={(e) => setHl(e.target.value)} />
            <button className="btn" disabled={busy || hl.trim() === ""} onClick={() => void patch({ highlightsUrl: hl.trim() }).then(() => setHl(""))}>
              Save
            </button>
            <button className="btn ghost" disabled={busy} onClick={() => void patch({ highlightsUrl: null })}>
              Remove
            </button>
          </span>
        </label>
        <details className="info-edit" onToggle={(e) => setInfoOpen((e.currentTarget as HTMLDetailsElement).open)}>
          <summary>Match info (toss, officials, pitch report, weather, super over)</summary>
          <div className="info-grid">
            <label>
              Toss won by
              <select value={f.tossWinner} onChange={setField("tossWinner")}>
                <option value="">Not decided</option>
                <option value={m.team_a}>{m.team_a}</option>
                <option value={m.team_b}>{m.team_b}</option>
              </select>
            </label>
            <label>
              Chose to
              <select value={f.tossDecision} onChange={setField("tossDecision")}>
                <option value="bat">Bat first</option>
                <option value="bowl">Bowl first</option>
              </select>
            </label>
            <label>On-field umpire 1<input maxLength={60} value={f.umpire1} onChange={setField("umpire1")} /></label>
            <label>On-field umpire 2<input maxLength={60} value={f.umpire2} onChange={setField("umpire2")} /></label>
            <label>Third umpire<input maxLength={60} value={f.thirdUmpire} onChange={setField("thirdUmpire")} /></label>
            <label>Match referee<input maxLength={60} value={f.matchReferee} onChange={setField("matchReferee")} /></label>
            <label className="wide">Pitch report<textarea rows={3} maxLength={600} value={f.pitchReport} onChange={setField("pitchReport")} /></label>
            <label>Weather city (blank = use the venue)<input maxLength={80} placeholder="e.g. Mumbai" value={f.weatherPlace} onChange={setField("weatherPlace")} /></label>
            <label>Super over result (if the match was tied)<input maxLength={120} placeholder="e.g. India won the super over" value={f.superOver} onChange={setField("superOver")} /></label>
          </div>
          <button
            className="btn"
            disabled={busy}
            onClick={() =>
              void patch({
                tossWinner: f.tossWinner || null,
                tossDecision: f.tossWinner ? f.tossDecision : null,
                umpire1: f.umpire1, umpire2: f.umpire2, thirdUmpire: f.thirdUmpire, matchReferee: f.matchReferee,
                pitchReport: f.pitchReport, weatherPlace: f.weatherPlace, superOver: f.superOver,
              })
            }
          >
            Save match info
          </button>
        </details>
        {m.status === "completed" && (
          <label>
            Outcome (for the points table)
            <select
              value={m.outcome === "result" ? `win:${m.winner ?? ""}` : (m.outcome ?? "")}
              disabled={busy}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "") return;
                if (v === "tie") void patch({ outcome: "tie", winner: null, ...(m.result ? {} : { result: "Match tied" }) });
                else if (v === "no_result") void patch({ outcome: "no_result", winner: null, ...(m.result ? {} : { result: "No result" }) });
                else {
                  const winner = v.slice(4);
                  void patch({ outcome: "result", winner, ...(m.result ? {} : { result: `${winner} won` }) });
                }
              }}
            >
              <option value="">Not set</option>
              <option value={`win:${m.team_a}`}>{m.team_a} won</option>
              <option value={`win:${m.team_b}`}>{m.team_b} won</option>
              <option value="tie">Tie</option>
              <option value="no_result">No result</option>
            </select>
          </label>
        )}
        {m.status === "completed" && (
          <label>
            Result text
            <span className="row">
              <input maxLength={120} value={result} onChange={(e) => setResult(e.target.value)} />
              <button className="btn" disabled={busy} onClick={() => void patch({ result: result.trim() === "" ? null : result.trim() })}>
                Save
              </button>
            </span>
          </label>
        )}
        {m.status === "upcoming" && m.id !== "demo" && (
          <button className="btn ghost" disabled={busy} onClick={() => void remove()}>
            Delete fixture
          </button>
        )}
      </div>
    </li>
  );
}

export default function FixturesManager() {
  const { token } = useAuth();
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [f, setF] = useState({ teamA: "", teamB: "", series: "", venue: "", format: "T20", when: "", gender: "men", tournamentId: "" });

  const load = useCallback(async () => {
    try {
      const r = await api<{ matches: Match[] }>("/api/matches");
      setMatches(r.matches);
    } catch (e) {
      setError(errMsg(e));
    }
  }, []);
  useEffect(() => {
    void load();
    api<{ tournaments: Tournament[] }>("/api/tournaments").then((r) => setTournaments(r.tournaments), () => undefined);
  }, [load]);

  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const body: Record<string, string | number> = {
        teamA: f.teamA,
        teamB: f.teamB,
        format: f.format,
        gender: f.gender,
        // the datetime-local box has no timezone, so it is read as the admin's local time
        scheduledAt: new Date(f.when).toISOString(),
      };
      if (f.series.trim()) body.series = f.series.trim();
      if (f.venue.trim()) body.venue = f.venue.trim();
      if (f.tournamentId) body.tournamentId = Number(f.tournamentId);
      await api("/api/admin/matches", { method: "POST", body, token });
      setF({ teamA: "", teamB: "", series: "", venue: "", format: "T20", when: "", gender: "men", tournamentId: "" });
      setOk("Fixture added.");
      await load();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-cols">
      <form className="card form" onSubmit={create}>
        <h2>Add a fixture</h2>
        <label>
          Team A
          <input required minLength={2} maxLength={40} value={f.teamA} onChange={(e) => setF({ ...f, teamA: e.target.value })} />
        </label>
        <label>
          Team B
          <input required minLength={2} maxLength={40} value={f.teamB} onChange={(e) => setF({ ...f, teamB: e.target.value })} />
        </label>
        <label>
          Series
          <input maxLength={80} value={f.series} onChange={(e) => setF({ ...f, series: e.target.value })} />
        </label>
        <label>
          Venue
          <input maxLength={80} value={f.venue} onChange={(e) => setF({ ...f, venue: e.target.value })} />
        </label>
        <label>
          Format
          <select value={f.format} onChange={(e) => setF({ ...f, format: e.target.value })}>
            <option>T20</option>
            <option>ODI</option>
            <option>Test</option>
          </select>
        </label>
        <label>
          Men's or women's
          <select value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value })}>
            <option value="men">Men</option>
            <option value="women">Women</option>
          </select>
        </label>
        <label>
          Tournament (optional)
          <select value={f.tournamentId} onChange={(e) => setF({ ...f, tournamentId: e.target.value })}>
            <option value="">None</option>
            {tournaments.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Start time
          <input type="datetime-local" required value={f.when} onChange={(e) => setF({ ...f, when: e.target.value })} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        {ok && <p className="ok" role="status">{ok}</p>}
        <button className="btn primary" disabled={busy}>
          {busy ? "Adding…" : "Add fixture"}
        </button>
        <p className="muted small">
          Only the demo match is simulated ball by ball. Other fixtures are display-only.
        </p>
      </form>

      <section className="card" aria-label="All fixtures">
        <h2>Fixtures ({matches?.length ?? 0})</h2>
        {!matches && <p className="muted" role="status">Loading…</p>}
        <ul className="plain admin-list">
          {matches?.map((m) => (
            <FixtureRow key={`${m.id}-${m.status}-${m.stream_url ?? ""}-${m.result ?? ""}`} m={m} onChanged={load} onError={setError} />
          ))}
        </ul>
      </section>
    </div>
  );
}
