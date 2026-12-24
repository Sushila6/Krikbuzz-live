// An original daytime illustration of a cricket stadium, drawn in SVG (no copyrighted photo).
// To use your own photo instead, put it in client/public/login-bg.jpg and set
// VITE_LOGIN_BG=/login-bg.jpg in client/.env
const PHOTO = import.meta.env.VITE_LOGIN_BG as string | undefined;

function Cloud({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="#fff" opacity=".9">
      <ellipse cx="0" cy="0" rx="60" ry="20" />
      <ellipse cx="-30" cy="-12" rx="30" ry="18" />
      <ellipse cx="22" cy="-16" rx="36" ry="22" />
    </g>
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
    <div className="lb" aria-hidden="true">
      <svg className="lb-art" viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#7cc4f5" />
            <stop offset=".65" stopColor="#cfeafc" />
            <stop offset="1" stopColor="#f4fbff" />
          </linearGradient>
          <radialGradient id="sun">
            <stop offset="0" stopColor="#fff7c2" />
            <stop offset="1" stopColor="#fff7c2" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="turf" cx=".5" cy=".5" r=".6">
            <stop offset="0" stopColor="#7fd88a" />
            <stop offset="1" stopColor="#3fae5f" />
          </radialGradient>
        </defs>
        <rect width="1200" height="700" fill="url(#sky)" />
        <circle cx="960" cy="120" r="130" fill="url(#sun)" />
        <circle cx="960" cy="120" r="42" fill="#fff3a8" />
        <Cloud x={180} y={110} s={1.2} />
        <Cloud x={520} y={70} />
        <Cloud x={760} y={170} s={.8} />
        <Cloud x={1080} y={250} s={.9} />
        {/* stands */}
        <path d="M0 330 Q600 255 1200 330 V480 H0Z" fill="#dfe8f0" />
        <path d="M0 330 Q600 255 1200 330" fill="none" stroke="#c4d2de" strokeWidth="6" />
        {Array.from({ length: 5 }, (_, r) => (
          <path key={r} d={`M0 ${352 + r * 20} Q600 ${280 + r * 15} 1200 ${352 + r * 20}`} fill="none" stroke={r % 2 ? "#f2b8b8" : "#b6cdea"} strokeWidth="9" strokeDasharray="4 8" />
        ))}
        {/* roof posts */}
        {[90, 330, 600, 870, 1110].map((x) => (
          <rect key={x} x={x - 3} y={x === 600 ? 292 : 300} width="6" height="60" fill="#b8c7d6" />
        ))}
        {/* ground */}
        <ellipse cx="600" cy="540" rx="650" ry="190" fill="#4aa866" />
        <ellipse cx="600" cy="540" rx="610" ry="165" fill="url(#turf)" />
        <ellipse cx="600" cy="540" rx="610" ry="165" fill="none" stroke="#fff" strokeWidth="5" />
        <ellipse cx="600" cy="540" rx="300" ry="82" fill="none" stroke="#fff" strokeOpacity=".6" strokeWidth="2" strokeDasharray="8 8" />
        <path d="M560 480 H640 L672 610 H528Z" fill="#e8d3a2" />
        <g fill="#fff" stroke="#9a8a62" strokeWidth=".6">
          <rect x="590" y="470" width="4" height="14" />
          <rect x="598" y="470" width="4" height="14" />
          <rect x="606" y="470" width="4" height="14" />
          <rect x="590" y="606" width="4" height="14" />
          <rect x="598" y="606" width="4" height="14" />
          <rect x="606" y="606" width="4" height="14" />
        </g>
      </svg>
      <div className="lb-shade" />
    </div>
  );
}
