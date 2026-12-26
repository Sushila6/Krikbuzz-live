// Asks Gemini to put the facts of an innings into words. Never throws: any failure returns null,
// and the caller falls back to the computed recap.

import { buildPrompt, validateAiRecap, type Facts, type Recap } from "./inningsRecap";

const DEFAULT_MODELS = ["gemini-2.5-flash", "gemini-2.0-flash"];
const TIMEOUT_MS = 8000;

function models(): string[] {
  const fromEnv = (process.env.GEMINI_MODELS ?? "")
    .split(",")
    .map((m) => m.trim())
    .filter((m) => m && m !== "GEMINI_MODEL"); // ignore the placeholder text from .env.example
  return fromEnv.length ? fromEnv : DEFAULT_MODELS;
}

export async function aiRecap(facts: Facts): Promise<Recap | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key === "your-key-here") return null;
  for (const model of models()) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: buildPrompt(facts) }] }],
          generationConfig: { temperature: 0.3, responseMimeType: "application/json", maxOutputTokens: 400 },
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!r.ok) continue; // wrong model name, quota, etc.: try the next model
      const j: any = await r.json();
      const text: unknown = j?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof text !== "string") continue;
      const ok = validateAiRecap(JSON.parse(text), facts);
      if (ok) return ok;
      // the model invented something or broke the format: do not trust it
    } catch {
      /* timeout, network, bad JSON: try the next model */
    }
  }
  return null;
}
