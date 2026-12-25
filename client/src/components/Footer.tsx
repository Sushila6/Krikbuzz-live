import { Link } from "react-router-dom";

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <p>
          <strong>Krikbuzz Live</strong>: a real-time cricket match centre built as a demo project.
        </p>
        <p className="small">
          <Link to="/terms">Terms</Link> · <Link to="/privacy">Privacy</Link>
        </p>
        <p className="muted small">
          The live match is simulated. Fixtures, results and news are sample content, not real events.
        </p>
      </div>
    </footer>
  );
}
