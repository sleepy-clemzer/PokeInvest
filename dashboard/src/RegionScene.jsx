// Paysage de la région en bas de page (dessins originaux) : herbes hautes de Kanto, pagode de Johto, plage de Hoenn…
import { REGION_NAMES, useCurrentRegion } from './region.js';

const W = 1440; const H = 220;

/** Touffes d'herbes hautes le long du bas. */
function Grass({ y = 200, color = 'var(--rg-grass)', step = 36, h = 26 }) {
  let d = `M0 ${H}`;
  for (let x = 0; x <= W; x += step) d += ` L${x} ${y} L${x + step / 4} ${y - h} L${x + step / 2} ${y} L${x + (3 * step) / 4} ${y - h * 0.8} L${x + step} ${y}`;
  return <path d={`${d} L${W} ${H} Z`} fill={color} />;
}
const Stars = () => (
  <g className="rg-stars">
    {[[120, 30], [260, 60], [410, 22], [600, 48], [760, 18], [930, 58], [1080, 28], [1250, 50], [1380, 24]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="2" />)}
    <circle cx="1310" cy="46" r="16" className="rg-moon" />
  </g>
);
const Tree = ({ x, y, r = 26, color = 'var(--rg-tree)' }) => (
  <g><rect x={x - 4} y={y} width="8" height={r} fill="var(--rg-trunk)" /><circle cx={x} cy={y - r * 0.2} r={r} fill={color} /></g>
);
const Pine = ({ x, y, s = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}><rect x="-3" y="0" width="6" height="14" fill="var(--rg-trunk)" />
    <path d="M0 -60 L24 0 L-24 0 Z" fill="var(--rg-tree)" /><path d="M0 -60 L10 -34 L-10 -34 Z" fill="var(--rg-snow)" /></g>
);
const Palm = ({ x, y, flip = false }) => (
  <g transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1)`}>
    <path d="M0 0 Q8 -50 26 -96" stroke="var(--rg-trunk)" strokeWidth="8" fill="none" strokeLinecap="round" />
    {[[-40, -80], [-20, -120], [30, -128], [64, -100], [58, -70]].map(([dx, dy]) => (
      <path key={dx} d={`M26 -96 Q${26 + dx / 2} ${-96 + (dy + 96) / 2 - 18} ${26 + dx} ${dy}`} stroke="var(--rg-tree)" strokeWidth="9" fill="none" strokeLinecap="round" />
    ))}
  </g>
);
const Waves = ({ y, color }) => {
  let d = `M0 ${y}`;
  for (let x = 0; x < W; x += 60) d += ` q15 -8 30 0 t30 0`;
  return <path d={`${d} L${W} ${H} L0 ${H} Z`} fill={color} />;
};

const SCENES = {
  kanto: () => (<>
    <path d={`M0 150 Q200 80 420 140 T840 120 T1220 130 T1440 110 L1440 ${H} L0 ${H} Z`} fill="var(--rg-far)" />
    <path d={`M0 180 Q260 130 520 170 T1040 160 T1440 170 L1440 ${H} L0 ${H} Z`} fill="var(--rg-near)" />
    <Tree x={180} y={150} /><Tree x={230} y={158} r={20} /><Tree x={1180} y={146} r={30} />
    <g transform="translate(980 150)"><rect x="-3" y="0" width="6" height="34" fill="var(--rg-trunk)" /><rect x="-26" y="-18" width="52" height="24" rx="3" fill="var(--rg-sign)" stroke="var(--rg-trunk)" strokeWidth="3" /></g>
    <Grass />
  </>),
  johto: () => (<>
    <path d={`M0 140 L180 70 L330 130 L520 60 L700 130 L900 80 L1100 140 L1300 70 L1440 120 L1440 ${H} L0 ${H} Z`} fill="var(--rg-far)" />
    <g transform="translate(1040 172)" fill="var(--rg-pagoda)">
      <rect x="-14" y="-120" width="28" height="120" />
      {[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${-54 + i * 8} ${-20 - i * 26} L${54 - i * 8} ${-20 - i * 26} L${40 - i * 8} ${-34 - i * 26} L${-40 + i * 8} ${-34 - i * 26} Z`} />)}
      <rect x="-2" y="-170" width="4" height="40" />
    </g>
    <path d={`M0 182 Q300 150 620 176 T1440 172 L1440 ${H} L0 ${H} Z`} fill="var(--rg-near)" />
    <Tree x={140} y={160} color="var(--rg-autumn)" /><Tree x={200} y={168} r={20} color="var(--rg-autumn2)" />
    <Tree x={420} y={168} r={22} color="var(--rg-autumn2)" /><Tree x={1260} y={162} color="var(--rg-autumn)" />
  </>),
  hoenn: () => (<>
    <circle cx="1180" cy="70" r="34" className="rg-sun" />
    <Waves y={150} color="var(--rg-sea-far)" />
    <Waves y={168} color="var(--rg-sea)" />
    <path d={`M0 196 Q360 176 760 192 T1440 188 L1440 ${H} L0 ${H} Z`} fill="var(--rg-sand)" />
    <Palm x={160} y={200} /><Palm x={1300} y={198} flip />
  </>),
  sinnoh: () => (<>
    <path d={`M0 170 L160 80 L300 150 L470 40 L640 150 L800 90 L960 150 L1130 50 L1300 140 L1440 100 L1440 ${H} L0 ${H} Z`} fill="var(--rg-far)" />
    <path d="M470 40 L512 78 L492 74 L470 86 L448 74 L428 78 Z M1130 50 L1168 84 L1150 80 L1130 92 L1110 80 L1092 84 Z M160 80 L190 104 L160 110 L132 104 Z" fill="var(--rg-snow)" />
    <path d={`M0 190 Q360 170 720 188 T1440 184 L1440 ${H} L0 ${H} Z`} fill="var(--rg-snowground)" />
    <Pine x={110} y={190} /><Pine x={160} y={196} s={0.8} /><Pine x={1240} y={188} /><Pine x={1300} y={196} s={0.75} />
  </>),
  unova: () => (<>
    <g fill="var(--rg-far)">
      {[[60, 90], [130, 60], [200, 110], [280, 40], [360, 95], [430, 70], [960, 80], [1030, 50], [1100, 100], [1180, 30], [1260, 90], [1340, 65]].map(([x, top]) => (
        <rect key={x} x={x} y={top} width="62" height={H - top} />
      ))}
    </g>
    <path d="M500 150 Q720 40 940 150" stroke="var(--rg-bridge)" strokeWidth="8" fill="none" />
    {[560, 620, 680, 740, 800, 860].map((x) => <line key={x} x1={x} y1={150} x2={x} y2={x < 720 ? 150 - (x - 500) * 0.45 : 150 - (940 - x) * 0.45} stroke="var(--rg-bridge)" strokeWidth="3" />)}
    <rect x="480" y="146" width="480" height="8" fill="var(--rg-bridge)" />
    <Waves y={176} color="var(--rg-sea)" />
  </>),
  kalos: () => (<>
    <g fill="var(--rg-far)">
      {[[0, 120], [90, 100], [190, 130], [300, 110], [1050, 115], [1150, 95], [1260, 125], [1350, 105]].map(([x, top]) => (
        <path key={x} d={`M${x} ${H} L${x} ${top + 20} L${x + 45} ${top} L${x + 90} ${top + 20} L${x + 90} ${H} Z`} />
      ))}
    </g>
    <g transform="translate(720 200)" fill="var(--rg-tower)">
      <path d="M-70 0 L-12 -150 L-6 -190 L0 -200 L6 -190 L12 -150 L70 0 L44 0 L22 -60 L-22 -60 L-44 0 Z" />
      <rect x="-34" y="-96" width="68" height="8" />
      <circle cx="0" cy="-204" r="5" className="rg-sun" />
    </g>
    <path d={`M0 196 L${W} 196 L${W} ${H} L0 ${H} Z`} fill="var(--rg-near)" />
  </>),
  alola: () => (<>
    <path d="M980 160 L1080 60 L1110 70 L1130 60 L1240 160 Z" fill="var(--rg-far)" />
    <path d="M1080 60 L1110 70 L1130 60 L1118 46 L1100 50 L1090 44 Z" fill="var(--rg-lava)" />
    <Waves y={158} color="var(--rg-sea-far)" />
    <Waves y={176} color="var(--rg-sea)" />
    <path d={`M0 200 Q400 182 760 198 T1440 196 L1440 ${H} L0 ${H} Z`} fill="var(--rg-sand)" />
    <Palm x={220} y={204} /><Palm x={300} y={208} flip />
    {[[150, 196], [380, 200], [1350, 198]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="7" fill="var(--rg-flower)" />)}
  </>),
  galar: () => (<>
    <path d={`M0 140 Q240 90 480 140 T960 130 T1440 120 L1440 ${H} L0 ${H} Z`} fill="var(--rg-far)" />
    <g transform="translate(300 150)" fill="var(--rg-stone)">
      <rect x="-60" y="-40" width="120" height="40" /><rect x="-70" y="-80" width="30" height="80" /><rect x="40" y="-80" width="30" height="80" />
      {[-70, -55, 40, 55].map((x) => <rect key={x} x={x} y="-92" width="10" height="12" />)}
    </g>
    <path d={`M0 180 Q300 150 640 176 T1440 168 L1440 ${H} L0 ${H} Z`} fill="var(--rg-near)" />
    <path d="M700 186 L1440 172" stroke="var(--rg-stone)" strokeWidth="10" strokeDasharray="22 6" />
    {[[860, 186], [940, 190], [1010, 184]].map(([x, y]) => <ellipse key={x} cx={x} cy={y} rx="14" ry="10" fill="var(--rg-sheep)" />)}
  </>),
  paldea: () => (<>
    <path d={`M0 150 L120 150 L150 100 L300 100 L330 150 L700 150 L730 120 L860 120 L890 150 L1440 150 L1440 ${H} L0 ${H} Z`} fill="var(--rg-mesa)" />
    <path d="M1040 150 Q1180 40 1320 150 Z" fill="var(--rg-far)" /><ellipse cx="1180" cy="96" rx="70" ry="12" fill="var(--rg-crater)" />
    <path d={`M0 184 Q360 164 720 182 T1440 178 L1440 ${H} L0 ${H} Z`} fill="var(--rg-near)" />
    <g transform="translate(520 182)"><path d="M-10 0 L-5 -70 L5 -70 L10 0 Z" fill="var(--rg-stone)" />
      <g className="rg-mill" transform="translate(0 -70)">{[0, 90, 180, 270].map((a) => <rect key={a} x="-3" y="-46" width="6" height="46" fill="var(--rg-trunk)" transform={`rotate(${a})`} />)}</g></g>
  </>),
};

export default function RegionScene() {
  const region = useCurrentRegion();
  const Scene = region && SCENES[region];
  if (!Scene) return null;
  return (
    <div className={`region-scene rg-${region}`} aria-hidden="true">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" width="100%" height="100%">
        <Stars />
        <Scene />
      </svg>
      <span className="region-label">{REGION_NAMES[region]}</span>
    </div>
  );
}
