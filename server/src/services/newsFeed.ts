// Fetches cricket headlines from public RSS feeds and stores them in the news table.
// We keep only: headline, a short snippet, the publisher's name, the publish time and a link to the original.
// No full article text and no images are copied.
import { XMLParser } from "fast-xml-parser";
import { pool } from "../config/db";

export interface FeedItem {
  title: string;
  summary: string;
  link: string;
  publishedAt: Date;
}

export interface FeedSource {
  name: string;
  url: string;
}

const DEFAULT_FEEDS = "BBC Sport|https://feeds.bbci.co.uk/sport/cricket/rss.xml,Hindustan Times|https://www.hindustantimes.com/feeds/rss/cricket/rssfeed.xml";

export function feedSources(): FeedSource[] {
  return (process.env.NEWS_FEEDS ?? DEFAULT_FEEDS)
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const [name, url] = p.split("|").map((x) => x.trim());
      return { name, url };
    })
    .filter((f) => f.name && f.url && f.url.startsWith("https://"));
}

const parser = new XMLParser({ ignoreAttributes: false, processEntities: true, trimValues: true });

const text = (v: unknown): string => {
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  if (v && typeof v === "object" && "#text" in (v as Record<string, unknown>)) return text((v as Record<string, unknown>)["#text"]);
  return "";
};

export function clean(html: string, max: number): string {
  const plain = html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/\s+/g, " ")
    .replace(/\s+([.,;:!?])/g, "$1") // a tag removed before punctuation must not leave a gap
    .trim();
  if (plain.length <= max) return plain;
  const cut = plain.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 30)).trimEnd() + "…";
}

// Reads RSS 2.0 ("item") and Atom ("entry"). Anything malformed is skipped, never thrown.
export function parseFeed(xml: string, now = new Date()): FeedItem[] {
  let doc: any;
  try {
    doc = parser.parse(xml);
  } catch {
    return [];
  }
  const rssItems = doc?.rss?.channel?.item;
  const atomItems = doc?.feed?.entry;
  const raw: any[] = [rssItems, atomItems].flatMap((x) => (Array.isArray(x) ? x : x ? [x] : []));
  const out: FeedItem[] = [];
  for (const it of raw) {
    const title = clean(text(it.title), 200);
    let link = text(it.link);
    if (!link && it.link && typeof it.link === "object") link = String(it.link["@_href"] ?? "");
    link = link.trim();
    if (!title || !link.startsWith("https://")) continue; // only https links are stored
    const when = new Date(text(it.pubDate) || text(it.published) || text(it.updated) || now.toISOString());
    const publishedAt = Number.isNaN(when.getTime()) ? now : when > now ? now : when;
    const summary = clean(text(it.description) || text(it.summary), 240);
    out.push({ title, summary, link, publishedAt });
  }
  return out;
}

async function fetchXml(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": "KrikbuzzLive/1.0 (headline reader)", Accept: "application/rss+xml, application/xml, text/xml" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = await res.text();
  if (body.length > 2_000_000) throw new Error("feed too large");
  return body;
}

export async function saveItems(source: FeedSource, items: FeedItem[]): Promise<number> {
  let added = 0;
  for (const it of items.slice(0, 30)) {
    const r = await pool.query(
      `INSERT INTO news (title, summary, body, category, image_url, author_id, published_at, source_name, source_url)
       VALUES ($1, $2, '', $3, NULL, NULL, $4, $5, $6)
       ON CONFLICT (source_url) WHERE source_url IS NOT NULL DO NOTHING`,
      [it.title, it.summary || `Read the full story on ${source.name}.`, source.name, it.publishedAt.toISOString(), source.name, it.link]
    );
    added += r.rowCount ?? 0;
  }
  return added;
}

let running = false;

export async function refreshNews(): Promise<{ source: string; found: number; added: number; error?: string }[]> {
  if (running) return [];
  running = true;
  const report: { source: string; found: number; added: number; error?: string }[] = [];
  try {
    for (const src of feedSources()) {
      try {
        const items = parseFeed(await fetchXml(src.url));
        report.push({ source: src.name, found: items.length, added: await saveItems(src, items) });
      } catch (e) {
        // one broken feed must never stop the others, or the server
        report.push({ source: src.name, found: 0, added: 0, error: e instanceof Error ? e.message : String(e) });
      }
    }
    await pool.query("DELETE FROM news WHERE source_url IS NOT NULL AND published_at < now() - interval '45 days'");
  } finally {
    running = false;
  }
  return report;
}

export function startNewsFetcher(): void {
  if (process.env.NEWS_FETCH === "off") {
    console.log("[news] fetching is switched off (NEWS_FETCH=off)");
    return;
  }
  const minutes = Math.max(5, Number(process.env.NEWS_FETCH_MINUTES) || 20);
  const run = () =>
    refreshNews().then(
      (rep) => rep.forEach((r) => console.log(`[news] ${r.source}: ${r.error ? "failed (" + r.error + ")" : `${r.found} found, ${r.added} new`}`)),
      (e) => console.error("[news] refresh failed", e)
    );
  setTimeout(run, 5000).unref();
  setInterval(run, minutes * 60_000).unref();
}
