import { useState, type FormEvent } from "react";
import { api, ApiError } from "../api/client";
import { useAuth } from "../auth";
import MicButton from "./MicButton";
import { useReadAloud } from "../hooks/useVoice";

const SUGGESTIONS = ["Who is the top scorer?", "How many sixes so far?", "What was the last over?", "What is the run rate?"];

interface Answer {
  question: string;
  answer: string;
  answerable: boolean;
  general?: boolean;
}

export default function AskMatch({ matchId }: { matchId: string }) {
  const { token } = useAuth();
  const voice = useReadAloud();
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Answer | null>(null);

  async function ask(q: string) {
    const clean = q.trim();
    if (clean.length < 3 || loading) return;
    setLoading(true);
    setError(null);
    try {
      const r = await api<{ answer: string; answerable: boolean; source?: string }>(`/api/matches/${matchId}/ask`, {
        method: "POST",
        token,
        body: { question: clean },
      });
      setResult({ question: clean, answer: r.answer, answerable: r.answerable, general: r.source === "cricket-knowledge" });
      voice.speak(r.answer);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not get an answer.");
    } finally {
      setLoading(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void ask(question);
  }

  return (
    <div className="ask">
      <form onSubmit={submit} className="row">
        <label htmlFor="ask-input" className="sr-only">
          Ask a question about the match
        </label>
        <input
          id="ask-input"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={300}
          placeholder="Ask about this match…"
          autoComplete="off"
        />
        <MicButton
          disabled={loading}
          onInterim={setQuestion}
          onFinal={(t) => {
            setQuestion(t);
            void ask(t);
          }}
        />
        <button className="btn primary" disabled={loading || question.trim().length < 3}>
          {loading ? "Thinking…" : "Ask"}
        </button>
      </form>
      {voice.supported && (
        <label className="aw-read">
          <input type="checkbox" checked={voice.enabled} onChange={voice.toggle} /> Read answers aloud
        </label>
      )}
      <div className="chips">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            className="chip"
            onClick={() => {
              setQuestion(s);
              void ask(s);
            }}
            disabled={loading}
          >
            {s}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {result && (
          <div className="answer">
            <p className="muted small">You asked: {result.question}</p>
            <p>{result.answer}</p>
            <p className="muted small">
              {result.general
                ? "General cricket knowledge (AI)."
                : result.answerable
                  ? "Answered from this match's recorded data."
                  : "Not available in the match data."}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}