import type { ReactNode } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../auth";

// Hides a page from the wrong role. The server enforces the same rule on every admin endpoint.
export default function RequireRole({ role, children }: { role: "admin" | "fan"; children: ReactNode }) {
  const { user } = useAuth();
  const loc = useLocation();
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  if (user.role !== role) {
    return (
      <div className="container">
        <div className="card" role="alert">
          <h1>Access denied</h1>
          <p className="muted">This page is only for {role}s.</p>
          <Link to="/" className="btn primary">
            Back to home
          </Link>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}