// Pure unit test of the feed reader: no network, no database.   npm run test:newsparse
import { clean, parseFeed } from "../services/newsFeed";

let failed = 0;
const check = (n: string, ok: boolean, x?: unknown) => { console.log(`${ok ? "PASS" : "FAIL"}: ${n}`, ok ? "" : JSON.stringify(x)); if (!ok) failed++; };
const now = new Date("2026-12-24T10:00:00Z");

const rss = `<?xml version="1.0"?><rss version="2.0"><channel><title>X</title>
<item><title>India win the second T20I</title><link>https://example.com/a</link>
  <description><![CDATA[<p>Kohli &amp; Bumrah shine&nbsp;in <b>Colombo</b>.</p>]]></description><pubDate>Wed, 23 Dec 2026 18:30:00 GMT</pubDate></item>
<item><title>No link here</title><description>skip me</description></item>
<item><title>Plain http link</title><link>http://example.com/insecure</link></item>
<item><title>Future dated</title><link>https://example.com/future</link><pubDate>Mon, 01 Jan 2029 00:00:00 GMT</pubDate></item>
<item><title>Bad date</title><link>https://example.com/baddate</link><pubDate>not a date</pubDate></item>
</channel></rss>`;
const items = parseFeed(rss, now);
check("keeps only valid https items (3 of 5)", items.length === 3, items.map((i) => i.title));
check("title and link read", items[0].title === "India win the second T20I" && items[0].link === "https://example.com/a");
check("html and entities removed from the snippet", items[0].summary === "Kohli & Bumrah shine in Colombo.", items[0].summary);
check("publish time read", items[0].publishedAt.toISOString() === "2026-12-23T18:30:00.000Z", items[0].publishedAt);
check("future date clamped to now", items[1].publishedAt.getTime() === now.getTime());
check("bad date falls back to now", items[2].publishedAt.getTime() === now.getTime());

const atom = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Atom story</title><link href="https://example.com/atom"/><updated>2026-12-24T08:00:00Z</updated><summary>Short</summary></entry></feed>`;
const a = parseFeed(atom, now);
check("Atom feeds work too", a.length === 1 && a[0].link === "https://example.com/atom" && a[0].summary === "Short", a);

check("garbage in, empty out (no throw)", parseFeed("this is not xml <<<", now).length === 0);
check("snippet is cut to 240 chars", clean("word ".repeat(200), 240).length <= 241);
check("single item feeds work", parseFeed(`<rss><channel><item><title>One</title><link>https://e.com/1</link></item></channel></rss>`, now).length === 1);

if (failed) { console.log(`\n${failed} check(s) failed`); process.exit(1); }
console.log("\nAll news parser checks passed");
