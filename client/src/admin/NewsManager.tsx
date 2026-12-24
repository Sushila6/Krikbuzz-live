import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "../api/client";
import { useAuth } from "../auth";
import { timeAgo } from "../lib/format";
import type { NewsItem } from "../types";
import { errMsg } from "./errMsg";

export default function NewsManager() {
  const { token } = useAuth();
  const [items, setItems] = useState<NewsItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ title: "", summary: "", body: "", category: "General", imageUrl: "" });

  const load = useCallback(async () => {
    try {
      const r = await api<{ news: NewsItem[] }>("/api/news?limit=50");
      setItems(r.news);
    } catch (e) {
      setError(errMsg(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const body: Record<string, string> = {
        title: f.title,
        summary: f.summary,
        body: f.body,
        category: f.category || "General",
      };
      if (f.imageUrl.trim()) body.imageUrl = f.imageUrl.trim();
      await api("/api/news", { method: "POST", body, token });
      setF({ title: "", summary: "", body: "", category: "General", imageUrl: "" });
      setOk("Story published.");
      await load();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove(n: NewsItem) {
    if (!window.confirm(`Delete "${n.title}"?`)) return;
    setError(null);
    setOk(null);
    try {
      await api(`/api/news/${n.id}`, { method: "DELETE", token });
      setOk("Story deleted.");
      await load();
    } catch (err) {
      setError(errMsg(err));
    }
  }

  return (
    <div className="admin-cols">
      <form className="card form" onSubmit={create}>
        <h2>Publish a story</h2>
        <label>
          Title
          <input required minLength={3} maxLength={140} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        </label>
        <label>
          Summary
          <textarea required minLength={10} maxLength={300} rows={2} value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} />
        </label>
        <label>
          Story
          <textarea maxLength={5000} rows={5} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />
        </label>
        <label>
          Category
          <input maxLength={30} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} />
        </label>
        <label>
          Image link (optional, https only)
          <input type="url" placeholder="https://…" value={f.imageUrl} onChange={(e) => setF({ ...f, imageUrl: e.target.value })} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        {ok && <p className="ok" role="status">{ok}</p>}
        <button className="btn primary" disabled={busy}>
          {busy ? "Publishing…" : "Publish"}
        </button>
      </form>

      <section className="card" aria-label="Published stories">
        <h2>Published ({items?.length ?? 0})</h2>
        {!items && <p className="muted" role="status">Loading…</p>}
        <ul className="plain admin-list">
          {items?.map((n) => (
            <li key={n.id}>
              <div>
                <strong>{n.title}</strong>
                <span className="muted small">
                  {n.category} · {timeAgo(n.publishedAt)}
                </span>
              </div>
              <button className="btn ghost" onClick={() => void remove(n)} aria-label={`Delete ${n.title}`}>
                Delete
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}