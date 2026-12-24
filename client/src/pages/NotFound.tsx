import { Link } from "react-router-dom";
import { useTitle } from "../hooks/useTitle";

export default function NotFound() {
  useTitle("Page not found");
  return (
    <div className="container page">
      <div className="card">
        <h1>Page not found</h1>
        <p className="muted">That page does not exist.</p>
        <Link to="/" className="btn primary">
          Go home
        </Link>
      </div>
    </div>
  );
}