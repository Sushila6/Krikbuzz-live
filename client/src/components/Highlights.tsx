import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import VideoPlayer from "./VideoPlayer";
import { EmptyState, ErrorState, Loading } from "./StateViews";

type MomentType = "wicket" | "six" | "four";
interface Moment {
  seq: number;
  innings: number;
  over: string;
  type: MomentType;
  text: string;
}
interface Reply {
  videoUrl: string | null;
  counts: { wickets: number; sixes: number; fours: number };
  moments: Moment[];
}

const FILTERS: { id: "" | MomentType; label: string }[] = [
  { id: "", label: "All" },
  { id: "wicket", label: "Wickets" },
  { id: "six", label: "Sixes" },
  { id: "four", label: "Fours" },
];
const ICON: Record<MomentType, string> = { wicket: "☝", six: "6", four: "4" };

export default function Highlights({ matchId, title, refreshMs }: { matchId: string; title: string; refreshMs?: number }) {
  const [type, setType] = useState<"" | MomentType>("");
  const [data, setData] = useState<Reply | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api<Reply>(`/api/matches/${encodeURIComponent(matchId)}/highlights${type ? `?type=${type}` : ""}`).then(
      (r) => {
        setData(r);
        setError(null);
      },
      () => setError("Could not load the highlights.")
    );
  }, [matchId, type]);

  useEffect(() => {
    load();
    if (!refreshMs) return;
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, refreshMs);
    return () => window.clearInterval(t);
  }, [load, refreshMs]);

  if (error && !data) return <ErrorState message={error} onRetry={load} />;
  if (!data) return <Loading n={2} label="Loading highlights" />;

  const count = (id: "" | MomentType) =>
    id === "" ? data.counts.wickets + data.counts.sixes + data.counts.fours : id === "wicket" ? data.counts.wickets : id === "six" ? data.counts.sixes : data.counts.fours;

  return (
    <div className="highlights">
      {data.videoUrl && (
        <>
          <h3>Official highlights</h3>
          <VideoPlayer url={data.videoUrl} title={`Highlights: ${title}`} />
        </>
      )}
      <h3>Key moments</h3>
      <p className="muted small">Picked automatically from the ball-by-ball data: every wicket, six and four.</p>
      <div className="chips" role="group" aria-label="Filter moments">
        {FILTERS.map((f) => (
          <button key={f.id} className={type === f.id ? "chip active" : "chip"} aria-pressed={type === f.id} onClick={() => setType(f.id)}>
            {f.label} ({count(f.id)})
          </button>
        ))}
      </div>
      {data.moments.length === 0 ? (
        <EmptyState
          icon="🎬"
          title="No key moments yet"
          hint={data.videoUrl ? "Only the highlights video is available for this match." : "Moments appear as wickets and boundaries happen."}
        />
      ) : (
        <ul className="moments">
          {data.moments.map((m) => (
            <li key={m.seq} className={`moment ${m.type}`}>
              <span className="m-badge" aria-hidden="true">{ICON[m.type]}</span>
              <span className="m-text">{m.text}</span>
              <span className="m-over muted small">Over {m.over}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
