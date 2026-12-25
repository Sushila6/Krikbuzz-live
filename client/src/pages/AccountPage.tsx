import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { api, ApiError } from "../api/client";
import { useAuth } from "../auth";
import { SECURITY_QUESTIONS } from "../lib/securityQuestions";
import { useTitle } from "../hooks/useTitle";
import { useToast } from "../toast";

export default function AccountPage() {
  useTitle("My account");
  const { user, token } = useAuth();
  const toast = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null | undefined>(undefined); // undefined = still loading
  const [question, setQuestion] = useState<string>(SECURITY_QUESTIONS[0]);
  const [answer, setAnswer] = useState("");
  const [secPw, setSecPw] = useState("");
  const [secBusy, setSecBusy] = useState(false);
  const [secError, setSecError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    api<{ question: string | null }>("/api/auth/security", { token })
      .then((r) => setSaved(r.question))
      .catch(() => setSaved(null));
  }, [token]);

  if (!user || !token) return <Navigate to="/login?next=/account" replace />;

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    if (next !== again) {
      setPwError("The two new passwords are not the same.");
      return;
    }
    setPwBusy(true);
    setPwError(null);
    try {
      await api("/api/auth/password", { method: "POST", body: { currentPassword: current, newPassword: next }, token });
      toast.show("Password changed successfully.");
      setCurrent("");
      setNext("");
      setAgain("");
    } catch (err) {
      setPwError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
    } finally {
      setPwBusy(false);
    }
  }

  async function saveSecurity(e: FormEvent) {
    e.preventDefault();
    setSecBusy(true);
    setSecError(null);
    try {
      await api("/api/auth/security", { method: "POST", body: { question, answer, currentPassword: secPw || undefined }, token });
      toast.show("Security question saved.");
      setSaved(question);
      setAnswer("");
      setSecPw("");
    } catch (err) {
      setSecError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
    } finally {
      setSecBusy(false);
    }
  }

  return (
    <div className="container page account">
      <h1>My account</h1>
      <section className="card">
        <h2>Profile</h2>
        <p>
          <strong>{user.name}</strong> <span className={user.role === "admin" ? "tag admin" : "tag"}>{user.role}</span>
        </p>
        <p className="muted">{user.email}</p>
      </section>

      <section className="card">
        <h2>Change password</h2>
        <form onSubmit={changePassword} className="stack">
          <label>
            Current password
            <input type="password" required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
          </label>
          <label>
            New password
            <input type="password" required minLength={8} maxLength={100} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
          </label>
          <label>
            Type the new password again
            <input type="password" required minLength={8} maxLength={100} autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
          </label>
          {pwError && <p className="error" role="alert">{pwError}</p>}
          <button className="btn primary" disabled={pwBusy}>{pwBusy ? "Saving…" : "Change password"}</button>
        </form>
        <p className="muted small">
          Signed up with Google and never chose a password? Save a security question below, then use{" "}
          <Link to="/forgot-password">Forgot password</Link> to set one.
        </p>
      </section>

      <section className="card">
        <h2>Security question</h2>
        <p className="muted">
          {saved ? <>Saved: <strong>{saved}</strong>. </> : saved === null ? <>You have not set one yet. </> : null}
          If you forget your password, answering this question lets you set a new one.
        </p>
        <form onSubmit={saveSecurity} className="stack">
          <label>
            Question
            <select value={question} onChange={(e) => setQuestion(e.target.value)}>
              {SECURITY_QUESTIONS.map((q) => (
                <option key={q} value={q}>
                  {q}
                </option>
              ))}
            </select>
          </label>
          <label>
            Your answer
            <input required minLength={2} maxLength={100} autoComplete="off" value={answer} onChange={(e) => setAnswer(e.target.value)} />
          </label>
          {saved && (
            <label>
              Your current password (needed to change it)
              <input type="password" required autoComplete="current-password" value={secPw} onChange={(e) => setSecPw(e.target.value)} />
            </label>
          )}
          {secError && <p className="error" role="alert">{secError}</p>}
          <button className="btn" disabled={secBusy}>{secBusy ? "Saving…" : saved ? "Change question" : "Save question"}</button>
        </form>
      </section>
    </div>
  );
}
