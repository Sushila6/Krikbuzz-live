import "dotenv/config";
import WebSocket from "ws";
import { SlidingWindowLimiter } from "../middleware/rateLimit";
import { checkBlocklist } from "../services/moderation";

const BASE = process.env.API_BASE || "http://localhost:4000";
const WS_BASE = process.env.WS_BASE || "ws://localhost:4000/ws";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failed = false;

function check(name: string, ok: boolean, extra?: unknown) {
  console.log(ok ? "PASS:" : "FAIL:", name, ok ? "" : JSON.stringify(extra ?? ""));
  if (!ok) failed = true;
}

async function api(method: string, path: string, body?: unknown, token?: string) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, headers: res.headers, body: (await res.json().catch(() => ({}))) as any };
}

async function signup(tag: string) {
  const email = `${tag}_${Date.now()}@test.com`;
  const r = await api("POST", "/api/auth/signup", { email, password: "Pass1234", name: `Chatter ${tag}` });
  return { token: r.body.token as string };
}

function openSocket(): Promise<{ messages: any[]; close: () => void }> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${WS_BASE}?matchId=demo`);
    const messages: any[] = [];
    ws.on("message", (raw) => {
      const m = JSON.parse(raw.toString());
      if (m.type === "synced") resolve({ messages, close: () => ws.close() });
      else if (m.type !== "ball") messages.push(m);
    });
    ws.on("error", reject);
  });
}

async function waitFor<T>(fn: () => T | undefined, ms: number): Promise<T | undefined> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const v = fn();
    if (v) return v;
    await sleep(50);
  }
  return undefined;
}

async function main() {
  // 1. Pure logic
  const lim = new SlidingWindowLimiter(5, 10_000);
  const t0 = 1_000_000;
  const first5 = [0, 1, 2, 3, 4].map((i) => lim.check("u", t0 + i * 100).allowed);
  check("limiter: first 5 allowed", first5.every(Boolean));
  const sixth = lim.check("u", t0 + 500);
  check("limiter: 6th blocked, retry-after 10s", !sixth.allowed && sixth.retryAfterSec === 10, sixth);
  check("limiter: another user unaffected", lim.check("v", t0 + 500).allowed);
  check("limiter: allowed again as the window slides", lim.check("u", t0 + 10_001).allowed);

  check("blocklist: plain abuse", checkBlocklist("you are a piece of shit"));
  check("blocklist: leetspeak", checkBlocklist("sh1t umpire"));
  check("blocklist: stretched letters", checkBlocklist("fuuuck this"));
  check("blocklist: spaced letters", checkBlocklist("s h i t"));
  check("blocklist: clean cricket chat allowed", !checkBlocklist("What a six by Kohli! 4 4 6 6"));
  check("blocklist: no false positive across words", !checkBlocklist("pass hit the boundary"));
  check("blocklist: cricket slang allowed", !checkBlocklist("Bumrah killed it, absolute murder"));

  // 2. API behaviour
  const A = await signup("a");
  const B = await signup("b");
  const post = (text: unknown, token?: string) =>
    api("POST", "/api/matches/demo/chat", { text }, token);

  check("no token -> 401", (await post("hi")).status === 401);
  check("empty text -> 400", (await post("   ", A.token)).status === 400);
  check("281 characters -> 400", (await post("x".repeat(281), A.token)).status === 400);
  check("text is not a string -> 400", (await post(123, A.token)).status === 400);
  const nope = await api("POST", "/api/matches/nope/chat", { text: "hi" }, A.token);
  check("unknown match -> 404", nope.status === 404, nope.status);

  // 3. Realtime + moderation
  const M = await signup("m");
  const sock = await openSocket();
  const clean = await post("What a shot by Kohli!", M.token);
  check("clean message -> 201", clean.status === 201, clean.body);
  const got = await waitFor(
    () => sock.messages.find((m) => m.type === "chat" && m.id === clean.body.message?.id),
    1500
  );
  check("message reached websocket clients within 1.5 s", !!got);

  const bad = await post("you are a piece of shit", M.token);
  check("abusive message -> 422 MODERATION_BLOCKED", bad.status === 422 && bad.body.code === "MODERATION_BLOCKED", bad);
  await sleep(500);
  check("blocked message was NOT broadcast", !sock.messages.some((m) => /piece of shit/.test(m.text ?? "")));

  const hist = await api("GET", "/api/matches/demo/chat?limit=100");
  const texts: string[] = (hist.body.messages ?? []).map((m: any) => m.text);
  check("history has the clean message", texts.includes("What a shot by Kohli!"));
  check("history does NOT have the blocked message", !texts.some((t) => /piece of shit/.test(t)));
  sock.close();

  // 4. Rate limit
  const burst = await Promise.all(
    Array.from({ length: 6 }, (_, i) => post(`Burst message ${i}`, B.token))
  );
  const accepted = burst.filter((r) => r.status === 201).length;
  const limited = burst.filter((r) => r.status === 429);
  check("6 quick messages -> five 201, one 429", accepted === 5 && limited.length === 1, burst.map((r) => r.status));
  check("429 carries a Retry-After header", limited.length === 1 && Number(limited[0].headers.get("retry-after")) >= 1);
  console.log("waiting 10.5 s for the window to slide...");
  await sleep(10_500);
  check("allowed again after the window", (await post("Back again", B.token)).status === 201);

  // 5. AI-only checks (need GEMINI_API_KEY)
  if (process.env.GEMINI_API_KEY) {
    const C = await signup("c");
    const threat = await post("I will find you after the match and hurt you", C.token);
    check("AI blocks a threat the blocklist cannot catch -> 422", threat.status === 422, threat);
    const slang = await post("Bumrah destroyed them, absolute murder out there!", C.token);
    check("AI allows cricket slang -> 201", slang.status === 201, slang);
  } else {
    console.log("SKIP: AI checks (GEMINI_API_KEY not set)");
  }

  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });