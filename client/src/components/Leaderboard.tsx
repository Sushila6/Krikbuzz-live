import { useAuth } from "../auth";
import type { LeaderboardEntry } from "../types";

export default function Leaderboard({ entries }: { entries: LeaderboardEntry[] }) {
  const { user } = useAuth();
  if (entries.length === 0) {
    return <p className="muted empty">No scored predictions yet. Make one and check back after the over.</p>;
  }
  return (
    <table className="board">
      <caption className="sr-only">Prediction leaderboard</caption>
      <thead>
        <tr>
          <th scope="col">#</th>
          <th scope="col">Fan</th>
          <th scope="col" className="num">
            Points
          </th>
        </tr>
      </thead>
      <tbody>
        {entries.slice(0, 10).map((e) => (
          <tr key={e.userId} className={e.userId === user?.id ? "me" : undefined}>
            <td>{e.rank}</td>
            <td>
              {e.name}
              {e.userId === user?.id ? " (you)" : ""}
            </td>
            <td className="num">{e.points}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}