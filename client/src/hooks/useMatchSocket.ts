import { useEffect, useReducer, useRef, type Dispatch } from "react";
import { wsUrl } from "../config";
import { applyBall } from "../lib/score";
import type { Ball, Bucket, ChatMessage, InningsScore, LeaderboardEntry, OverScored } from "../types";

export type SocketStatus = "connecting" | "syncing" | "live" | "reconnecting";

export interface LiveState {
  status: SocketStatus;
  lastSeq: number;
  balls: Ball[];
  scoreboard: InningsScore[];
  chat: ChatMessage[];
  leaderboard: LeaderboardEntry[];
  lastOverScored: OverScored | null;
}

export type Action =
  | { type: "status"; status: SocketStatus }
  | { type: "ball"; ball: Ball }
  | { type: "commentary"; seq: number; text: string; source: "ai" | "template" }
  | { type: "chat"; message: ChatMessage }
  | { type: "leaderboard"; leaderboard: LeaderboardEntry[] }
  | { type: "overScored"; over: OverScored };

const MAX_BALLS = 100;
const MAX_CHAT = 200;

function reducer(state: LiveState, a: Action): LiveState {
  switch (a.type) {
    case "status":
      return state.status === a.status ? state : { ...state, status: a.status };
    case "ball": {
      // Duplicates (for example after a reconnect) are ignored by seq
      if (a.ball.seq <= state.lastSeq) return state;
      return {
        ...state,
        lastSeq: a.ball.seq,
        balls: [...state.balls, a.ball].slice(-MAX_BALLS),
        scoreboard: applyBall(state.scoreboard, a.ball),
      };
    }
    case "commentary":
      return {
        ...state,
        balls: state.balls.map((b) =>
          b.seq === a.seq ? { ...b, commentary: a.text, commentarySource: a.source } : b
        ),
      };
    case "chat":
      if (state.chat.some((m) => m.id === a.message.id)) return state;
      return { ...state, chat: [...state.chat, a.message].slice(-MAX_CHAT) };
    case "leaderboard":
      return { ...state, leaderboard: a.leaderboard };
    case "overScored":
      return { ...state, lastOverScored: a.over };
  }
}

const STALE_MS = 15_000; // no message at all for this long: assume a dead connection

export function useMatchSocket(matchId: string, initial: LiveState): { state: LiveState; dispatch: Dispatch<Action> } {
  const [state, dispatch] = useReducer(reducer, initial);
  const lastSeqRef = useRef(initial.lastSeq);

  useEffect(() => {
    lastSeqRef.current = state.lastSeq;
  }, [state.lastSeq]);

  useEffect(() => {
    let socket: WebSocket | null = null;
    let timer: number | undefined;
    let attempts = 0;
    let everConnected = false;
    let closed = false;
    let lastMessageAt = Date.now();

    const handle = (raw: string) => {
      let m: { type?: string; [k: string]: unknown };
      try {
        m = JSON.parse(raw);
      } catch {
        return;
      }
      switch (m.type) {
        case "ball":
          dispatch({ type: "ball", ball: m as unknown as Ball });
          break;
        case "commentary":
          dispatch({
            type: "commentary",
            seq: m.seq as number,
            text: m.text as string,
            source: m.source as "ai" | "template",
          });
          break;
        case "synced":
          dispatch({ type: "status", status: "live" });
          break;
        case "chat":
          dispatch({ type: "chat", message: m as unknown as ChatMessage });
          break;
        case "leaderboard":
          dispatch({ type: "leaderboard", leaderboard: m.leaderboard as LeaderboardEntry[] });
          break;
        case "over_scored":
          dispatch({
            type: "overScored",
            over: {
              innings: m.innings as number,
              over: m.over as number,
              runs: m.runs as number,
              bucket: m.bucket as Bucket,
            },
          });
          break;
      }
    };

    const connect = () => {
      if (closed) return;
      dispatch({ type: "status", status: everConnected ? "reconnecting" : "connecting" });
      // The key to gap-free replay: always ask for everything after the last ball we saw
      const s = new WebSocket(wsUrl(matchId, lastSeqRef.current));
      socket = s;
      s.onopen = () => {
        attempts = 0;
        everConnected = true;
        lastMessageAt = Date.now();
        dispatch({ type: "status", status: "syncing" });
      };
      s.onmessage = (e) => {
        lastMessageAt = Date.now();
        handle(String(e.data));
      };
      s.onclose = () => {
        if (socket !== s) return;
        socket = null;
        if (closed) return;
        dispatch({ type: "status", status: "reconnecting" });
        const delay = Math.min(15_000, 1000 * 2 ** attempts) * (0.5 + Math.random() / 2);
        attempts += 1;
        timer = window.setTimeout(connect, delay);
      };
    };

    // Network came back or the phone woke up: do not wait for the backoff timer
    const reconnectNow = () => {
      if (closed || (socket && socket.readyState === WebSocket.OPEN)) return;
      window.clearTimeout(timer);
      if (socket) {
        socket.onclose = null;
        socket.close();
        socket = null;
      }
      attempts = 0;
      connect();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") reconnectNow();
    };

    const watchdog = window.setInterval(() => {
      if (socket && socket.readyState === WebSocket.OPEN && Date.now() - lastMessageAt > STALE_MS) {
        socket.close(); // triggers onclose, which schedules the reconnect
      }
    }, 5000);

    window.addEventListener("online", reconnectNow);
    document.addEventListener("visibilitychange", onVisible);
    connect();

    return () => {
      closed = true;
      window.clearTimeout(timer);
      window.clearInterval(watchdog);
      window.removeEventListener("online", reconnectNow);
      document.removeEventListener("visibilitychange", onVisible);
      if (socket) {
        socket.onclose = null;
        socket.close();
      }
    };
  }, [matchId]);

  return { state, dispatch };
}