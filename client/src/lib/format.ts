export function formatKickoff(iso: string | null): string {
  if (!iso) return "Time to be announced";
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
}

export function timeAgo(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 3)
    .toUpperCase();

// Same name always gives the same colour. No logos or flags are used.
export function teamColor(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `hsl(${h} 55% 36%)`;
}

export function categoryColor(category: string): string {
  let h = 0;
  for (const ch of category) h = (h * 17 + ch.charCodeAt(0)) % 360;
  return `linear-gradient(135deg, hsl(${h} 55% 32%), hsl(${(h + 40) % 360} 60% 42%))`;
}

export function formatRange(start: string | null, end: string | null): string {
  const f = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" });
  // a bad or missing date must never crash the page
  const show = (v: string | null) => {
    if (!v) return null;
    const d = new Date(v.slice(0, 10) + "T00:00:00");
    return Number.isNaN(d.getTime()) ? null : f.format(d);
  };
  const a = show(start);
  if (!a) return "Dates to be announced";
  const b = show(end);
  return !b || b === a ? a : `${a} – ${b}`;
}