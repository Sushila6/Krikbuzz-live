import type { ReactNode } from "react";

/** Grey shimmering blocks shown while data loads. */
export function Skeletons({ n = 3, height }: { n?: number; height?: number }) {
  return (
    <div className="grid" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="skeleton" style={height ? { minHeight: height } : undefined} />
      ))}
    </div>
  );
}

/** Announces "loading" to screen readers and shows skeletons to everyone else. */
export function Loading({ n = 3, label = "Loading" }: { n?: number; label?: string }) {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      <Skeletons n={n} />
    </div>
  );
}

/** A friendly error with a Retry button. */
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="state-card" role="alert">
      <div className="state-icon" aria-hidden="true">⚠</div>
      <p className="state-title">Something went wrong</p>
      <p className="muted">{message}</p>
      {onRetry && (
        <button className="btn primary" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

/** Shown when a list is empty. */
export function EmptyState({
  icon = "🏏",
  title,
  hint,
  action,
}: {
  icon?: string;
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="state-card">
      <div className="state-icon" aria-hidden="true">{icon}</div>
      <p className="state-title">{title}</p>
      {hint && <p className="muted">{hint}</p>}
      {action}
    </div>
  );
}
