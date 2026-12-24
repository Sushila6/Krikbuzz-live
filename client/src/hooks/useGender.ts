import { useCallback, useState } from "react";

export type GenderFilter = "all" | "men" | "women";
const KEY = "krikbuzz.gender";

function read(): GenderFilter {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "men" || v === "women" || v === "all") return v;
  } catch {
    /* storage unavailable */
  }
  return "all";
}

// The Men / Women choice is remembered between pages and visits.
export function useGender(): [GenderFilter, (g: GenderFilter) => void] {
  const [g, setG] = useState<GenderFilter>(read);
  const set = useCallback((next: GenderFilter) => {
    setG(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* ignore */
    }
  }, []);
  return [g, set];
}
