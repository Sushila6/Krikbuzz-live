import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, ApiError } from "../api/client";
import AuthShell from "../components/AuthShell";
import { useTitle } from "../hooks/useTitle";
import { useToast } from "../toast";

// Forgot password without email, in two easy steps:
//   1. type your email   2. answer your security question and choose a new password
export default function ForgotPasswordPage() {
  useTitle("Forgot password");
  const nav = useNavigate();
  const toast = useToast();
  const [step, setStep] = useState<1 | 2>(1);
  const [email, setEmail] = useState("");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const t = window.setTimeout(() => setWait((w) => w - 1), 1000);
    return () => window.clearTimeout(t);
  }, [wait]);

  function fail(err: unknown) {
    if (err instanceof ApiError && err.status === 429 && err.retryAfter) setWait(err.retryAfter);
    setError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
  }

  async function getQuestion(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ question: string }>("/api/auth/security-question", { method: "POST", body: { email } });
      setQuestion(r.question);
      setStep(2);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password !== again) {
      setError("The two passwords are not the same.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api("/api/auth/recover", { method: "POST", body: { email, answer, password } });
      toast.show("Password changed successfully. Please sign in.");
      nav("/login?mode=password", { replace: true });
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      side="left"
      panelTitle="Remembered it?"
      panelText="Good news. Go back and sign in with your password."
      panelAction={
        <Link to="/login?mode=password" className="ac-btn">
          Sign in
        </Link>
      }
      title="Forgot password?"
      subtitle={step === 1 ? "Type your email and we will ask your security question." : "Answer your security question, then choose a new password."}
      contentKey={`forgot-${step}`}
    >
      {step === 1 ? (
        <form onSubmit={getQuestion}>
          <label>
            Email
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn primary wide" disabled={busy || wait > 0}>
            {busy ? "Please wait…" : wait > 0 ? `Wait ${wait}s` : "Continue"}
          </button>
        </form>
      ) : (
        <form onSubmit={submit}>
          <p className="np-warn" role="status">
            <strong>{question}</strong>
          </p>
          <label>
            Your answer
            <input required autoComplete="off" value={answer} onChange={(e) => setAnswer(e.target.value)} />
          </label>
          <label>
            New password
            <input type="password" required minLength={8} maxLength={100} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <label>
            Type it again
            <input type="password" required minLength={8} maxLength={100} autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn primary wide" disabled={busy || wait > 0}>
            {busy ? "Saving…" : wait > 0 ? `Wait ${wait}s` : "Change password"}
          </button>
          <button type="button" className="link" onClick={() => { setStep(1); setError(null); setAnswer(""); }}>
            Use a different email
          </button>
        </form>
      )}
      <details className="lost">
        <summary>I cannot answer the question</summary>
        <ul>
          <li>Signed up with Google? Use the Google button on the sign-in page.</li>
          <li>Otherwise ask an admin. They can set a temporary password for you from the Admin page.</li>
        </ul>
      </details>
    </AuthShell>
  );
}
