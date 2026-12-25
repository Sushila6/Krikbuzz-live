// Security-question password reset checks against your RUNNING backend:  npm run test:recovery
// Run it at most about twice in 15 minutes (attempt limits live in memory; restarting the backend resets them).
import "dotenv/config";

const BASE = process.env.API_BASE || `http://localhost:${process.env.PORT || 4000}`;
let failed = 0;
const check = (name: string, ok: boolean, extra?: unknown) => {
  console.log(`${ok ? "PASS" : "FAIL"}: ${name}`, ok ? "" : JSON.stringify(extra));
  if (!ok) failed++;
};
async function call(path: string, body?: unknown, token?: string) {
  const r = await fetch(BASE + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, body: (await r.json().catch(() => ({}))) as any };
}

(async () => {
  const stamp = Date.now();
  const email = `recover-test-${stamp}@example.com`;
  const p1 = "firstpass-" + stamp, p2 = "secondpass-" + stamp;
  const Q = "What was the name of your first school?";

  let r = await call("/api/auth/signup", { email, password: p1, name: "Recover Test" });
  check("test account created", r.status === 201, r);
  const token = r.body.token as string;

  r = await call("/api/auth/security", { question: Q, answer: "Green Park" });
  check("saving a question needs sign-in -> 401", r.status === 401, r);
  r = await call("/api/auth/security", { question: Q, answer: "Green Park" }, token);
  check("save question -> 200", r.status === 200, r);

  r = await call("/api/auth/security-question", { email });
  check("question is shown for the email", r.body.question === Q, r);
  const wrong = await call("/api/auth/recover", { email, answer: "wrong", password: p2 });
  check("wrong answer -> 400", wrong.status === 400, wrong);
  r = await call("/api/auth/recover", { email: `nobody-${stamp}@example.com`, answer: "Green Park", password: p2 });
  check("unknown email gives the same 400 message", r.status === 400 && r.body.error === wrong.body.error, r);
  r = await call("/api/auth/recover", { email, answer: "  green   PARK ", password: p2 });
  check("right answer (any case/spaces) -> 200", r.status === 200, r);
  r = await call("/api/auth/login", { email, password: p1 });
  check("old password stops working", r.status === 401, r);
  r = await call("/api/auth/login", { email, password: p2 });
  check("new password works", r.status === 200 && !!r.body.token, r);

  console.log(failed ? `\n${failed} FAILED` : "\nALL PASS");
  process.exit(failed ? 1 : 0);
})();
