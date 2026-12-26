import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMatch } from "react-router-dom";
import { api, ApiError } from "../api/client";
import { useAuth } from "../auth";
import MicButton from "./MicButton";
import { useReadAloud } from "../hooks/useVoice";

const SUGGESTIONS = ["Who is the top scorer?", "How many sixes so far?", "What is the run rate?", "What is LBW?"];

interface Msg {
  id: number;
  from: "me" | "ai" | "error";
  text: string;
  grounded?: boolean;
  general?: boolean;
  sources?: { title: string; url: string }[];
}

let nextId = 1;

// Floating assistant. It lives in the page layout, so the conversation survives page changes.
export default function AskWidget() {
  const { token } = useAuth();
  const onMatch = useMatch("/match/:id");
  const matchId = onMatch?.params.id ?? "demo";
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const voice = useReadAloud();

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [msgs, loading, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function ask(q: string) {
    const clean = q.trim();
    if (clean.length < 3 || loading) return;
    setMsgs((m) => [...m, { id: nextId++, from: "me", text: clean }]);
    setText("");
    setLoading(true);
    try {
      const r = await api<{ answer: string; answerable: boolean; source?: string; sources?: { title: string; url: string }[] }>(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
        method: "POST",
        token,
        body: { question: clean },
      });
      setMsgs((m) => [...m, { id: nextId++, from: "ai", text: r.answer, grounded: r.answerable, general: r.source === "cricket-knowledge", sources: r.sources }]);
      voice.speak(r.answer);
    } catch (e) {
      const msg =
        e instanceof ApiError
          ? e.status === 429
            ? "You are asking too fast. Wait a moment and try again."
            : e.message
          : "Could not get an answer.";
      setMsgs((m) => [...m, { id: nextId++, from: "error", text: msg }]);
    } finally {
      setLoading(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void ask(text);
  }

  return (
    <div className={onMatch ? "aw aw-match" : "aw"}>
      {open && (
        <section className="aw-panel" role="dialog" aria-modal="false" aria-labelledby="aw-title">
          <header className="aw-head">
            <div>
              <h2 id="aw-title">Ask the match</h2>
              <p className="small">Ask about this match or anything in cricket.</p>
            </div>
            <button
              className="icon-btn"
              aria-label="Close assistant"
              onClick={() => {
                setOpen(false);
                btnRef.current?.focus();
              }}
            >
              <span aria-hidden="true">✕</span>
            </button>
          </header>

          <div className="aw-body" aria-live="polite">
            {msgs.length === 0 && (
              <div className="aw-intro">
                <p>Hi! Ask me about the live match, or any cricket question. Try one of these:</p>
                <div className="chips">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} className="chip" onClick={() => void ask(s)} disabled={loading}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {msgs.map((m) => (
              <div key={m.id} className={`aw-msg ${m.from}`}>
                <p>{m.text}</p>
                {m.from === "ai" && (
                  <span className="aw-tag">
                    {m.general ? "General cricket knowledge (AI)" : m.grounded ? "From match data" : "Not in the match data"}
                  </span>
                )}
                {m.from === "ai" && m.sources && m.sources.length > 0 && (
                  <span className="aw-tag">
                    Sources:{" "}
                    {m.sources.map((x, i) => (
                      <a key={x.url} href={x.url} target="_blank" rel="noreferrer noopener">
                        {x.title}
                        {i < m.sources!.length - 1 ? ", " : ""}
                      </a>
                    ))}
                  </span>
                )}
              </div>
            ))}
            {loading && (
              <div className="aw-msg ai" role="status">
                <p className="muted">Thinking…</p>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {voice.supported && (
            <label className="aw-read">
              <input type="checkbox" checked={voice.enabled} onChange={voice.toggle} /> Read answers aloud
            </label>
          )}
          <form className="aw-form" onSubmit={submit}>
            <label htmlFor="aw-input" className="sr-only">
              Ask a question about the match
            </label>
            <input
              id="aw-input"
              ref={inputRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={300}
              placeholder="Ask about this match…"
              autoComplete="off"
            />
            <MicButton disabled={loading} onInterim={setText} onFinal={(t) => void ask(t)} />
            <button className="btn primary" disabled={loading || text.trim().length < 3}>
              Send
            </button>
          </form>
        </section>
      )}

      <button
        ref={btnRef}
        className="aw-fab"
        aria-expanded={open}
        aria-label={open ? "Close the match assistant" : "Open the match assistant"}
        onClick={() => setOpen((o) => !o)}
      >
        <span aria-hidden="true">{open ? "✕" : "✦"}</span>
        <span className="aw-fab-text">Ask AI</span>
      </button>
    </div>
  );
}