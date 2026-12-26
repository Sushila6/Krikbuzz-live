import { useState } from "react";
import AskMatch from "../components/AskMatch";
import BallFeed from "../components/BallFeed";
import Chat from "../components/Chat";
import Highlights from "../components/Highlights";
import EventBurst from "../components/EventBurst";
import Leaderboard from "../components/Leaderboard";
import InningsRecap from "../components/InningsRecap";
import MatchInfo from "../components/MatchInfo";
import MatchSummary from "../components/MatchSummary";
import PitchView from "../components/PitchView";
import VideoPlayer from "../components/VideoPlayer";
import Predictions from "../components/Predictions";
import Scoreboard from "../components/Scoreboard";
import { useMatchSocket, type LiveState, type SocketStatus } from "../hooks/useMatchSocket";
import type { Match } from "../types";

export type Tab = "watch" | "feed" | "predict" | "chat" | "ask" | "stats" | "highlights" | "info";
const TABS: { id: Tab; label: string }[] = [
  { id: "watch", label: "Watch" },
  { id: "feed", label: "Live" },
  { id: "predict", label: "Predict" },
  { id: "chat", label: "Chat" },
  { id: "ask", label: "Ask" },
  { id: "stats", label: "Stats" },
  { id: "highlights", label: "Highlights" },
  { id: "info", label: "Match info" },
];

const STATUS_TEXT: Record<SocketStatus, { cls: string; text: string }> = {
  live: { cls: "ok", text: "Live" },
  connecting: { cls: "wait", text: "Connecting…" },
  syncing: { cls: "wait", text: "Catching up…" },
  reconnecting: { cls: "bad", text: "Connection lost. Reconnecting, you won't miss any balls." },
};

export default function LiveMatch({
  match,
  initial,
  onLogin,
  initialTab = "feed",
}: {
  match: Match;
  initial: LiveState;
  onLogin: () => void;
  initialTab?: Tab;
}) {
  const { state, dispatch } = useMatchSocket(match.id, initial);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [effects, setEffects] = useState(() => {
    try {
      return localStorage.getItem("krikbuzz.effects") !== "off";
    } catch {
      return true;
    }
  });
  const toggleEffects = () =>
    setEffects((on) => {
      try {
        localStorage.setItem("krikbuzz.effects", on ? "off" : "on");
      } catch {
        /* ignore */
      }
      return !on;
    });
  const lastBall = state.balls[state.balls.length - 1] ?? null;
  const st = STATUS_TEXT[state.status];
  const panel = (id: Tab) => `panel ${tab === id ? "active" : ""} area-${id}`;

  return (
    <>
      <p className={`conn ${st.cls}`} role="status">
        <span className="dot" aria-hidden="true" /> {st.text}
        <button className="link fx-toggle" aria-pressed={effects} onClick={toggleEffects}>
          Effects: {effects ? "on" : "off"}
        </button>
      </p>
      <EventBurst ball={lastBall} enabled={effects} />
      <Scoreboard scores={state.scoreboard} match={match} lastBall={lastBall} />

      <div className="tabs" role="tablist" aria-label="Match sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            className={tab === t.id ? "tab active" : "tab"}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="layout">
        <section id="panel-watch" role="tabpanel" aria-labelledby="h-watch" className={panel("watch")}>
          <h2 id="h-watch">Watch</h2>
          <VideoPlayer url={match.stream_url} title={`${match.team_a} vs ${match.team_b}`} />
          <h3>Ball view</h3>
          <PitchView ball={lastBall} />
        </section>

        <section id="panel-feed" role="tabpanel" aria-labelledby="h-feed" className={panel("feed")}>
          <h2 id="h-feed">Ball by ball</h2>
          <BallFeed balls={state.balls} format={match.format} />
        </section>

        <section id="panel-predict" role="tabpanel" aria-labelledby="h-predict" className={panel("predict")}>
          <h2 id="h-predict">Predict the over</h2>
          <Predictions matchId={match.id} balls={state.balls} lastOverScored={state.lastOverScored} onLogin={onLogin} />
          <h2 id="h-board">Leaderboard</h2>
          <Leaderboard entries={state.leaderboard} />
        </section>

        <section id="panel-chat" role="tabpanel" aria-labelledby="h-chat" className={panel("chat")}>
          <h2 id="h-chat">Fan chat</h2>
          <Chat
            matchId={match.id}
            messages={state.chat}
            onSent={(message) => dispatch({ type: "chat", message })}
            onLogin={onLogin}
          />
        </section>

        <section id="panel-stats" role="tabpanel" aria-labelledby="h-stats" className={panel("stats")}>
          <h2 id="h-stats">Top performers</h2>
          <MatchSummary matchId={match.id} refreshMs={10000} />
          <h2>Innings recap</h2>
          <InningsRecap matchId={match.id} currentInnings={state.balls.length ? state.balls[state.balls.length - 1].innings : 0} />
        </section>

        <section id="panel-highlights" role="tabpanel" aria-labelledby="h-highlights" className={panel("highlights")}>
          <h2 id="h-highlights">Highlights</h2>
          <Highlights matchId={match.id} title={`${match.team_a} vs ${match.team_b}`} refreshMs={10000} />
        </section>

        <section id="panel-info" role="tabpanel" aria-labelledby="h-info" className={panel("info")}>
          <h2 id="h-info">Match info</h2>
          <MatchInfo matchId={match.id} />
        </section>

        <section id="panel-ask" role="tabpanel" aria-labelledby="h-ask" className={panel("ask")}>
          <h2 id="h-ask">Ask the match</h2>
          <AskMatch matchId={match.id} />
        </section>
      </div>
    </>
  );
}
