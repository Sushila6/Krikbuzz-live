import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import { formatDate } from "../lib/format";
import { useTitle } from "../hooks/useTitle";
import type { NewsItem } from "../types";

export default function ArticlePage() {
  const { id } = useParams();
  const [item, setItem] = useState<NewsItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  useTitle(item?.title ?? "News");

  useEffect(() => {
    setItem(null);
    setError(null);
    api<{ article: NewsItem }>(`/api/news/${encodeURIComponent(id ?? "")}`).then(
      (r) => setItem(r.article),
      (e) => setError(e instanceof ApiError && e.status === 404 ? "Story not found." : "Could not load the story.")
    );
  }, [id]);

  return (
    <div className="container page">
      <article className="article">
        <p className="crumbs">
          <Link to="/news">← All news</Link>
        </p>
        {error && <p className="error" role="alert">{error}</p>}
        {!item && !error && <p className="muted loading" role="status">Loading…</p>}
        {item && (
          <>
            <span className="pill">{item.category}</span>
            <h1>{item.title}</h1>
            <p className="muted small">{formatDate(item.publishedAt)}</p>
            <p className="lead">{item.summary}</p>
            {(item.body ?? "")
              .split(/\n{2,}/)
              .filter(Boolean)
              .map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            {item.sourceUrl ? (
              <p>
                <a className="btn primary" href={item.sourceUrl} target="_blank" rel="noopener noreferrer">
                  Read the full story on {item.sourceName}
                </a>
              </p>
            ) : (
              <p className="muted small">Sample content for the demo.</p>
            )}
          </>
        )}
      </article>
    </div>
  );
}
