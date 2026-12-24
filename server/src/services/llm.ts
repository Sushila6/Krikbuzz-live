const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
const DEFAULT_MODELS = "gemini-3.1-flash-lite,gemini-3.5-flash-lite,gemini-flash-lite-latest";
export const llmEnabled = () => Boolean(process.env.GEMINI_API_KEY);

// Ordered by preference. GEMINI_MODELS="a,b,c" wins; GEMINI_MODEL="a" still works.
export function modelList(): string[] {
  return (process.env.GEMINI_MODELS || process.env.GEMINI_MODEL || DEFAULT_MODELS)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export interface GenerateOptions {
  system: string;
  prompt: string;
  json?: boolean;
  timeoutMs?: number; // total budget across all models
  maxTokens?: number;
}

type Attempt = { kind: "ok"; text: string } | { kind: "retry"; cooldownMs: number } | { kind: "fail" };

// A model that answered 404 (retired) or 429/5xx (busy) is skipped for a while,
// so every ball does not pay for a known-bad model.
const skipUntil = new Map<string, number>();

async function callModel(model: string, key: string, opts: GenerateOptions, timeoutMs: number): Promise<Attempt> {
  const generationConfig: Record<string, unknown> = {
    temperature: 0,
    // GEMINI_TOKEN_BONUS: extra room for models that spend tokens on hidden thinking
    maxOutputTokens: (opts.maxTokens ?? 200) + (Number(process.env.GEMINI_TOKEN_BONUS) || 0),
    ...(opts.json ? { responseMimeType: "application/json" } : {}),
  };
  if (/gemini-2\.5-flash/.test(model)) generationConfig.thinkingConfig = { thinkingBudget: 0 };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${ENDPOINT}/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: opts.system }] },
        contents: [{ role: "user", parts: [{ text: opts.prompt }] }],
        generationConfig,
      }),
      signal: ctrl.signal,
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.warn(`[llm] ${model}: HTTP ${res.status} ${body.replace(/\s+/g, " ").slice(0, 160)}`);
      if (res.status === 404) return { kind: "retry", cooldownMs: 10 * 60_000 }; // retired
      if ([429, 500, 502, 503, 504].includes(res.status)) return { kind: "retry", cooldownMs: 30_000 }; // busy
      return { kind: "fail" }; // bad key or bad request: other models will not help
    }

    const data: any = await res.json();
    const cand = data?.candidates?.[0];
    const text = (cand?.content?.parts ?? []).map((p: any) => p.text ?? "").join("").trim();
    if (!text) {
      const why = cand?.finishReason ?? data?.promptFeedback?.blockReason ?? "no candidates";
      console.warn(`[llm] ${model}: empty reply (${why}). If this says MAX_TOKENS, set GEMINI_TOKEN_BONUS=300`);
      return { kind: "fail" };
    }
    return { kind: "ok", text };
  } catch (err: any) {
    console.warn(`[llm] ${model}:`, err?.name === "AbortError" ? "timeout" : err?.message);
    return { kind: "fail" };
  } finally {
    clearTimeout(timer);
  }
}

// Returns the model's text, or null on ANY failure. Callers must always have a fallback.
export async function generate(opts: GenerateOptions): Promise<string | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  const deadline = Date.now() + (opts.timeoutMs ?? 3000);

  for (const model of modelList()) {
    if ((skipUntil.get(model) ?? 0) > Date.now()) continue;
    const remaining = deadline - Date.now();
    if (remaining < 300) break;

    const r = await callModel(model, key, opts, remaining);
    if (r.kind === "ok") return r.text;
    if (r.kind === "retry") {
      skipUntil.set(model, Date.now() + r.cooldownMs);
      continue; // try the next model within the same deadline
    }
    return null;
  }
  return null;
}