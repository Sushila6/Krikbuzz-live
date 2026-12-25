// Only YouTube embeds are ever shown. The server validates the link when an admin saves it,
// and this re-checks the address so a bad value in the database can never load another site.
const OK = /^https:\/\/www\.youtube-nocookie\.com\/embed\/[A-Za-z0-9_-]{11}(\?.*)?$/;

export default function VideoPlayer({ url, title, emptyHint }: { url: string | null; title: string; emptyHint?: string }) {
  if (!url || !OK.test(url)) {
    return (
      <div className="video-empty">
        <p>
          <strong>No video link for this match.</strong>
        </p>
        <p className="muted small">
          {emptyHint ?? "Broadcast rights mean we cannot stream matches ourselves. An admin can add an official YouTube live link."}
        </p>
      </div>
    );
  }
  return (
    <div className="video-frame">
      <iframe
        src={url}
        title={`Video: ${title}`}
        loading="lazy"
        allow="accelerometer; autoplay; encrypted-media; picture-in-picture; fullscreen"
        referrerPolicy="strict-origin-when-cross-origin"
        allowFullScreen
      />
    </div>
  );
}
