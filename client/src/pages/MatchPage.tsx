import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams, useLocation } from "react-router-dom";
import { api, ApiError } from "../api/client";
import { ErrorState, Loading } from "../components/StateViews";
import TeamBadge from "../components/TeamBadge";
import Highlights from "../components/Highlights";
import MatchSummary from "../components/MatchSummary";
import { useCountdown } from "../hooks/useCountdown";
import { useTitle } from "../hooks/useTitle";
import { formatKickoff } from "../lib/format";
import type { LiveState } from "../hooks/useMatchSocket";
import type { Ball, ChatMessage, InningsScore, LeaderboardEntry, Match } from "../types";
import MatchInfo from "../components/MatchInfo";
import LiveMatch, { type Tab } from "./LiveMatch";

interface Loaded {
  match: Match;
  initial: LiveState | null; // only live matches have a live state
}

const TABS: Tab[] = ["watch", "feed", "predict", "chat", "ask", "stats", "highlights", "info"];

function Fixture({ match }: { match: Match }) {
  const cd = useCountdown(match.status === "upcoming" ? match.scheduled_at : null);
  return (
    <div className="card">
      {match.status === "upcoming" ? (
        <>
          <h2>Starts {formatKickoff(match.scheduled_at)}</h2>
          {cd && !cd.done && (
            <div className="countdown" role="timer" aria-label="Time to start">
              <div><strong>{cd.d}</strong>days</div>
              <div><strong>{cd.h}</strong>hrs</div>
              <div><strong>{cd.m}</strong>min</div>
              <div><strong>{cd.s}</strong>sec</div>
            </div>
          )}
          <p className="muted">Live scores, chat and predictions open when the match starts.</p>
        </>
      ) : (
        <>
          <h2>{match.result ?? "Match completed"}</h2>
          <p className="muted">This match has finished.</p>
        </>
      )}
      {match.status === "completed" && (
        <>
          <h3>Top performers</h3>
          <MatchSummary matchId={match.id} />
          <h3>Highlights</h3>
          <Highlights matchId={match.id} title={`${match.team_a} vs ${match.team_b}`} />
        </>
      )}
      <h3>Match info</h3>
      <MatchInfo matchId={match.id} />
      <Link to="/matches" className="btn">
        All matches
      </Link>
    </div>
  );
}

export default function MatchPage() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const loc = useLocation();
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useTitle(data ? `${data.match.team_a} vs ${data.match.team_b}` : "Match");

  const tabParam = params.get("tab");
  const initialTab: Tab = TABS.includes(tabParam as Tab) ? (tabParam as Tab) : "feed";

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);
    (async () => {
      try {
        const { matches } = await api<{ matches: Match[] }>("/api/matches");
        const match = matches.find((m) => m.id === id);
        if (!match) throw new ApiError(404, "Match not found");
        if (match.status !== "live") {
          if (!cancelled) setData({ match, initial: null });
          return;
        }
        const [sb, chat, lb] = await Promise.all([
          api<{ innings: InningsScore[]; lastSeq: number }>(`/api/matches/${id}/scoreboard`),
          api<{ messages: ChatMessage[] }>(`/api/matches/${id}/chat?limit=50`),
          api<{ leaderboard: LeaderboardEntry[] }>(`/api/matches/${id}/leaderboard`),
        ]);
        // Fetched AFTER the scoreboard, so it is never older than the snapshot
        const recent = await api<{ balls: Ball[] }>(`/api/matches/${id}/balls?last=30`);
        if (cancelled) return;
        setData({
          match,
          initial: {
            status: "connecting",
            lastSeq: sb.lastSeq,
            balls: recent.balls.filter((b) => b.seq <= sb.lastSeq),
            scoreboard: sb.innings,
            chat: chat.messages,
            leaderboard: lb.leaderboard,
            lastOverScored: null,
          },
        });
      } catch (e) {
        if (!cancelled) setError(e instanceof ApiError ? e.message : "Could not load the match.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, attempt]);

  const goLogin = () => nav(`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`);

  return (
    <div className="container page">
      <p className="crumbs">
        <Link to="/matches">Matches</Link> / {data ? `${data.match.team_a} vs ${data.match.team_b}` : id}
      </p>

      {error && <ErrorState message={error} onRetry={() => setAttempt((a) => a + 1)} />}
      {!data && !error && <Loading n={1} label="Loading match" />}

      {data && (
        <>
          <div className="match-head">
            <TeamBadge name={data.match.team_a} size={32} />
            <h1>
              {data.match.team_a} vs {data.match.team_b}
            </h1>
            <TeamBadge name={data.match.team_b} size={32} />
            {data.match.status === "live" && <span className="live-pill">LIVE</span>}
          </div>
          <p className="muted small">
            {[data.match.series, data.match.format, data.match.venue].filter(Boolean).join(" · ")}
          </p>
          {data.initial ? (
            <LiveMatch match={data.match} initial={data.initial} onLogin={goLogin} initialTab={initialTab} />
          ) : (
            <Fixture match={data.match} />
          )}
        </>
      )}
    </div>
  );
}
