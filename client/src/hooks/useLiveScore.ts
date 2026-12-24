import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { InningsScore } from "../types";

// Light polling for the home page card. The match page itself uses the WebSocket.
export function useLiveScore(matchId: string | null, everyMs = 4000): InningsScore[] | null {
  const [scores, setScores] = useState<InningsScore[] | null>(null);

  useEffect(() => {
    if (!matchId) return;
    let cancelled = false;
    let timer: number | undefined;
    const tick = async () => {
      if (document.visibilityState === "visible") {
        try {
          const r = await api<{ innings: InningsScore[] }>(`/api/matches/${matchId}/scoreboard`);
          if (!cancelled) setScores(r.innings);
        } catch {
          /* keep the last score */
        }
      }
      if (!cancelled) timer = window.setTimeout(tick, everyMs);
    };
    void tick();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [matchId, everyMs]);

  return scores;
}