/* The world of the portal: a kite goes up for every finished homework. Drawn as SVG and moved only by CSS. */

const KITES = [['#ff5470', '#ffd23f'], ['#ff8a1f', '#fff1a8'], ['#8a4dff', '#ffb3e6'], ['#00a896', '#d4ff70'], ['#ff3d9a', '#ffe066'], ['#e3342f', '#8ff0d2']];
const PALE = ['#ffffff', '#cfe6f3'];

/** n picks the colours. pale: not flying yet. */
export function Kite({ n = 0, pale = false, tail = true }) {
  const [a, b] = pale ? PALE : KITES[n % KITES.length];
  return (
    <svg className="kite" viewBox={tail ? '-52 -62 104 196' : '-52 -62 104 128'} aria-hidden="true">
      {tail && <g className="tail"><path d="M0 62q-14 22 4 40t-2 30" fill="none" stroke="#fff" strokeWidth="3" /><path d="M-10 82l9 6 9-6-2 13-7-7-7 7zM-6 112l9 6 9-6-2 13-7-7-7 7z" fill={b} /></g>}
      <path d="M0-58L48 0 0 62-48 0z" fill={a} /><path d="M0-58L48 0 0 0zM0 62L-48 0 0 0z" fill={b} opacity=".9" />
      <path d="M0-58V62M-48 0H48" stroke="#17324d" strokeOpacity=".18" strokeWidth="2" />
    </svg>
  );
}

const CLOUDS = [[-3, 33, 1], [64, 25, 0.7], [82, 44, 1.15], [30, 52, 0.6]];

/** Full-page background. Nothing in it can be tapped or read aloud. */
export function Sky() {
  return (
    <div className="sky" aria-hidden="true">
      {CLOUDS.map(([x, y, s], i) => <svg key={i} className="cloud" viewBox="-30 -46 124 76" style={{ left: `${x}%`, top: `${y}%`, '--s': s, '--i': i }}><path d="M-10 26a22 22 0 01-4-42A32 32 0 0148-26 24 24 0 0186 6a13 13 0 01-6 20z" fill="#fff" /></svg>)}
      <svg className="hills" viewBox="0 0 1200 170" preserveAspectRatio="none"><path d="M0 70q300-90 620-20t580-30v150H0z" fill="#7bd34b" /><path d="M0 115q300-60 600 0t600-24v90H0z" fill="#4db33d" /></svg>
    </div>
  );
}
