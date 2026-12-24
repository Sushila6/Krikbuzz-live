import "dotenv/config";
import { toEmbedUrl } from "../services/embed";

const BASE = process.env.API_BASE || "http://localhost:4000";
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
  const r = await api("POST", "/api/auth/signup", { email, password: "Pass1234", name: `Tester ${tag}` });
  return { token: r.body.token as string, id: r.body.user.id as number, email };
}

async function main() {
  // 1. Pure logic
  const E = "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ";
  check("embed: watch link", toEmbedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ") === E);
  check("embed: youtu.be link", toEmbedUrl("https://youtu.be/dQw4w9WgXcQ") === E);
  check("embed: other site rejected", toEmbedUrl("https://evil.com/watch?v=dQw4w9WgXcQ") === null);
  check("embed: lookalike host rejected", toEmbedUrl("https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ") === null);
  check("embed: javascript: rejected", toEmbedUrl("javascript:alert(1)") === null);

  const fan = await signup("fan");
  const adminLogin = await api("POST", "/api/auth/login", {
    email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD,
  });
  const admin = adminLogin.body.token as string;
  check("admin can log in", adminLogin.status === 200 && adminLogin.body.user?.role === "admin", adminLogin.body);

  // 2. News
  const list = await api("GET", "/api/news?limit=5");
  check("GET /api/news -> 200 with seeded articles", list.status === 200 && list.body.news?.length >= 1, list.body);
  check("news list has no body field (summary only)", list.body.news?.every((n: any) => n.body === undefined));
  check("news limit=0 -> 400", (await api("GET", "/api/news?limit=0")).status === 400);

  const art = { title: "Test headline here", summary: "A short summary for the test article.", body: "Body text.", category: "Test" };
  check("create news without token -> 401", (await api("POST", "/api/news", art)).status === 401);
  check("create news as fan -> 403", (await api("POST", "/api/news", art, fan.token)).status === 403);
  check("create news with http image -> 400",
    (await api("POST", "/api/news", { ...art, imageUrl: "http://x.com/a.png" }, admin)).status === 400);
  const created = await api("POST", "/api/news", art, admin);
  check("create news as admin -> 201", created.status === 201 && created.body.article?.id > 0, created.body);
  const id = created.body.article?.id;
  const one = await api("GET", `/api/news/${id}`);
  check("GET /api/news/:id has the body", one.status === 200 && one.body.article?.body === "Body text.", one.body);
  check("unknown article -> 404", (await api("GET", "/api/news/99999999")).status === 404);
  check("delete news as fan -> 403", (await api("DELETE", `/api/news/${id}`, undefined, fan.token)).status === 403);
  check("delete news as admin -> 204", (await api("DELETE", `/api/news/${id}`, undefined, admin)).status === 204);
  check("deleted article is gone -> 404", (await api("GET", `/api/news/${id}`)).status === 404);

  // 3. Admin area is admin only
  for (const path of ["/api/admin/stats", "/api/admin/users"]) {
    check(`${path} no token -> 401`, (await api("GET", path)).status === 401);
    check(`${path} as fan -> 403`, (await api("GET", path, undefined, fan.token)).status === 403);
  }
  const stats = await api("GET", "/api/admin/stats", undefined, admin);
  check("admin stats -> 200 with counts", stats.status === 200 && stats.body.users >= 2, stats.body);
  const users = await api("GET", "/api/admin/users?limit=5", undefined, admin);
  check("admin users -> 200", users.status === 200 && users.body.users?.length >= 1, users.body);
  check("users list never exposes password hashes", !JSON.stringify(users.body).includes("password"));

  const promote = await api("POST", `/api/admin/users/${fan.id}/role`, { role: "admin" }, admin);
  check("admin promotes a fan -> 200", promote.status === 200 && promote.body.user?.role === "admin", promote.body);
  const demote = await api("POST", `/api/admin/users/${fan.id}/role`, { role: "fan" }, admin);
  check("admin demotes again -> 200", demote.status === 200 && demote.body.user?.role === "fan", demote.body);
  check("fan cannot change roles -> 403", (await api("POST", `/api/admin/users/${fan.id}/role`, { role: "admin" }, fan.token)).status === 403);
  check("bad role value -> 400", (await api("POST", `/api/admin/users/${fan.id}/role`, { role: "root" }, admin)).status === 400);
  const me = adminLogin.body.user.id;
  check("admin cannot change own role -> 400", (await api("POST", `/api/admin/users/${me}/role`, { role: "fan" }, admin)).status === 400);

  // 4. Fixtures
  const soon = new Date(Date.now() + 86_400_000).toISOString();
  const fx = { teamA: "Testland", teamB: "Mockistan", series: "Test Series", venue: "Test Ground", format: "T20", scheduledAt: soon };
  check("create fixture as fan -> 403", (await api("POST", "/api/admin/matches", fx, fan.token)).status === 403);
  check("same team twice -> 400", (await api("POST", "/api/admin/matches", { ...fx, teamB: "testland" }, admin)).status === 400);
  check("bad date -> 400", (await api("POST", "/api/admin/matches", { ...fx, scheduledAt: "tomorrow" }, admin)).status === 400);
  const mk = await api("POST", "/api/admin/matches", fx, admin);
  check("create fixture as admin -> 201 upcoming", mk.status === 201 && mk.body.match?.status === "upcoming", mk.body);
  const mid = mk.body.match?.id as string;

  const up = await api("GET", "/api/matches?status=upcoming");
  check("GET /api/matches?status=upcoming includes it", up.status === 200 && up.body.matches.some((m: any) => m.id === mid), up.body);
  check("upcoming list contains no live match", up.body.matches.every((m: any) => m.status === "upcoming"));
  check("status=bogus -> 400", (await api("GET", "/api/matches?status=bogus")).status === 400);
  const all = await api("GET", "/api/matches");
  check("GET /api/matches still returns { matches } with demo first", all.body.matches?.[0]?.id === "demo", all.body.matches?.[0]);

  const withStream = await api("PATCH", `/api/admin/matches/${mid}`, { streamUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" }, admin);
  check("PATCH streamUrl is normalised to a nocookie embed", withStream.body.match?.stream_url === E, withStream.body);
  check("PATCH non-YouTube streamUrl -> 400", (await api("PATCH", `/api/admin/matches/${mid}`, { streamUrl: "https://evil.com/x" }, admin)).status === 400);
  const cleared = await api("PATCH", `/api/admin/matches/${mid}`, { streamUrl: null }, admin);
  check("PATCH streamUrl null clears it", cleared.status === 200 && cleared.body.match?.stream_url === null, cleared.body);
  check("PATCH empty body -> 400", (await api("PATCH", `/api/admin/matches/${mid}`, {}, admin)).status === 400);
  check("PATCH as fan -> 403", (await api("PATCH", `/api/admin/matches/${mid}`, { venue: "x" }, fan.token)).status === 403);
  check("PATCH unknown match -> 404", (await api("PATCH", "/api/admin/matches/nope", { venue: "x" }, admin)).status === 404);
  check("delete demo -> 400", (await api("DELETE", "/api/admin/matches/demo", undefined, admin)).status === 400);
  check("delete fixture as admin -> 204", (await api("DELETE", `/api/admin/matches/${mid}`, undefined, admin)).status === 204);

  // 5. Email OTP
  if (process.env.SMTP_HOST) {
    console.log("SKIP: OTP checks (SMTP_HOST is set, the code goes to a real mailbox; test it by hand)");
  } else {
    const email = `otp_${Date.now()}@test.com`;
    const reqCode = await api("POST", "/api/auth/otp/request", { email });
    const code = reqCode.body.devCode as string | undefined;
    if (!code) {
      console.log("SKIP: OTP checks (server runs with NODE_ENV=production and no SMTP, so no devCode is returned)");
    } else {
      check("otp request -> 200 with a 6-digit dev code", reqCode.status === 200 && /^\d{6}$/.test(code), reqCode.body);
      const again = await api("POST", "/api/auth/otp/request", { email });
      check("second request within 60 s -> 429 with Retry-After", again.status === 429 && Number(again.headers.get("retry-after")) >= 1, again.body);
      check("otp request with bad email -> 400", (await api("POST", "/api/auth/otp/request", { email: "nope" })).status === 400);
      check("otp verify with malformed code -> 400", (await api("POST", "/api/auth/otp/verify", { email, code: "12ab56" })).status === 400);

      const wrong = code === "000000" ? "111111" : "000000";
      check("wrong code -> 401", (await api("POST", "/api/auth/otp/verify", { email, code: wrong })).status === 401);
      const ok = await api("POST", "/api/auth/otp/verify", { email, code, name: "Otp Tester" });
      check("correct code -> 200 with token, new fan account",
        ok.status === 200 && !!ok.body.token && ok.body.created === true && ok.body.user?.role === "fan" && ok.body.user?.name === "Otp Tester", ok.body);
      check("the OTP token works on /api/auth/me", (await api("GET", "/api/auth/me", undefined, ok.body.token)).status === 200);
      check("the same code cannot be used twice -> 401", (await api("POST", "/api/auth/otp/verify", { email, code })).status === 401);
      check("verifying an email that never asked for a code -> 401",
        (await api("POST", "/api/auth/otp/verify", { email: `never_${Date.now()}@test.com`, code: "123456" })).status === 401);

      // Guess lock: 5 wrong attempts, then even the right code is refused
      const email2 = `otp2_${Date.now()}@test.com`;
      const r2 = await api("POST", "/api/auth/otp/request", { email: email2 });
      const code2 = r2.body.devCode as string;
      const bad2 = code2 === "000000" ? "111111" : "000000";
      for (let i = 0; i < 5; i++) await api("POST", "/api/auth/otp/verify", { email: email2, code: bad2 });
      const locked = await api("POST", "/api/auth/otp/verify", { email: email2, code: code2 });
      check("after 5 wrong guesses the right code is refused -> 429", locked.status === 429, locked.body);
    }
  }

  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });