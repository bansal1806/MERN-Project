const range = (count) => Array.from({ length: count }, (_, i) => i);

function Backdrop() {
  return (
    <>
      <path d="M60 210 V110 Q64 52 120 36 Q176 52 180 110 V210 Z" fill="#fff1da" />
      <path d="M60 210 V110 Q64 52 120 36 Q100 130 78 210 Z" fill="#e0457b" />
      <path d="M180 210 V110 Q176 52 120 36 Q140 130 162 210 Z" fill="#e0457b" />
      {range(13).map((i) => {
        const angle = Math.PI + (i / 12) * Math.PI;
        return (
          <circle
            key={i}
            cx={120 + Math.cos(angle) * 62}
            cy={104 + Math.sin(angle) * 68}
            r="11"
            fill={i % 2 ? '#f8b51e' : '#ea6d12'}
          />
        );
      })}
      <circle cx="120" cy="134" r="22" fill="#f8c455" />
      <circle cx="120" cy="134" r="10" fill="#c2185b" />
    </>
  );
}

function Lanterns() {
  return (
    <>
      {[
        [72, 96, 1],
        [168, 78, 0.85],
        [122, 148, 1.15],
      ].map(([x, y, scale]) => (
        <g key={x}>
          <path d={`M${x} 0 V${y - 34 * scale}`} stroke="#f8c455" strokeWidth="3" />
          <circle cx={x} cy={y} r={48 * scale} fill="#ffd35c" opacity="0.22" />
          <g transform={`translate(${x} ${y}) scale(${scale})`}>
            <path d="M-14 -30 H14 L26 -14 V16 L14 32 H-14 L-26 16 V-14 Z" fill="#f2a31b" />
            <path d="M-10 -20 H10 L17 -10 V13 L10 23 H-10 L-17 13 V-10 Z" fill="#fff0b8" />
            <path d="M0 -20 V23 M-17 0 H17" stroke="#d98b17" strokeWidth="4" />
            <path d="M-6 32 h12 l-6 16 Z" fill="#e0457b" />
          </g>
        </g>
      ))}
    </>
  );
}

function Tent() {
  return (
    <>
      <path d="M48 112 V210 M192 112 V210" stroke="#f8c455" strokeWidth="8" />
      <path d="M28 112 Q92 92 120 34 Q148 92 212 112 Z" fill="#fff1da" />
      <path d="M120 34 Q104 92 84 112 H156 Q136 92 120 34 Z" fill="#e0457b" />
      {range(8).map((i) => (
        <path
          key={i}
          d={`M${28 + i * 23} 111 h23 q-2 18 -11.5 22 q-9.5 -4 -11.5 -22 Z`}
          fill={i % 2 ? '#f2a31b' : '#fff1da'}
        />
      ))}
      {[86, 154].map((x) => (
        <g key={x} transform={`translate(${x} 180)`}>
          <path d="M-13 34 V8 M13 34 V8" stroke="#f8c455" strokeWidth="4" />
          <path d="M-16 8 V-18 Q0 -38 16 -18 V8 Z" fill="#f2a31b" />
          <rect x="-20" y="4" width="40" height="12" rx="5" fill="#e0457b" />
        </g>
      ))}
    </>
  );
}

function Dishes() {
  return (
    <>
      {[70, 120, 170].map((x, i) => (
        <path
          key={x}
          d={`M${x} 74 q-13 -16 0 -30 q13 -16 0 -30`}
          fill="none"
          stroke="#fff1da"
          strokeWidth="5"
          strokeLinecap="round"
          opacity={i === 1 ? 0.95 : 0.65}
        />
      ))}
      <path d="M48 148 Q52 88 120 84 Q188 88 192 148 Z" fill="#f2a31b" />
      <path d="M72 138 Q80 104 116 98" fill="none" stroke="#fbdc8f" strokeWidth="7" strokeLinecap="round" />
      <circle cx="120" cy="78" r="9" fill="#fbdc8f" />
      <rect x="36" y="146" width="168" height="20" rx="8" fill="#fff1da" />
      <path d="M62 166 L54 212 M178 166 L186 212" stroke="#f8c455" strokeWidth="8" strokeLinecap="round" />
      <path d="M120 178 q16 18 0 32 q-16 -14 0 -32 Z" fill="#ffc83d" />
    </>
  );
}

const ART = { backdrop: Backdrop, lanterns: Lanterns, tent: Tent, dishes: Dishes };

export default function CategoryArt({ name }) {
  const Art = ART[name];
  return (
    <svg viewBox="0 0 240 220" aria-hidden="true" className="category-art">
      <Art />
    </svg>
  );
}
