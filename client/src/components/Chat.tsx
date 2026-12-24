import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, ApiError } from "../api/client";
import { useAuth } from "../auth";
import type { ChatMessage } from "../types";

interface Props {
  matchId: string;
  messages: ChatMessage[];
  onSent: (m: ChatMessage) => void;
  onLogin: () => void;
}

export default function Chat({ matchId, messages, onSent, onLogin }: Props) {
  const { user, token } = useAuth();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  // Stay at the bottom unless the fan has scrolled up to read
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    if (nearBottom) el.scrollTop = el.scrollHeight;
  }, [messages]);
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const clean = text.trim();
    if (!clean || sending || cooldown > 0) return;
    setSending(true);
    setError(null);
    try {
      const r = await api<{ message: ChatMessage }>(`/api/matches/${matchId}/chat`, {
        method: "POST",
        token,
        body: { text: clean },
      });
      onSent(r.message);
      setText("");
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.status === 429 && err.retryAfter) setCooldown(err.retryAfter);
      } else {
        setError("Could not send your message.");
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="chat">
      {messages.length === 0 && <p className="muted empty">No messages yet. Say hello!</p>}
      <ul ref={listRef} className="messages" role="log" aria-label="Fan chat" aria-live="polite">
        {messages.map((m) => (
          <li key={m.id} className={m.userId === user?.id ? "mine" : undefined}>
            <strong>{m.name}</strong> {m.text}
          </li>
        ))}
      </ul>
      {token ? (
        <form onSubmit={send} className="row">
          <label htmlFor="chat-input" className="sr-only">
            Message
          </label>
          <input
            id="chat-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={280}
            placeholder="Cheer for your team…"
            autoComplete="off"
          />
          <button className="btn primary" disabled={sending || cooldown > 0 || !text.trim()}>
            {cooldown > 0 ? `Wait ${cooldown}s` : sending ? "Sending…" : "Send"}
          </button>
        </form>
      ) : (
        <p className="muted">
          <button className="link" onClick={onLogin}>
            Sign in
          </button>{" "}
          to join the chat.
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}