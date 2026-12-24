import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  /** Change this value (for example the URL) to clear a previous error. */
  resetKey?: string;
}
interface State {
  failed: boolean;
}

/** If any page crashes, show a card instead of a white screen. */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("UI crash:", error, info.componentStack);
  }

  componentDidUpdate(prev: Props) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="container page">
        <div className="state-card" role="alert">
          <div className="state-icon" aria-hidden="true">⚠</div>
          <p className="state-title">This page ran into a problem</p>
          <p className="muted">Your data is safe. Reloading usually fixes it.</p>
          <button className="btn primary" onClick={() => window.location.reload()}>
            Reload page
          </button>{" "}
          <a className="btn" href="/">
            Go home
          </a>
        </div>
      </div>
    );
  }
}
