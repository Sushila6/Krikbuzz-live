import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import { useAuth, type Session } from "../auth";
import AuthShell from "../components/AuthShell";
import GoogleButton from "../components/GoogleButton";
import { SECURITY_QUESTIONS } from "../lib/securityQuestions";
import { useTitle } from "../hooks/useTitle";

type Mode = "otp" | "password" | "signup";

// The email-code login is hidden unless VITE_OTP=on. It needs working email, which free hosting does not allow.
const OTP_ON = import.meta.env.VITE_OTP === "on";

// Only same-site paths are allowed, so ?next= can never send someone to another website.
function safeNext(raw: string | null): string | null {
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : null;
}

interface OtpRequestReply {
  message: string;
  devCode?: string;
}

export default function LoginPage() {
  useTitle("Sign in");
  const { user, login, signup, adopt } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const [mode, setMode] = useState<Mode>(params.get("mode") === "signup" ? "signup" : OTP_ON ? "otp" : "password");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [question, setQuestion] = useState<string>(SECURITY_QUESTIONS[0]);
  const [answer, setAnswer] = useState("");
  const [hold, setHold] = useState(false); // keeps this page open while the security question is saved

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  if (user && !hold) return <Navigate to={next ?? (user.role === "admin" ? "/admin" : "/")} replace />;

  function done(role: string) {
    nav(next ?? (role === "admin" ? "/admin" : "/"), { replace: true });
  }

  function switchMode(m: Mode) {
    setMode(m);
    setError(null);
    setInfo(null);
  }

  async function sendCode(e?: FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const r = await api<OtpRequestReply>("/api/auth/otp/request", { method: "POST", body: { email } });
      setCodeSent(true);
      setDevCode(r.devCode ?? null);
      setInfo(r.message);
      setCooldown(60);
    } catch (err) {
      if (err instanceof ApiError && err.status === 429 && err.retryAfter) setCooldown(err.retryAfter);
      setError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = name.trim() ? { email, code, name: name.trim() } : { email, code };
      const r = await api<Session & { created: boolean }>("/api/auth/otp/verify", { method: "POST", body });
      adopt({ token: r.token, user: r.user });
      done(r.user.role);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function onGoogle(credential: string) {
    setBusy(true);
    setError(null);
    try {
      const r = await api<Session & { created: boolean }>("/api/auth/google", { method: "POST", body: { credential } });
      adopt({ token: r.token, user: r.user });
      done(r.user.role);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Google sign-in failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function submitPassword(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "signup") {
        setHold(true);
        const session = await signup(email, password, name);
        try {
          await api("/api/auth/security", { method: "POST", body: { question, answer }, token: session.token });
        } catch {
          // The account exists. The question can be added later on the Account page.
        }
        setHold(false); // the redirect at the top of this page takes over
        return;
      }
      await login(email, password);
      // the auth context now holds the user, so the redirect at the top of this page takes over
    } catch (err) {
      setHold(false);
      setError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
      setBusy(false);
    }
  }

  const signupMode = mode === "signup";
  const panelAction = signupMode ? (
    <button type="button" className="ac-btn" onClick={() => switchMode("password")}>
      Sign in
    </button>
  ) : (
    <button type="button" className="ac-btn" onClick={() => switchMode("signup")}>
      Sign up
    </button>
  );

  return (
    <AuthShell
      side={signupMode ? "left" : "right"}
      panelTitle={signupMode ? "Welcome back!" : "Hello, fan!"}
      panelText={
        signupMode
          ? "Already registered? Sign in to keep your predictions and your place on the leaderboard."
          : "New to Krikbuzz Live? Create an account and start predicting every over."
      }
      panelAction={panelAction}
      title={signupMode ? "Create account" : "Sign in"}
      subtitle={signupMode ? "Join the fans. It takes a minute." : "Welcome back. Pick up where you left off."}
      contentKey={mode}
    >
      <GoogleButton signup={signupMode} onCredential={(c) => void onGoogle(c)} />

      {OTP_ON && !signupMode && (
        <div className="seg" role="tablist" aria-label="Sign in method">
          <button role="tab" aria-selected={mode === "otp"} onClick={() => switchMode("otp")}>
            Email code
          </button>
          <button role="tab" aria-selected={mode === "password"} onClick={() => switchMode("password")}>
            Password
          </button>
        </div>
      )}

      {mode === "otp" && !codeSent && (
        <form onSubmit={sendCode}>
          <label>
            Email
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <p className="muted small">We will email you a 6-digit code. New here? An account is created for you.</p>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn primary wide" disabled={busy || cooldown > 0}>
            {busy ? "Sending…" : cooldown > 0 ? `Wait ${cooldown}s` : "Send code"}
          </button>
        </form>
      )}

      {mode === "otp" && codeSent && (
        <form onSubmit={verify}>
          <p role="status">{info ?? "Check your email for the code."}</p>
          {devCode && (
            <p className="devhint">
              Development mode: no email is sent. Your code is <strong>{devCode}</strong>.
            </p>
          )}
          <label>
            6-digit code
            <input
              className="code-input"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            />
          </label>
          <label>
            Your name (only if you are new)
            <input autoComplete="name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="row">
            <button className="btn primary" disabled={busy || code.length !== 6}>
              {busy ? "Checking…" : "Verify and sign in"}
            </button>
            <button type="button" className="btn ghost" disabled={busy || cooldown > 0} onClick={() => void sendCode()}>
              {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
            </button>
          </div>
          <button
            type="button"
            className="link"
            onClick={() => {
              setCodeSent(false);
              setCode("");
              setError(null);
            }}
          >
            Use a different email
          </button>
        </form>
      )}

      {mode !== "otp" && (
        <form onSubmit={submitPassword}>
          {signupMode && (
            <label>
              Name
              <input required maxLength={40} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
          )}
          <label>
            Email
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label>
            Password
            <input
              type="password"
              required
              minLength={8}
              autoComplete={signupMode ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {signupMode && <p className="muted small">At least 8 characters.</p>}
          {signupMode && (
            <>
              <label>
                Security question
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
              <p className="muted small">If you forget your password, this answer lets you set a new one. Pick something only you know.</p>
            </>
          )}
          {!signupMode && (
            <p className="forgot">
              <Link to="/forgot-password">Forgot password?</Link>
            </p>
          )}
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn primary wide" disabled={busy}>
            {busy ? "Please wait…" : signupMode ? "Create account" : "Sign in"}
          </button>
        </form>
      )}

      <p className="terms small">
        By continuing you agree to our <Link to="/terms">Terms</Link> and <Link to="/privacy">Privacy Policy</Link>.
      </p>
    </AuthShell>
  );
}
