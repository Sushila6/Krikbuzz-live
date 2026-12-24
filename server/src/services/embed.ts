// Turns a YouTube link into a safe embed URL, or null if it is not a YouTube link.
// Only YouTube is accepted, so an admin cannot embed an arbitrary page.
const ID = /^[\w-]{11}$/;

export function toEmbedUrl(input: string): string | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.replace(/^www\.|^m\./, "");

  let id: string | null = null;
  if (host === "youtu.be") {
    id = url.pathname.split("/")[1] ?? null;
  } else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts[0] === "watch") id = url.searchParams.get("v");
    else if (["embed", "live", "shorts"].includes(parts[0])) id = parts[1] ?? null;
  }
  if (!id || !ID.test(id)) return null;
  return `https://www.youtube-nocookie.com/embed/${id}`;
}