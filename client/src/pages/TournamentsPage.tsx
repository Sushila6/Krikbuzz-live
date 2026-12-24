import { useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import GenderToggle from "../components/GenderToggle";
import { EmptyState, ErrorState, Loading } from "../components/StateViews";
import TournamentCard from "../components/TournamentCard";
import { useGender } from "../hooks/useGender";
import { useTitle } from "../hooks/useTitle";
import type { Tournament } from "../types";

const GROUPS: { id: Tournament["status"]; title: string }[] = [
  { id: "live", title: "On now" },
  { id: "upcoming", title: "Coming up" },
  { id: "completed", title: "Finished" },
];

export default function TournamentsPage() {
  useTitle("Tournaments");
  const [gender, setGender] = useGender();
  const [list, setList] = useState<Tournament[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setList(null);
    setError(null);
    api<{ tournaments: Tournament[] }>(`/api/tournaments${gender === "all" ? "" : `?gender=${gender}`}`).then(
      (r) => !cancelled && setList(r.tournaments),
      (e) => !cancelled && setError(e instanceof ApiError ? e.message : "Could not load tournaments.")
    );
    return () => {
      cancelled = true;
    };
  }, [gender, attempt]);

  return (
    <div className="container page">
      <div className="section-head">
        <h1>Tournaments</h1>
        <GenderToggle value={gender} onChange={setGender} />
      </div>
      <p className="muted small">Dates are an unofficial sample and may change.</p>
      {error && <ErrorState message={error} onRetry={() => setAttempt((a) => a + 1)} />}
      {!list && !error && <Loading />}
      {list && list.length === 0 && <EmptyState title="No tournaments for this filter" hint="Switch between Men, Women and All." />}
      {list &&
        GROUPS.map((g) => {
          const items = list.filter((t) => t.status === g.id);
          if (items.length === 0) return null;
          return (
            <section key={g.id} className="section" aria-label={g.title}>
              <h2>{g.title}</h2>
              <div className="grid">
                {items.map((t) => (
                  <TournamentCard key={t.id} t={t} />
                ))}
              </div>
            </section>
          );
        })}
    </div>
  );
}
