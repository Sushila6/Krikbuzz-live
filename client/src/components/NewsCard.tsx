import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { categoryColor, timeAgo } from "../lib/format";
import type { NewsItem } from "../types";

export default function NewsCard({ item }: { item: NewsItem }) {
  const external = Boolean(item.sourceUrl);
  const inner: ReactNode = (
    <>
      <div className="thumb" style={item.imageUrl ? undefined : { background: categoryColor(item.category) }}>
        {item.imageUrl ? <img src={item.imageUrl} alt="" loading="lazy" /> : <span>{item.sourceName ?? item.category}</span>}
      </div>
      <div className="nc-body">
        <span className="pill">{item.category}</span>
        <h3>
          {item.title}
          {external && <span className="sr-only"> (opens {item.sourceName} in a new tab)</span>}
        </h3>
        <p className="muted">{item.summary}</p>
        <p className="muted small">
          {timeAgo(item.publishedAt)}
          {external && <> · {item.sourceName} ↗</>}
        </p>
      </div>
    </>
  );
  // Stories from other sites open the publisher's page. Our own stories open inside the app.
  return external ? (
    <a href={item.sourceUrl ?? undefined} target="_blank" rel="noopener noreferrer" className="card news-card">
      {inner}
    </a>
  ) : (
    <Link to={`/news/${item.id}`} className="card news-card">
      {inner}
    </Link>
  );
}
