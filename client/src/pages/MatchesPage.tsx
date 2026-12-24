import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import GenderToggle from "../components/GenderToggle";
import MatchCard from "../components/MatchCard";
import { EmptyState, ErrorState, Loading } from "../components/StateViews";
import { useGender } from "../hooks/useGender";
import { useTitle } from "../hooks/useTitle";
import type { Match } from "../types";

const TABS = [
  { id: "live", label: "Live" },
  { id: "upcoming", label: "Upcoming" },
  { id: "completed", label: "Results" },
] as const;
type TabId = (typeof TABS)[number]["id"];

export default function MatchesPage() {
  useTitle("Matches");
  const [params, setParams] = useSearchParams();
  const raw = params.get("tab");
  const tab: TabId = TABS.some((t) => t.id === raw) ? (raw as TabId) : "live";
  const [gender, setGender] = useGender();
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setMatches(null);
    setError(null);
    api<{ matches: Match[] }>(`/api/matches?status=${tab}${gender === "all" ? "" : `&gender=${gender}`}`).then(
      (r) => !cancelled && setMatches(r.matches),
      (e) => !cancelled && setError(e instanceof ApiError ? e.message : "Could not load matches.")
    );
    return () => {
      cancelled = true;
    };
  }, [tab, gender, attempt]);

  return (
    <div className="container page">
      <div className="section-head">
        <h1>Matches</h1>
        <GenderToggle value={gender} onChange={setGender} />
      </div>
      <div className="seg" role="tablist" aria-label="Match status">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setParams({ tab: t.id })}>
            {t.label}
          </button>
        ))}
      </div>
      {error && <ErrorState message={error} onRetry={() => setAttempt((a) => a + 1)} />}
      {!matches && !error && <Loading />}
      {matches && matches.length === 0 && (
        <EmptyState
          title={tab === "live" ? "No match is live right now" : tab === "upcoming" ? "No upcoming matches" : "No results yet"}
          hint={tab === "live" ? "Check Upcoming, or join the always-on demo match." : "Try the other men or women filter."}
          action={tab === "live" ? <Link to="/match/demo" className="btn primary">Watch the demo match</Link> : undefined}
        />
      )}
      {matches && matches.length > 0 && (
        <div className="grid">
          {matches.map((m) => (
            <MatchCard key={m.id} match={m} />
          ))}
        </div>
      )}
    </div>
  );
}
