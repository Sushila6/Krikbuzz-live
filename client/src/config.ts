// Empty in development (the Vite proxy forwards /api and /ws to the backend).
// In production set VITE_API_URL to your backend, e.g. https://krikbuzz-api.onrender.com
export const API_URL: string = ((import.meta.env.VITE_API_URL as string | undefined) ?? "").replace(/\/$/, "");

export function wsUrl(matchId: string, since: number): string {
  const base = API_URL
    ? API_URL.replace(/^http/, "ws")
    : `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}`;
  return `${base}/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`;
}