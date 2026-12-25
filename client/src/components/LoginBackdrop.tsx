// An original animated backdrop for the sign-in and sign-up pages: a soft blue and peach glow with
// glossy cricket objects (ball, bat, stumps, a ring and a cube) floating slowly behind a glass card.
// Everything is drawn here in SVG and CSS, so there are no image files and nothing to download.
// To use your own photo instead, put it in client/public/login-bg.jpg and set
// VITE_LOGIN_BG=/login-bg.jpg in client/.env
const PHOTO = import.meta.env.VITE_LOGIN_BG as string | undefined;

function Ball({ id, r, blur }: { id: string; r: number; blur?: boolean }) {
  return (
    <g filter={blur ? "url(#lb-blur)" : undefined}>
      <clipPath id={`${id}-clip`}>
        <circle r={r} />
      </clipPath>
      <circle r={r} fill="url(#lb-ball)" />
      <g clipPath={`url(#${id}-clip)`} fill="none" stroke="#ffe9d6" strokeWidth={r * 0.045} strokeLinecap="round" strokeDasharray={`${r * 0.12} ${r * 0.1}`}>
        <path d={`M ${-r} ${-r * 0.28} C ${-r * 0.4} ${r * 0.35}, ${r * 0.4} ${r * 0.35}, ${r} ${-r * 0.28}`} />
        <path d={`M ${-r} ${r * 0.28} C ${-r * 0.4} ${-r * 0.35}, ${r * 0.4} ${-r * 0.35}, ${r} ${r * 0.28}`} />
      </g>
      <ellipse cx={-r * 0.35} cy={-r * 0.45} rx={r * 0.28} ry={r * 0.16} fill="#fff" opacity=".45" transform={`rotate(-30 ${-r * 0.35} ${-r * 0.45})`} />
    </g>
  );
}

function Sparkle({ x, y, s, d }: { x: number; y: number; s: number; d: string }) {
  return (
    <path
      className="lb-spark"
      style={{ animationDelay: d }}
      d={`M ${x} ${y - s} Q ${x} ${y} ${x + s} ${y} Q ${x} ${y} ${x} ${y + s} Q ${x} ${y} ${x - s} ${y} Q ${x} ${y} ${x} ${y - s} Z`}
      fill="#fff"
    />
  );
}

export default function LoginBackdrop() {
  if (PHOTO) {
    return (
      <div className="lb" aria-hidden="true">
        <img src={PHOTO} alt="" className="lb-photo" />
        <div className="lb-shade" />
      </div>
    );
  }
  return (
    <div className="lb lb2" aria-hidden="true">
      <div className="lb-blob b1" />
      <div className="lb-blob b2" />
      <div className="lb-blob b3" />
      <svg className="lb-scene" viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id="lb-ball" cx="35%" cy="30%" r="80%">
            <stop offset="0" stopColor="#ff8a6b" />
            <stop offset=".45" stopColor="#e0302a" />
            <stop offset="1" stopColor="#8f1212" />
          </radialGradient>
          <linearGradient id="lb-wood" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#f6dba5" />
            <stop offset="1" stopColor="#d9a45a" />
          </linearGradient>
          <linearGradient id="lb-handle" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#2a3f8f" />
            <stop offset="1" stopColor="#0f1f5c" />
          </linearGradient>
          <linearGradient id="lb-ring" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#6d8bff" />
            <stop offset="1" stopColor="#2243c9" />
          </linearGradient>
          <filter id="lb-blur" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="7" />
          </filter>
        </defs>

        <g transform="translate(990 150)"><g className="fl f1"><Ball id="b-a" r={62} /></g></g>
        <g transform="translate(150 560)"><g className="fl f3"><Ball id="b-b" r={74} blur /></g></g>
        <g transform="translate(1080 600)"><g className="fl f2"><Ball id="b-c" r={30} blur /></g></g>

        <g transform="translate(260 120)">
          <g className="fl f2">
            <circle r="42" fill="none" stroke="url(#lb-ring)" strokeWidth="24" />
            <path d="M -40 -12 A 42 42 0 0 1 -8 -41" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="5" strokeLinecap="round" />
          </g>
        </g>

        <g transform="translate(1060 470) rotate(-32)">
          <g className="fl f3">
            <rect x="-28" y="-150" width="56" height="190" rx="14" fill="url(#lb-wood)" />
            <rect x="-4" y="-140" width="8" height="150" rx="4" fill="#fff" opacity=".3" />
            <rect x="-9" y="38" width="18" height="86" rx="7" fill="url(#lb-handle)" />
            <g stroke="#6b82e0" strokeWidth="2" opacity=".7">
              <line x1="-9" y1="58" x2="9" y2="64" /><line x1="-9" y1="74" x2="9" y2="80" /><line x1="-9" y1="90" x2="9" y2="96" />
            </g>
          </g>
        </g>

        <g transform="translate(110 250) rotate(-10)">
          <g className="fl f1">
            {[-28, 0, 28].map((x) => (
              <rect key={x} x={x - 6} y="0" width="12" height="130" rx="6" fill="url(#lb-wood)" />
            ))}
            <rect x="-26" y="-9" width="24" height="8" rx="4" fill="#f4cf8b" />
            <rect x="2" y="-9" width="24" height="8" rx="4" fill="#f4cf8b" />
          </g>
        </g>

        <g transform="translate(900 560)">
          <g className="fl f2">
            <polygon points="0,-46 40,-23 0,0 -40,-23" fill="#8ea6ff" />
            <polygon points="-40,-23 0,0 0,46 -40,23" fill="#4f6df0" />
            <polygon points="40,-23 0,0 0,46 40,23" fill="#2f4ad0" />
          </g>
        </g>

        <circle cx="610" cy="640" r="12" fill="#fb923c" opacity=".9" className="fl f3" />
        <circle cx="330" cy="400" r="7" fill="#fff" opacity=".7" className="fl f1" />
        <circle cx="800" cy="70" r="9" fill="#fb923c" opacity=".8" className="fl f2" />

        <Sparkle x={430} y={90} s={14} d="0s" />
        <Sparkle x={760} y={620} s={11} d="1.2s" />
        <Sparkle x={1130} y={330} s={13} d="2.1s" />
        <Sparkle x={60} y={430} s={10} d="0.7s" />
      </svg>
    </div>
  );
}
