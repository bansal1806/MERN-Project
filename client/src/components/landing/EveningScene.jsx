const range = (count) => Array.from({ length: count }, (_, i) => i);

const FRONT = '#4a0d1d';
const BAY = 36;
const TIER_HEIGHT = 34;
const PALACE_TOP = 60;
const WALL_TOP = 228;
const TIERS = [3, 5, 7, 9, 11];

const STARS = range(46)
  .map((i) => ({
    x: (i * 347) % 1600,
    y: 24 + ((i * 89) % 250),
    r: 1 + (i % 3) * 0.6,
  }))
  .filter(({ x, y }) => y < 110 || x < 560 || x > 1040);

const TOWERS = [
  { x: 130, top: 168, width: 74 },
  { x: 355, top: 138, width: 86 },
  { x: 1245, top: 138, width: 86 },
  { x: 1470, top: 168, width: 74 },
];

const STRANDS = [
  { x: 16, count: 15 },
  { x: 48, count: 11 },
  { x: 80, count: 8 },
  { x: 112, count: 5 },
];

const LANTERNS = [
  { x: 9, y: 60, phoneX: 20, phoneY: 65, size: 3.4, delay: 500 },
  { x: 17, y: 34, phoneX: 9, phoneY: 50, size: 4.4, delay: 0 },
  { x: 26, y: 56, size: 2.8, delay: 900, wide: true },
  { x: 31, y: 24, size: 2.2, delay: 1300, wide: true },
  { x: 70, y: 22, size: 2.4, delay: 1100, wide: true },
  { x: 75, y: 54, size: 3, delay: 700, wide: true },
  { x: 83, y: 31, phoneX: 91, phoneY: 49, size: 4.6, delay: 200 },
  { x: 91, y: 58, phoneX: 81, phoneY: 66, size: 3.2, delay: 1000 },
];

const LIGHTS = [
  [0, 18, 400, 150, 800, 34],
  [800, 34, 1200, 150, 1600, 18],
];

function Dome({ x, y, width }) {
  const half = width / 2;
  return (
    <g>
      <path
        d={`M${x - half} ${y} q${-width * 0.08} ${-width * 0.4} ${half} ${-width * 0.72} q${half + width * 0.08} ${width * 0.32} ${half} ${width * 0.72} Z`}
        fill={FRONT}
      />
      <path d={`M${x} ${y - width * 0.7} v${-width * 0.24}`} stroke="#f2a31b" strokeWidth="2.5" />
      <circle cx={x} cy={y - width * 0.96} r="3.5" fill="#f8c455" />
      <path d={`M${x - half - 4} ${y} h${width + 8}`} stroke="#f2a31b" strokeWidth="2" />
    </g>
  );
}

function ArchWindow({ x, y, width, height, order }) {
  return (
    <path
      className="evening-window"
      d={`M${x - width / 2} ${y} v${-height * 0.55} q${width * 0.04} ${-height * 0.32} ${width / 2} ${-height * 0.45} q${width * 0.46} ${height * 0.13} ${width / 2} ${height * 0.45} v${height * 0.55} Z`}
      fill="#ffcf6b"
      style={{ '--delay': `${300 + ((order * 7) % 11) * 130}ms` }}
    />
  );
}

function Tower({ x, top, width }) {
  return (
    <g>
      <rect x={x - width / 2} y={top} width={width} height={290 - top} fill={FRONT} />
      <Dome x={x} y={top} width={width * 0.86} />
      {[-0.26, 0.26].map((side, i) => (
        <ArchWindow key={side} x={x + width * side} y={top + 44} width={14} height={26} order={x + i} />
      ))}
      {top + 92 < WALL_TOP + 4 && <ArchWindow x={x} y={top + 92} width={20} height={34} order={x + 5} />}
    </g>
  );
}

function Palace() {
  return (
    <g>
      <rect x={800 - (11 * BAY) / 2} y={WALL_TOP} width={11 * BAY} height="40" fill={FRONT} />
      <Dome x={800} y={PALACE_TOP} width={48} />
      {TIERS.map((count, tier) => {
        const width = count * BAY;
        const y = PALACE_TOP + tier * TIER_HEIGHT;
        return (
          <g key={count}>
            <rect x={800 - width / 2} y={y} width={width} height={TIER_HEIGHT + 1} fill={FRONT} />
            {range(count).map((i) => {
              const x = 800 - width / 2 + (i + 0.5) * BAY;
              const isCorner = tier > 0 && (i === 0 || i === count - 1);
              return (
                <g key={i}>
                  {isCorner && <Dome x={x} y={y} width={26} />}
                  <ArchWindow x={x} y={y + 30} width={15} height={22} order={i * 3 + tier} />
                </g>
              );
            })}
            <path d={`M${800 - width / 2} ${y} h${width}`} stroke="#f2a31b" strokeWidth="1.5" opacity="0.8" />
          </g>
        );
      })}
    </g>
  );
}

function Skyline() {
  return (
    <svg className="evening-skyline" viewBox="0 0 1600 290" preserveAspectRatio="xMidYMax slice">
      <path
        d="M0 290 V205 Q120 150 250 178 T520 128 L548 128 V112 H566 V128 H640 V112 H658 V128 Q860 118 1040 146 T1330 122 T1600 190 V290 Z"
        fill="#8d3158"
        opacity="0.75"
      />
      {TOWERS.map((tower) => (
        <Tower key={tower.x} {...tower} />
      ))}
      <Palace />
      <rect y="248" width="1600" height="42" fill={FRONT} />
      {range(40).map((i) => (
        <path key={i} d={`M${i * 40 + 5} 249 v-10 q15 -18 30 0 v10 Z`} fill={FRONT} />
      ))}
    </svg>
  );
}

function FairyLights() {
  return (
    <svg className="evening-lights" viewBox="0 0 1600 120" preserveAspectRatio="xMidYMin slice">
      {LIGHTS.map(([x1, y1, cx, cy, x2, y2], row) => (
        <g key={x1}>
          <path d={`M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}`} fill="none" stroke="#1d0820" strokeWidth="2" />
          {range(16).map((i) => {
            const t = (i + 0.5) / 16;
            const u = 1 - t;
            const x = u * u * x1 + 2 * u * t * cx + t * t * x2;
            const y = u * u * y1 + 2 * u * t * cy + t * t * y2 + 7;
            return (
              <g key={i} className="evening-bulb" style={{ '--delay': `${(row * 16 + i) * 45}ms` }}>
                <circle cx={x} cy={y} r="13" fill="#ffd35c" opacity="0.28" />
                <circle cx={x} cy={y} r="4.5" fill="#fff3bd" />
              </g>
            );
          })}
        </g>
      ))}
    </svg>
  );
}

function Garlands({ side }) {
  return (
    <svg className={`evening-garlands ${side}`} viewBox="0 0 128 300">
      {STRANDS.map(({ x, count }, strand) => (
        <g key={x} className="evening-strand" style={{ '--delay': `${strand * 140}ms` }}>
          {range(count).map((i) => {
            const bright = (i + strand) % 4 === 0;
            return (
              <g key={i}>
                <circle cx={x} cy={i * 17} r="11" fill={bright ? '#f8b51e' : '#ea6d12'} />
                <circle cx={x} cy={i * 17} r="6" fill={bright ? '#fbd35d' : '#f78e29'} />
              </g>
            );
          })}
          <path d={`M${x} ${count * 17 - 6} q-12 14 0 30 q12 -16 0 -30 Z`} fill="#3f9460" />
        </g>
      ))}
    </svg>
  );
}

function Lantern({ x, y, phoneX = x, phoneY = y, size, delay, wide }) {
  return (
    <svg
      className={`evening-lantern ${wide ? 'wide-only' : ''}`}
      viewBox="0 0 80 100"
      style={{
        '--x': `${x}%`,
        '--y': `${y}%`,
        '--phone-x': `${phoneX}%`,
        '--phone-y': `${phoneY}%`,
        '--delay': `${delay}ms`,
        width: `${size}rem`,
      }}
    >
      <circle cx="40" cy="50" r="40" fill="url(#evening-glow)" />
      <path d="M22 26 Q40 14 58 26 L53 72 Q40 78 27 72 Z" fill="url(#evening-lantern)" />
      <path
        d="M32 22 L35 74 M48 22 L45 74 M23 40 Q40 46 57 40 M25 56 Q40 62 55 56"
        fill="none"
        stroke="#c2510f"
        strokeWidth="1.2"
        opacity="0.45"
      />
      <ellipse cx="40" cy="73" rx="13" ry="3.5" fill="#a33b0c" />
      <path d="M40 60 q6 8 0 13 q-6 -5 0 -13 Z" fill="#fffbe0" />
    </svg>
  );
}

export default function EveningScene() {
  return (
    <div className="evening-scene" aria-hidden="true">
      <svg className="evening-stars" viewBox="0 0 1600 600" preserveAspectRatio="xMidYMin slice">
        <defs>
          <radialGradient id="evening-glow">
            <stop offset="0" stopColor="#ffd35c" stopOpacity="0.6" />
            <stop offset="1" stopColor="#ffb03b" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="evening-lantern" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f58a3c" />
            <stop offset="0.65" stopColor="#ffc95c" />
            <stop offset="1" stopColor="#fff0b0" />
          </linearGradient>
        </defs>
        {STARS.map(({ x, y, r }) => (
          <circle key={x} cx={x} cy={y} r={r} fill="#ffe9c4" opacity={0.35 + r * 0.2} />
        ))}
      </svg>
      <Skyline />
      {LANTERNS.map((lantern) => (
        <Lantern key={lantern.x} {...lantern} />
      ))}
      <FairyLights />
      <Garlands side="left" />
      <Garlands side="right" />
    </div>
  );
}
