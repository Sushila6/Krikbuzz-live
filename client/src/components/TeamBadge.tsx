import { initials, teamColor } from "../lib/format";
import { flagCode } from "../lib/teams";

export default function TeamBadge({ name, size = 36 }: { name: string; size?: number }) {
  const flag = flagCode(name);
  if (flag) {
    return (
      <span className="team-flag" style={{ width: size, height: size }} aria-hidden="true">
        <span className={`fi fis fi-${flag}`} style={{ fontSize: size }} />
      </span>
    );
  }
  const color = teamColor(name);
  const text = initials(name).slice(0, 3);
  return (
    <svg className="team-crest" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <path d="M20 2 36 7v12c0 10-7 16-16 19C11 35 4 29 4 19V7z" fill={color} stroke="#fff" strokeWidth="2" />
      <path d="M20 6 32 10v9c0 7.5-5 12.5-12 15-7-2.5-12-7.5-12-15v-9z" fill="none" stroke="rgba(255,255,255,.45)" strokeWidth="1" />
      <text x="20" y="25" textAnchor="middle" fontSize={text.length > 2 ? 11 : 13} fontWeight="700" fill="#fff" fontFamily="system-ui, sans-serif">
        {text}
      </text>
    </svg>
  );
}