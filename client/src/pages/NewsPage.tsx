import { useEffect, useMemo, useState } from "react";
import { api, ApiError } from "../api/client";
import NewsCard from "../components/NewsCard";
import { useTitle } from "../hooks/useTitle";
import type { NewsItem } from "../types";

export default function NewsPage() {
  useTitle("News");
  const [news, setNews] = useState<NewsItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cat, setCat] = useState<string | null>(null);

  useEffect(() => {
    api<{ news: NewsItem[] }>("/api/news?limit=50").then(
      (r) => setNews(r.news),
      (e) => setError(e instanceof ApiError ? e.message : "Could not load news.")
    );
  }, []);

  const cats = useMemo(() => [...new Set((news ?? []).map((n) => n.category))], [news]);
  const shown = (news ?? []).filter((n) => !cat || n.category === cat);

  return (
    <div className="container page">
      <h1>Cricket news</h1>
      {cats.length > 0 && (
        <div className="chips filter" role="group" aria-label="Filter by category">
          <button className="chip" aria-pressed={cat === null} onClick={() => setCat(null)}>
            All
          </button>
          {cats.map((c) => (
            <button key={c} className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>
              {c}
            </button>
          ))}
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      {!news && !error && <p className="muted loading" role="status">Loading…</p>}
      {news && shown.length === 0 && <p className="muted">No stories.</p>}
      <div className="grid">
        {shown.map((n) => (
          <NewsCard key={n.id} item={n} />
        ))}
      </div>
    </div>
  );
}