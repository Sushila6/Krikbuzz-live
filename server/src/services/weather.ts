// Live weather from Open-Meteo (free, no API key). If the place is unknown or the service is down,
// the result is null and the page simply shows no weather. Nothing is ever invented.
export interface Weather {
  place: string;
  tempC: number;
  humidity: number;
  windKmh: number;
  rainChancePct: number | null;
  summary: string;
  source: "Open-Meteo";
}

const TTL_MS = 30 * 60_000;
const cache = new Map<string, { at: number; value: Weather | null }>();

// https://open-meteo.com/en/docs  (WMO weather codes)
export function describeCode(code: number): string {
  if (code === 0) return "Clear sky";
  if (code <= 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code === 45 || code === 48) return "Fog";
  if (code >= 51 && code <= 57) return "Drizzle";
  if (code >= 61 && code <= 67) return "Rain";
  if (code >= 71 && code <= 77) return "Snow";
  if (code >= 80 && code <= 82) return "Rain showers";
  if (code >= 95) return "Thunderstorm";
  return "Cloudy";
}

async function getJson(url: string): Promise<any> {
  const r = await fetch(url, { signal: AbortSignal.timeout(4000) });
  if (!r.ok) throw new Error(`weather HTTP ${r.status}`);
  return r.json();
}

async function geocode(name: string): Promise<{ lat: number; lon: number; label: string } | null> {
  const j = await getJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&language=en&format=json`);
  const hit = j?.results?.[0];
  return hit ? { lat: hit.latitude, lon: hit.longitude, label: [hit.name, hit.country].filter(Boolean).join(", ") } : null;
}

/** "Wankhede Stadium, Mumbai" is tried whole, then as "Mumbai". */
export function placeCandidates(raw: string): string[] {
  const full = raw.trim();
  const parts = full.split(",").map((p) => p.trim()).filter(Boolean);
  const out = [full];
  if (parts.length > 1) out.push(parts[parts.length - 1], parts[0]);
  return [...new Set(out)].filter((s) => s.length >= 2);
}

export async function weatherFor(place: string | null | undefined): Promise<Weather | null> {
  const key = (place ?? "").trim().toLowerCase();
  if (!key) return null;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  let value: Weather | null = null;
  try {
    let g = null;
    for (const c of placeCandidates(place!)) {
      g = await geocode(c);
      if (g) break;
    }
    if (g) {
      const j = await getJson(
        `https://api.open-meteo.com/v1/forecast?latitude=${g.lat}&longitude=${g.lon}` +
          `&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&daily=precipitation_probability_max&forecast_days=1&timezone=auto`
      );
      const c = j?.current;
      if (c && typeof c.temperature_2m === "number") {
        const rain = j?.daily?.precipitation_probability_max?.[0];
        value = {
          place: g.label,
          tempC: Math.round(c.temperature_2m),
          humidity: Math.round(c.relative_humidity_2m),
          windKmh: Math.round(c.wind_speed_10m),
          rainChancePct: typeof rain === "number" ? rain : null,
          summary: describeCode(Number(c.weather_code)),
          source: "Open-Meteo",
        };
      }
    }
  } catch (err) {
    console.warn("weather lookup failed:", (err as Error).message);
    cache.set(key, { at: Date.now() - TTL_MS + 60_000, value: null }); // retry in a minute
    return null;
  }
  cache.set(key, { at: Date.now(), value });
  return value;
}
