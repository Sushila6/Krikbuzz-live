import { Link } from "react-router-dom";
import { useTitle } from "../hooks/useTitle";

// Short sample wording for a demo project. It is not legal advice: the owner should review and edit it.
export default function LegalPage({ kind }: { kind: "terms" | "privacy" }) {
  useTitle(kind === "terms" ? "Terms of use" : "Privacy policy");
  return (
    <div className="container page legal">
      {kind === "terms" ? (
        <>
          <h1>Terms of use</h1>
          <p>Krikbuzz Live is a demo project that shows a real-time cricket match centre.</p>
          <ul>
            <li>The live match is simulated. Fixtures, results, squads and tables are sample content, not real events.</li>
            <li>Be kind in the fan chat. Abusive messages are blocked, and accounts that keep abusing the chat can be removed.</li>
            <li>Predictions and points have no cash value.</li>
            <li>Match videos are YouTube embeds that belong to their owners. We do not host any broadcast.</li>
            <li>The service is provided as it is, with no promise that it will always be available.</li>
          </ul>
        </>
      ) : (
        <>
          <h1>Privacy policy</h1>
          <p>We keep as little about you as we can.</p>
          <ul>
            <li>When you sign up we store your name and email. Passwords are stored only as a one-way hash.</li>
            <li>If you use Google sign-in, Google tells us your name and verified email. We get nothing else.</li>
            <li>Your sign-in is kept in your browser (local storage). Logging out removes it.</li>
            <li>Chat messages, predictions and your points are stored with your account.</li>
            <li>We do not sell your data and we do not use advertising trackers.</li>
            <li>To remove your account, ask the project owner.</li>
          </ul>
        </>
      )}
      <p className="muted small">This is sample text for a demo project, not legal advice.</p>
      <Link to="/" className="btn">Back to home</Link>
    </div>
  );
}
