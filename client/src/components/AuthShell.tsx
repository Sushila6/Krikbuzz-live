import { Link } from "react-router-dom";
import type { ReactNode } from "react";

interface Props {
  /** Which side the coloured panel is on. When it changes, the panel and the form slide past each other. */
  side: "left" | "right";
  panelTitle: string;
  panelText: string;
  /** A button or link shown on the panel, for example "SIGN IN". */
  panelAction?: ReactNode;
  title: string;
  subtitle?: string;
  /** Change this when the form content changes, so the new content fades in. */
  contentKey?: string;
  children: ReactNode;
}

// One simple card: a coloured panel on one side and the form on the other.
// Used by sign in, sign up, forgot password and the recovery-code screen.
export default function AuthShell({ side, panelTitle, panelText, panelAction, title, subtitle, contentKey, children }: Props) {
  return (
    <div className="auth-page">
      <div className="ac-wrap">
        <Link to="/" className="ac-home">
          ← Home page
        </Link>
        <div className="ac-card">
          <aside className="ac-panel" data-side={side}>
            <div className="ac-panel-inner" key={`p-${contentKey ?? title}`}>
              <p className="ac-brand">Krikbuzz Live</p>
              <h2>{panelTitle}</h2>
              <p>{panelText}</p>
              {panelAction}
            </div>
          </aside>
          <section className="ac-form" data-side={side} aria-labelledby="auth-title">
            <div className="ac-form-inner" key={`f-${contentKey ?? title}`}>
              <h1 id="auth-title">{title}</h1>
              {subtitle && <p className="ac-sub">{subtitle}</p>}
              {children}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
