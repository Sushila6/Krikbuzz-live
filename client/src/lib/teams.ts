// National teams use a real flag icon. Everything else gets an original crest.
// No board or franchise logos are used, because those are trademarked.
const FLAGS: Record<string, string> = {
  india: "in",
  australia: "au",
  "sri lanka": "lk",
  zimbabwe: "zw",
  england: "gb-eng",
  scotland: "gb-sct",
  ireland: "ie",
  "new zealand": "nz",
  pakistan: "pk",
  "south africa": "za",
  bangladesh: "bd",
  afghanistan: "af",
  netherlands: "nl",
  nepal: "np",
  namibia: "na",
  usa: "us",
  "united states": "us",
  canada: "ca",
  uae: "ae",
};

export function flagCode(teamName: string): string | null {
  const key = teamName
    .toLowerCase()
    .replace(/\(w\)|\bwomen\b|\bwomens\b|\bwomen's\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return FLAGS[key] ?? null;
}