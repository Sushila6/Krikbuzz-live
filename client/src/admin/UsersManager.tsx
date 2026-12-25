import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import { useAuth } from "../auth";
import { formatDate } from "../lib/format";
import { errMsg } from "./errMsg";

interface AdminUser {
  id: number;
  email: string;
  name: string;
  role: "fan" | "admin";
  createdAt: string;
}

export default function UsersManager() {
  const { token, user: me } = useAuth();
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<{ users: AdminUser[] }>("/api/admin/users?limit=200", { token });
      setUsers(r.users);
    } catch (e) {
      setError(errMsg(e));
    }
  }, [token]);
  useEffect(() => {
    void load();
  }, [load]);

  async function setRole(u: AdminUser, role: "fan" | "admin") {
    if (role === "admin" && !window.confirm(`Make ${u.name} an admin?`)) return;
    setBusyId(u.id);
    setError(null);
    try {
      await api(`/api/admin/users/${u.id}/role`, { method: "POST", body: { role }, token });
      await load();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusyId(null);
    }
  }

  async function resetPassword(u: AdminUser) {
    const pw = window.prompt(`Set a temporary password for ${u.name} (at least 8 characters). Tell them to change it on the Account page.`);
    if (!pw) return;
    if (pw.length < 8) {
      setError("The password must be at least 8 characters.");
      return;
    }
    setBusyId(u.id);
    setError(null);
    try {
      await api(`/api/admin/users/${u.id}/password`, { method: "POST", body: { password: pw }, token });
      window.alert(`Password changed for ${u.name}.`);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="card" aria-label="Users">
      <h2>Users ({users?.length ?? 0})</h2>
      {error && <p className="error" role="alert">{error}</p>}
      {!users && !error && <p className="muted" role="status">Loading…</p>}
      {users && (
        <div className="table-scroll">
          <table className="board">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Joined</th>
                <th>Role</th>
                <th>Password</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className={u.id === me?.id ? "me" : undefined}>
                  <td>{u.name}</td>
                  <td>{u.email}</td>
                  <td>{formatDate(u.createdAt)}</td>
                  <td>
                    {u.id === me?.id ? (
                      <span className="tag admin">admin (you)</span>
                    ) : (
                      <select
                        aria-label={`Role for ${u.name}`}
                        value={u.role}
                        disabled={busyId === u.id}
                        onChange={(e) => void setRole(u, e.target.value as "fan" | "admin")}
                      >
                        <option value="fan">fan</option>
                        <option value="admin">admin</option>
                      </select>
                    )}
                  </td>
                  <td>
                    {u.id !== me?.id && (
                      <button className="btn ghost" disabled={busyId === u.id} onClick={() => void resetPassword(u)}>
                        Reset
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
