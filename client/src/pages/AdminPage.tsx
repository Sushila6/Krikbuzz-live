import { useEffect, useState } from "react";
import { api } from "../api/client";
import { useAuth } from "../auth";
import FixturesManager from "../admin/FixturesManager";
import NewsManager from "../admin/NewsManager";
import UsersManager from "../admin/UsersManager";
import { errMsg } from "../admin/errMsg";
import { useTitle } from "../hooks/useTitle";

type Tab = "overview" | "news" | "fixtures" | "users";
const TABS: { id: Tab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "news", label: "News" },
  { id: "fixtures", label: "Fixtures" },
  { id: "users", label: "Users" },
];

function Overview() {
  const { token } = useAuth();
  const [stats, setStats] = useState<Record<string, number> | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<Record<string, number>>("/api/admin/stats", { token }).then(setStats, (e) => setError(errMsg(e)));
  }, [token]);
  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      {!stats && !error && <p className="muted" role="status">Loading…</p>}
      {stats && (
        <div className="stats">
          {Object.entries(stats).map(([k, v]) => (
            <div key={k} className="card stat">
              <strong>{v}</strong>
              <span className="muted">{k.replace(/([A-Z])/g, " $1").toLowerCase()}</span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export default function AdminPage() {
  useTitle("Admin");
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("overview");

  return (
    <div className="container page">
      <h1>Admin dashboard</h1>
      <p className="muted">Signed in as {user?.name}.</p>
      <div className="seg" role="tablist" aria-label="Admin sections">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === "overview" && <Overview />}
      {tab === "news" && <NewsManager />}
      {tab === "fixtures" && <FixturesManager />}
      {tab === "users" && <UsersManager />}
    </div>
  );
}