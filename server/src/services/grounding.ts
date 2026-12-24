// Numbers in AI output must come from the data we gave the model.
const WORD_TO_NUM: Record<string, string> = {
  zero: "0", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7",
  eight: "8", nine: "9", ten: "10", eleven: "11", twelve: "12", thirteen: "13",
  fourteen: "14", fifteen: "15", sixteen: "16", seventeen: "17", eighteen: "18",
  nineteen: "19", twenty: "20", thirty: "30", forty: "40", fifty: "50",
  sixty: "60", seventy: "70", eighty: "80", ninety: "90", hundred: "100",
};

// digits, number words, and "one" only when it counts something ("one run"),
// so "no one" is not treated as a number
const NUMBER_TOKEN = new RegExp(
  String.raw`\b\d+(?:\.\d+)?\b|\b(?:${Object.keys(WORD_TO_NUM).join("|")})\b|\bone(?=\s+(?:runs?|wickets?|overs?|balls?|boundar(?:y|ies)|sixes|fours?))`,
  "gi"
);

function norm(token: string): string {
  const t = token.toLowerCase();
  if (WORD_TO_NUM[t]) return WORD_TO_NUM[t];
  if (t === "one") return "1";
  const n = Number(token);
  return Number.isFinite(n) ? String(n) : token; // "12.0" and "12" compare equal
}

export function extractNumbers(text: string): string[] {
  return (text.match(NUMBER_TOKEN) ?? []).map(norm);
}

function collect(value: unknown, out: Set<string>) {
  if (typeof value === "number") out.add(norm(String(value)));
  else if (typeof value === "string") extractNumbers(value).forEach((n) => out.add(n));
  else if (Array.isArray(value)) value.forEach((v) => collect(v, out));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => collect(v, out));
}

export function ungroundedNumbers(text: string, facts: unknown): string[] {
  const allowed = new Set<string>();
  collect(facts, allowed);
  return extractNumbers(text).filter((n) => !allowed.has(n));
}

export const isGrounded = (text: string, facts: unknown) =>
  ungroundedNumbers(text, facts).length === 0;