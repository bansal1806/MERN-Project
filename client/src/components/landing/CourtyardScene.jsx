const range = (count) => Array.from({ length: count }, (_, i) => i);

const ARCH =
  'M110 900 V420 A50 50 0 0 1 126 322 A50 50 0 0 1 172 236 A50 50 0 0 1 242 168 A50 50 0 0 1 326 124 Q372 112 400 76 ' +
  'Q428 112 474 124 A50 50 0 0 1 558 168 A50 50 0 0 1 628 236 A50 50 0 0 1 674 322 A50 50 0 0 1 690 420 V900 Z';

const TIERS = [
  { y: 520, count: 9, width: 486 },
  { y: 450, count: 7, width: 378 },
  { y: 380, count: 5, width: 270 },
  { y: 310, count: 3, width: 162 },
];
const BAY = 54;

const STRANDS = [
  [150, 400, 17],
  [178, 320, 14],
  [208, 260, 10],
  [592, 260, 10],
  [622, 320, 14],
  [650, 400, 17],
];

const SWAGS = [
  [255, 478, 327.5, 530, 400, 470],
  [400, 470, 472.5, 530, 545, 478],
];

const STRINGS = [
  [128, 330, 400, 500, 672, 330],
  [172, 244, 400, 400, 628, 244],
  [242, 176, 400, 280, 558, 176],
];

const CHAIRS = [
  [192, 738, 0.95],
  [250, 738, 0.95],
  [180, 808, 1.15],
  [248, 808, 1.15],
  [550, 738, 0.95],
  [608, 738, 0.95],
  [552, 808, 1.15],
  [620, 808, 1.15],
];

const PETALS = range(12).map((i) => ({ x: 150 + i * 45, delay: (i * 370) % 1900, drift: i % 2 ? 34 : -28 }));

function curvePoint([x1, y1, cx, cy, x2, y2], t) {
  const u = 1 - t;
  return [u * u * x1 + 2 * u * t * cx + t * t * x2, u * u * y1 + 2 * u * t * cy + t * t * y2];
}

function Marigold({ x, y, r = 10, bright }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill={bright ? '#f8b51e' : '#ea6d12'} />
      <circle cx={x} cy={y} r={r * 0.58} fill={bright ? '#fbd35d' : '#f78e29'} />
    </g>
  );
}

function Palace() {
  return (
    <g>
      <rect x="110" y="572" width="580" height="90" fill="#9d3c59" />
      {TIERS.map(({ y, count, width }, tier) => (
        <g key={y}>
          <rect x={400 - width / 2 - 5} y={y + 62} width={width + 10} height="10" rx="2" fill="#f0b3a8" />
          {range(count).map((i) => {
            const x = 400 - width / 2 + i * BAY;
            return (
              <g key={i}>
                <path
                  d={`M${x + 3} ${y + 64} V${y + 26} Q${x + 4} ${y + 6} ${x + BAY / 2} ${y} Q${x + BAY - 4} ${y + 6} ${x + BAY - 3} ${y + 26} V${y + 64} Z`}
                  fill={(i + tier) % 2 ? '#cf6f7c' : '#d97e84'}
                />
                <path
                  d={`M${x + 16} ${y + 58} V${y + 36} Q${x + 17} ${y + 24} ${x + BAY / 2} ${y + 19} Q${x + BAY - 17} ${y + 24} ${x + BAY - 16} ${y + 36} V${y + 58} Z`}
                  fill="#70223f"
                  stroke="#f6cdbb"
                  strokeWidth="2"
                />
                <path
                  className="scene-window"
                  d={`M${x + 18} ${y + 57} V${y + 37} Q${x + 19} ${y + 27} ${x + BAY / 2} ${y + 23} Q${x + BAY - 19} ${y + 27} ${x + BAY - 18} ${y + 37} V${y + 57} Z`}
                  fill="#ffd778"
                />
                <circle cx={x + BAY / 2} cy={y - 3} r="3" fill="#f8c455" />
              </g>
            );
          })}
        </g>
      ))}
    </g>
  );
}

function Floor() {
  return (
    <g>
      <rect x="100" y="640" width="600" height="260" fill="#dfa47f" />
      {range(13).map((i) => (
        <line
          key={i}
          x1={160 + i * 40}
          y1="640"
          x2={-320 + i * 120}
          y2="900"
          stroke="#c88663"
          strokeWidth="2"
          opacity="0.65"
        />
      ))}
      {[654, 676, 710, 760, 830].map((y) => (
        <line key={y} x1="100" x2="700" y1={y} y2={y} stroke="#c88663" strokeWidth="2" opacity="0.65" />
      ))}
    </g>
  );
}

function Mandap() {
  return (
    <g className="scene-layer scene-mandap">
      <ellipse cx="400" cy="714" rx="214" ry="20" fill="#7c3e3a" opacity="0.28" />
      <path d="M212 686 H588 L608 712 H192 Z" fill="#8c203c" />
      <path d="M234 664 H566 L588 686 H212 Z" fill="#b62f50" />
      <path d="M234 664 H566" stroke="#f8c455" strokeWidth="5" />
      <rect x="268" y="486" width="264" height="178" fill="#fff1da" />
      {range(8).map((i) => (
        <path
          key={i}
          d={`M${268 + i * 33} 486 q10 88 0 178 h16 q10 -88 0 -178 Z`}
          fill={i % 2 ? '#f7d6b3' : '#fbe3c6'}
        />
      ))}
      <circle cx="400" cy="580" r="58" fill="#f2a31b" />
      <circle cx="400" cy="580" r="46" fill="#fff1da" />
      {range(16).map((i) => (
        <ellipse
          key={i}
          cx="400"
          cy="548"
          rx="7"
          ry="18"
          fill={i % 2 ? '#c2185b' : '#ea6d12'}
          transform={`rotate(${i * 22.5} 400 580)`}
        />
      ))}
      <circle cx="400" cy="580" r="15" fill="#f8c455" />
      <path d="M268 486 Q286 590 250 664 H268 Z M532 486 Q514 590 550 664 H532 Z" fill="#c2185b" />
      {[244, 538].map((x) => (
        <g key={x}>
          <rect x={x} y="474" width="18" height="190" rx="4" fill="#f2b13e" />
          <path d={`M${x} 505 h18 M${x} 545 h18 M${x} 585 h18 M${x} 625 h18`} stroke="#b96d10" strokeWidth="4" />
          <rect x={x - 6} y="650" width="30" height="16" rx="3" fill="#d98b17" />
          <rect x={x - 6} y="468" width="30" height="14" rx="3" fill="#d98b17" />
        </g>
      ))}
      <path d="M226 474 Q250 404 400 382 Q550 404 574 474 Z" fill="#a31f46" />
      <path d="M400 382 Q330 404 318 474 H482 Q470 404 400 382 Z" fill="#c9345c" />
      <path d="M400 382 V356" stroke="#f8c455" strokeWidth="6" />
      <circle cx="400" cy="352" r="9" fill="#f8c455" />
      {range(12).map((i) => (
        <path
          key={i}
          d={`M${226 + i * 29} 472 h29 q-2 22 -14.5 28 q-12.5 -6 -14.5 -28 Z`}
          fill={i % 2 ? '#f8c455' : '#ea6d12'}
        />
      ))}
    </g>
  );
}

function Flowers() {
  return (
    <g className="scene-layer scene-flowers">
      {STRANDS.map(([x, y, count], strand) => (
        <g key={x} className="scene-strand" style={{ '--delay': `${strand * 90}ms`, transformOrigin: `${x}px ${y}px` }}>
          {range(count).map((i) => (
            <Marigold key={i} x={x} y={y + i * 17} bright={(i + strand) % 4 === 0} />
          ))}
          <path d={`M${x} ${y + count * 17 - 6} q-12 14 0 30 q12 -16 0 -30 Z`} fill="#2f7a4b" />
        </g>
      ))}
      {SWAGS.map((swag) =>
        range(15).map((i) => {
          const [x, y] = curvePoint(swag, i / 14);
          return <Marigold key={`${swag[0]}-${i}`} x={x} y={y} r={8} bright={i % 3 === 0} />;
        }),
      )}
    </g>
  );
}

function Lights() {
  return (
    <g className="scene-layer scene-lights">
      {STRINGS.map((string, row) => (
        <g key={string[1]}>
          <path
            d={`M${string[0]} ${string[1]} Q${string[2]} ${string[3]} ${string[4]} ${string[5]}`}
            fill="none"
            stroke="#3f1428"
            strokeWidth="2.5"
          />
          {range(13).map((i) => {
            const [x, y] = curvePoint(string, (i + 0.5) / 13);
            return (
              <g key={i} className="scene-bulb" style={{ '--delay': `${((i * 3 + row) % 7) * 130}ms` }}>
                <circle cx={x} cy={y + 8} r="15" fill="#ffd35c" opacity="0.3" />
                <circle cx={x} cy={y + 8} r="5.5" fill="#fff3bd" />
              </g>
            );
          })}
        </g>
      ))}
    </g>
  );
}

function Seating() {
  return (
    <g className="scene-layer scene-seating">
      <g transform="translate(400 768) scale(1 0.34)">
        <circle r="96" fill="#fff1da" />
        {range(16).map((i) => (
          <ellipse
            key={i}
            cy="-62"
            rx="16"
            ry="34"
            fill={['#c2185b', '#f2a31b', '#a31f46', '#2f7a4b'][i % 4]}
            transform={`rotate(${i * 22.5})`}
          />
        ))}
        <circle r="34" fill="#f8c455" />
        <circle r="18" fill="#c2185b" />
      </g>
      {CHAIRS.map(([x, y, scale]) => (
        <g key={`${x}-${y}`} transform={`translate(${x} ${y}) scale(${scale})`}>
          <path d="M-17 36 V14 M17 36 V14 M-11 30 V8 M11 30 V8" stroke="#9a5a0a" strokeWidth="4" />
          <path d="M-19 10 V-26 Q0 -50 19 -26 V10 Z" fill="#f2b13e" />
          <path d="M-13 8 V-22 Q0 -39 13 -22 V8 Z" fill="#c2185b" />
          <rect x="-23" y="4" width="46" height="14" rx="6" fill="#e0457b" />
        </g>
      ))}
      {[310, 350, 450, 490].map((x) => (
        <g key={x}>
          <circle cx={x} cy="822" r="26" fill="#ffd35c" opacity="0.25" />
          <path d={`M${x - 14} 826 q14 18 28 0 Z`} fill="#8a3b1c" />
          <path d={`M${x} 804 q9 12 0 21 q-9 -9 0 -21 Z`} fill="#ffc83d" />
        </g>
      ))}
    </g>
  );
}

function ArchFrame() {
  return (
    <g>
      <path d={`M-400 -200 H1200 V1100 H-400 Z ${ARCH}`} fill="url(#scene-wall)" fillRule="evenodd" />
      <path d={ARCH} fill="none" stroke="#fff3e2" strokeWidth="12" />
      <path d={ARCH} fill="none" stroke="#c9576d" strokeWidth="3" />
      {[
        [165, 110],
        [635, 110],
      ].map(([x, y]) => (
        <g key={x} fill="none" stroke="#fff3e2" strokeWidth="3">
          <circle cx={x} cy={y} r="50" opacity="0.75" />
          {range(8).map((i) => (
            <ellipse key={i} cx={x} cy={y - 23} rx="10" ry="20" transform={`rotate(${i * 45} ${x} ${y})`} />
          ))}
          <circle cx={x} cy={y} r="7" fill="#f8c455" stroke="none" />
        </g>
      ))}
      {[55, 745].map((x) => (
        <g key={x} fill="none" stroke="#fff3e2" strokeWidth="3" opacity="0.85">
          {range(4).map((i) => (
            <g key={i}>
              <path d={`M${x - 22} ${560 + i * 92} v-38 q2 -20 22 -28 q20 8 22 28 v38 Z`} />
              <path d={`M${x} ${548 + i * 92} v-26 m0 10 q-12 -2 -12 -12 m12 12 q12 -2 12 -12`} />
            </g>
          ))}
        </g>
      ))}
    </g>
  );
}

export default function CourtyardScene({ step }) {
  return (
    <svg
      className="scene"
      data-step={step}
      viewBox="0 0 800 900"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label="Illustration of a Jaipur courtyard being decorated with a mandap, marigolds, lights and chairs"
    >
      <defs>
        <linearGradient id="scene-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8a3a66" />
          <stop offset="0.5" stopColor="#ea8a6f" />
          <stop offset="0.75" stopColor="#ffd39a" />
        </linearGradient>
        <linearGradient id="scene-night" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#270b2b" />
          <stop offset="1" stopColor="#74234a" />
        </linearGradient>
        <linearGradient id="scene-wall" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e9a095" />
          <stop offset="1" stopColor="#cf6c7b" />
        </linearGradient>
        <radialGradient id="scene-glow">
          <stop offset="0" stopColor="#ffd35c" stopOpacity="0.5" />
          <stop offset="1" stopColor="#ffd35c" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width="800" height="900" fill="url(#scene-sky)" />
      <circle className="scene-sun" cx="548" cy="300" r="46" fill="#fff0c2" />
      <rect className="scene-night" width="800" height="900" fill="url(#scene-night)" />
      <Palace />
      <Floor />
      <rect className="scene-dusk" width="800" height="900" fill="#2c0c2e" />
      <ellipse className="scene-layer scene-lights" cx="400" cy="560" rx="320" ry="240" fill="url(#scene-glow)" />
      <Lights />
      <Mandap />
      <Seating />
      <Flowers />
      <g className="scene-petals">
        {PETALS.map(({ x, delay, drift }) => (
          <ellipse
            key={x}
            className="scene-petal"
            cx={x}
            cy="130"
            rx="7"
            ry="4"
            fill={drift > 0 ? '#f8b51e' : '#e0457b'}
            style={{ '--delay': `${delay}ms`, '--drift': `${drift}px` }}
          />
        ))}
      </g>
      <ArchFrame />
    </svg>
  );
}
