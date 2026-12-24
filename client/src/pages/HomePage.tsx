import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "../api/client";
import Hero from "../components/Hero";
import MatchCard from "../components/MatchCard";
import GenderToggle from "../components/GenderToggle";
import NewsCard from "../components/NewsCard";
import TournamentCard from "../components/TournamentCard";
import { useGender } from "../hooks/useGender";
import { useTitle } from "../hooks/useTitle";
import type { Match, NewsItem, Tournament } from "../types";

function Skeletons({ n = 3 }: { n?: number }) {
  return (
    <div className="grid" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="skeleton" />
      ))}
    </div>
  );
}

function Section({
  title,
  to,
  children,
}: {
  title: string;
  to?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="section" aria-label={title}>
      <div className="section-head">
        <h2>{title}</h2>
        {to && <Link to={to}>See all</Link>}
      </div>
      {children}
    </section>
  );
}

export default function HomePage() {
  useTitle("Live cricket scores, predictions and news");
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [news, setNews] = useState<NewsItem[] | null>(null);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [gender, setGender] = useGender();
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [m, n] = await Promise.all([
        api<{ matches: Match[] }>("/api/matches"),
        api<{ news: NewsItem[] }>("/api/news?limit=6"),
      ]);
      setMatches(m.matches);
      setNews(n.news);
      // the tournaments strip is a bonus, so a failure here must not break the page
      api<{ tournaments: Tournament[] }>("/api/tournaments").then((r) => setTournaments(r.tournaments), () => undefined);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load the page.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, attempt]);

  const shown = matches?.filter((m) => gender === "all" || m.gender === gender) ?? [];
  const live = shown.filter((m) => m.status === "live");
  const upcoming = shown.filter((m) => m.status === "upcoming");
  const results = shown.filter((m) => m.status === "completed");
  const featured = tournaments
    .filter((t) => t.status !== "completed" && (gender === "all" || t.gender === gender))
    .slice(0, 3);

  return (
    <>
      <Hero live={live[0] ?? null} />
      <div className="container">
        {error && (
          <div className="card section" role="alert">
            <p className="error">{error}</p>
            <button className="btn primary" onClick={() => setAttempt((a) => a + 1)}>
              Try again
            </button>
          </div>
        )}

        {!matches && !error && (
          <div className="section">
            <Skeletons />
          </div>
        )}

        {matches && (
          <div className="section section-head">
            <h2>Matches</h2>
            <GenderToggle value={gender} onChange={setGender} />
          </div>
        )}
        {matches && live.length > 0 && (
          <Section title="Live now">
            <div className="grid">
              {live.map((m) => (
                <MatchCard key={m.id} match={m} />
              ))}
            </div>
          </Section>
        )}
        {matches && (
          <Section title="Upcoming matches" to="/matches?tab=upcoming">
            {upcoming.length === 0 ? (
              <p className="muted">No upcoming matches scheduled.</p>
            ) : (
              <div className="grid">
                {upcoming.slice(0, 3).map((m) => (
                  <MatchCard key={m.id} match={m} />
                ))}
              </div>
            )}
          </Section>
        )}
        {matches && results.length > 0 && (
          <Section title="Recent results" to="/matches?tab=completed">
            <div className="grid">
              {results.slice(0, 3).map((m) => (
                <MatchCard key={m.id} match={m} />
              ))}
            </div>
          </Section>
        )}

        {featured.length > 0 && (
          <Section title="Tournaments" to="/tournaments">
            <div className="grid">
              {featured.map((t) => (
                <TournamentCard key={t.id} t={t} />
              ))}
            </div>
          </Section>
        )}

        <Section title="Latest news" to="/news">
          {!news && !error && <Skeletons />}
          {news && news.length === 0 && <p className="muted">No news yet.</p>}
          {news && news.length > 0 && (
            <div className="grid">
              {news.map((n) => (
                <NewsCard key={n.id} item={n} />
              ))}
            </div>
          )}
        </Section>

        <section className="section" aria-label="Features">
          <div className="features">
            <div className="card">
              <h3>Never miss a ball</h3>
              <p className="muted">Lose signal and we replay exactly what you missed when you come back.</p>
            </div>
            <div className="card">
              <h3>Predict and win</h3>
              <p className="muted">Guess the runs in each over and climb the leaderboard.</p>
            </div>
            <div className="card">
              <h3>Ask the match</h3>
              <p className="muted">Answers come only from the real ball data, never made up.</p>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
