import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import { useAuth } from "../auth";
import type { Ball, Bucket, OverScored, Prediction } from "../types";

const BUCKETS: Bucket[] = ["0-5", "6-10", "11+"];

interface Props {
  matchId: string;
  balls: Ball[];
  lastOverScored: OverScored | null;
  onLogin: () => void;
}

export default function Predictions({ matchId, balls, lastOverScored, onLogin }: Props) {
  const { token } = useAuth();
  const [mine, setMine] = useState<Prediction[]>([]);
  const [busy, setBusy] = useState<Bucket | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const loadMine = useCallback(async () => {
    if (!token) {
      setMine([]);
      return;
    }
    try {
      const r = await api<{ predictions: Prediction[] }>(`/api/matches/${matchId}/predictions/mine`, { token });
      setMine(r.predictions);
    } catch {
      /* keep the list we already have */
    }
  }, [matchId, token]);

  // Reload on login and whenever an over has just been scored
  useEffect(() => {
    void loadMine();
  }, [loadMine, lastOverScored]);

  // The next over is open until its first ball is bowled. The server enforces the lock.
  const last = balls[balls.length - 1];
  const open = last ? { innings: last.innings, over: last.over + 1 } : null;
  const isOpen = open !== null && open.over <= 19;
  const chosen = open ? mine.find((p) => p.innings === open.innings && p.over === open.over) : undefined;

  async function place(bucket: Bucket) {
    if (!open || !token) return;
    setBusy(bucket);
    setNotice(null);
    try {
      await api(`/api/matches/${matchId}/predictions`, {
        method: "POST",
        token,
        body: { innings: open.innings, over: open.over, bucket },
      });
      setNotice({ kind: "ok", text: `Locked in ${bucket} runs for over ${open.over + 1}.` });
      await loadMine();
    } catch (e) {
      setNotice({ kind: "error", text: e instanceof ApiError ? e.message : "Could not save your prediction." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="predict">
      {!open && <p className="muted">Predictions open once the match starts.</p>}
      {open && !isOpen && <p className="muted">Innings complete. Predictions reopen with the next innings.</p>}
      {open && isOpen && (
        <>
          <p>
            How many runs will be scored in <strong>over {open.over + 1}</strong>?
          </p>
          <div className="buckets" role="group" aria-label={`Predict runs in over ${open.over + 1}`}>
            {BUCKETS.map((b) => (
              <button
                key={b}
                className="btn bucket"
                aria-pressed={chosen?.bucket === b}
                disabled={!token || !!chosen || busy !== null}
                onClick={() => place(b)}
              >
                {b}
              </button>
            ))}
          </div>
          {!token && (
            <p className="muted">
              <button className="link" onClick={onLogin}>
                Sign in
              </button>{" "}
              to make a prediction.
            </p>
          )}
          {chosen && <p className="muted">Your pick for this over: {chosen.bucket}. It locks when the over starts.</p>}
        </>
      )}
      <div aria-live="polite">
        {notice && <p className={notice.kind === "error" ? "error" : "ok"}>{notice.text}</p>}
        {lastOverScored && (
          <p className="muted small">
            Over {lastOverScored.over + 1} scored: {lastOverScored.runs} runs ({lastOverScored.bucket}).
          </p>
        )}
      </div>
      {token && (
        <>
          <h3>Your recent predictions</h3>
          {mine.length === 0 ? (
            <p className="muted">None yet.</p>
          ) : (
            <ul className="plain">
              {mine.slice(0, 5).map((p) => (
                <li key={p.id}>
                  Over {p.over + 1}: {p.bucket} ·{" "}
                  {p.scored ? <strong>{p.points} pts</strong> : <span className="muted">pending</span>}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}