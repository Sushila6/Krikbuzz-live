import "dotenv/config";
import { modelList } from "../services/llm";

const key = process.env.GEMINI_API_KEY;
const base = "https://generativelanguage.googleapis.com/v1beta";

async function main() {
  console.log("GEMINI_API_KEY set:", !!key);
  if (!key) return;
  for (const model of modelList()) {
    const started = Date.now();
    const res = await fetch(`${base}/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: "Write one short line of cricket commentary for a four." }] }],
        generationConfig: { maxOutputTokens: 80 + (Number(process.env.GEMINI_TOKEN_BONUS) || 0), temperature: 0 },
      }),
    });
    const raw = await res.text();
    let detail = raw.replace(/\s+/g, " ").slice(0, 160);
    if (res.ok) {
      const d = JSON.parse(raw);
      const cand = d?.candidates?.[0];
      const text = (cand?.content?.parts ?? []).map((p: any) => p.text ?? "").join("").trim();
      detail = text ? `"${text}"` : `EMPTY (${cand?.finishReason ?? "no candidates"})`;
    }
    console.log(`${model.padEnd(26)} HTTP ${res.status}  ${Date.now() - started} ms  ${detail}`);
  }
}

main().catch((e) => console.error(e));