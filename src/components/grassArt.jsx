// src/components/grassArt.jsx
//
// The grass day's pictures, all drawn by hand: the tools, the helpers, and the helpers grazing on the
// hill. For the game (SnowGrass.jsx) and Admin > Snow's grass stats (statsCards.jsx).
import React from 'react';
import css from '../styles/SnowGrass.module.css';

export const TOOL_IDS = ['hand', 'scissors', 'shears', 'scythe', 'goat', 'mower']; // the server's order
const INK = { stroke: '#1e1b2e', strokeWidth: 2, strokeLinejoin: 'round', strokeLinecap: 'round' };
const ICONS = {
  hand: <path {...INK} fill="#f1d0b0" d="M14 44 Q8 34 6 27 Q8 23 12 27 L15 31 V11 Q17 7 20 11 V24 V7 Q22.500 3 25 7 V24 V9 Q27.500 5 30 9 V25 V14 Q32.500 10 35 14 V32 Q35 40 30 44 Z" />,
  scissors: (
    <g {...INK}>
      <path fill="#cfd8dc" d="M21 28 L33 3 L36 6 L26 30 Z M27 28 L15 3 L12 6 L22 30 Z" />
      <circle cx="15" cy="37" r="6.500" fill="none" stroke="#e63946" strokeWidth="5" /><circle cx="33" cy="37" r="6.500" fill="none" stroke="#e63946" strokeWidth="5" />
    </g>
  ),
  shears: (
    <g {...INK}>
      <path fill="#b0bec5" d="M22 25 Q17 12 23 2 Q27 14 26 25 Z M26 25 Q31 12 25 2 Q21 14 22 25 Z" />
      <path fill="#7a4a24" d="M21 25 L10 44 L15 46 L25 27 Z M27 25 L38 44 L33 46 L23 27 Z" />
      <path fill="#d4af37" d="M24 21 l1.500 3 3.300 .4 -2.400 2.300 .6 3.300 -3 -1.600 -3 1.600 .6 -3.300 -2.400 -2.300 3.300 -.4z" />
    </g>
  ),
  scythe: (
    <g {...INK}>
      <path fill="none" stroke="#1e1b2e" strokeWidth="6" d="M34 7 L18 45" /><path fill="none" stroke="#7a4a24" strokeWidth="3" d="M34 7 L18 45" />
      <path fill="#cfd8dc" d="M36 6 Q14 2 3 20 Q18 11 34 13 Z" /><path fill="none" stroke="#7a4a24" strokeWidth="3" d="M26 26 l7 3" />
    </g>
  ),
  goat: (
    <g {...INK}>
      <path fill="#fffaf0" d="M14 34 V45 H18 V35 H32 V45 H36 V32 Q42 26 37 20 H20 Q12 22 14 34 Z" />
      <path fill="#fffaf0" d="M20 20 Q20 11 13 10 Q6 11 4 19 Q5 24 11 23 Q15 27 20 26 Z" />
      <path fill="#a1887f" d="M13 10 Q15 2 23 3 Q18 6 17 12 Z" /><path fill="#fffaf0" d="M8 23 Q8 29 11 31 Q13 27 12 23 Z M37 21 Q43 17 42 13 Q37 14 35 19 Z" />
      <circle cx="11" cy="16" r="1.300" fill="#1e1b2e" /><path fill="none" stroke="#4c9a2a" d="M4 20 L0 18 M4 21 L0 23" />
    </g>
  ),
  mower: (
    <g {...INK}>
      <path fill="none" stroke="#1e1b2e" strokeWidth="3" d="M12 27 L3 6 H9" />
      <path fill="#5b4a32" d="M8 38 L10 26 Q22 18 38 25 L43 38 Z" /><path fill="#8a8a8a" d="M19 22 V16 H31 V22 Z" />
      <path fill="#d4af37" d="M20 15 V8 L23 11 L25 6 L27 11 L30 8 V15 Z" />
      <path fill="none" stroke="#e8dcc4" d="M20 27 l-2 7 M25 27 l-2 7 M30 27 l-2 7" />
      <circle cx="14" cy="40" r="5.500" fill="#2a2a2a" /><circle cx="37" cy="40" r="5.500" fill="#2a2a2a" />
    </g>
  ),
  rabbit: (
    <g {...INK}>
      <path fill="#d7ccc8" d="M15 20 Q9 4 14 3 Q19 5 19 19 Z M21 19 Q22 3 27 4 Q30 8 25 21 Z" /><path fill="none" stroke="#f4a6a6" d="M15 8 L17 17 M25 8 L23 17" />
      <path fill="#d7ccc8" d="M20 30 Q34 20 41 32 Q45 44 36 45 H14 Q12 38 18 34 Z" /><circle cx="42" cy="36" r="4" fill="#fffaf0" />
      <path fill="#d7ccc8" d="M10 26 Q10 17 20 17 Q30 18 29 27 Q27 35 18 35 Q10 34 10 26 Z" /><circle cx="17" cy="24" r="1.600" fill="#c1121f" />
      <path fill="#fff" strokeWidth="1.200" d="M12 31 V35 H15 V32 Z" /><path fill="none" stroke="#4c9a2a" d="M11 30 L3 27 M11 31 L4 33" />
    </g>
  ),
  ghoul: (
    <g {...INK}>
      <path fill="none" stroke="#7a4a24" strokeWidth="3" d="M37 6 V36" /><path fill="none" stroke="#1e1b2e" d="M30 45 V38 H44 V45 M35 38 V44 M39 38 V44" />
      <path fill="#5c6f7b" d="M11 45 L13 25 Q20 20 28 25 L30 45 Z" /><path fill="none" stroke="#1e1b2e" strokeWidth="6" d="M27 27 L36 24" /><path fill="none" stroke="#5c6f7b" strokeWidth="3" d="M27 27 L36 24" />
      <circle cx="20" cy="15" r="8.500" fill="#cfd8b8" /><path fill="#c1121f" d="M11 12 Q14 1 25 4 L31 9 L28 12 Z" /><circle cx="31" cy="9" r="2.600" fill="#fffaf0" />
      <path fill="none" d="M16 15 h2 M23 15 h2 M17 20 Q20 18 24 20" />
    </g>
  ),
  sheep: (
    <g {...INK}>
      <path fill="#3b3348" d="M16 34 V45 H20 V34 Z M31 34 V45 H35 V34 Z" />
      <path fill="#fffaf0" d="M12 32 Q6 28 11 23 Q10 16 18 17 Q22 11 28 15 Q36 12 38 19 Q45 22 41 28 Q43 35 35 35 Q30 40 25 36 Q17 40 12 32 Z" />
      <path fill="#3b3348" d="M14 19 Q4 17 3 26 Q4 33 10 32 Q16 30 14 19 Z" /><circle cx="8" cy="24" r="1.300" fill="#fff" stroke="none" />
      <path fill="none" stroke="#4c9a2a" d="M4 31 L0 34 M6 32 L4 37" />
    </g>
  ),
  gangrel: (
    <g {...INK}>
      <path fill="#6d5647" d="M13 33 L9 45 H15 L19 35 Z M33 33 L36 45 H42 L39 30 Z" /><path fill="#6d5647" d="M38 22 Q47 18 45 8 Q41 14 34 17 Z" />
      <path fill="#6d5647" d="M14 22 Q28 13 40 21 Q43 32 34 36 H18 Q11 32 14 22 Z" />
      <path fill="#836a58" d="M20 21 L19 12 L14 16 L8 14 L9 21 L2 30 Q6 35 12 32 Q20 31 20 21 Z" />
      <circle cx="12" cy="22" r="1.700" fill="#ffd400" /><path fill="#fff" strokeWidth="1" d="M5 32 l1 4 l2 -3 Z" /><path fill="none" stroke="#4c9a2a" d="M4 33 L0 37 M9 33 L7 39" />
    </g>
  ),
  robot: (
    <g {...INK}>
      <path fill="#455a64" d="M4 38 Q4 22 20 20 H32 Q44 22 44 38 Z" /><path fill="#c1121f" d="M14 24 H36 L38 29 H12 Z" />
      <path fill="none" d="M30 20 L33 9" /><circle cx="33" cy="8" r="2.800" fill="#e63946" /><circle cx="18" cy="26.500" r="1.500" fill="#fff" stroke="none" /><circle cx="29" cy="26.500" r="1.500" fill="#fff" stroke="none" />
      <path fill="#fff" strokeWidth="1.300" d="M16 33 H32 L30 40 L28 34 H20 L18 40 Z" /><circle cx="9" cy="40" r="4.500" fill="#2a2a2a" /><circle cx="39" cy="40" r="4.500" fill="#2a2a2a" />
    </g>
  ),
  garden: (
    <g {...INK}>
      <path fill="#7a4a24" d="M21 22 H27 V40 H21 Z" /><path fill="#2f7d32" d="M24 2 Q36 3 35 12 Q42 18 35 24 Q25 29 14 24 Q6 19 13 12 Q12 4 24 2 Z" />
      <path fill="#6b8e3a" d="M8 41 Q9 30 20 30 Q31 31 32 41 Z" /><path fill="none" strokeWidth="1.500" d="M15 32 L13 41 M24 32 L27 41 M11 36 H30" />
      <path fill="#a5c26a" d="M32 40 Q34 33 40 34 Q45 36 42 41 Z M10 41 V45 H15 V41 Z M25 41 V45 H30 V41 Z" /><circle cx="39" cy="37" r="1.200" fill="#1e1b2e" />
    </g>
  ),
};
export const Icon = ({ id }) => <svg viewBox="0 0 48 48" aria-hidden="true">{ICONS[id]}</svg>;

// Up to three of each helper stand on the hill, always in the same spots; lower is nearer, so bigger.
const HERD_MAX = 3;
const spot = (i, n) => { const y = ((i * 7 + n * 5) % 9) / 8; return { left: `${6 + ((i * 29 + n * 37) % 83)}%`, top: `${64 + y * 24}%`, zIndex: Math.round(y * 8), '--z': 0.5 + y * 0.6, '--wait': `${-((i * 1.3 + n * 0.9) % 4)}s` }; };
// crew: [helper id, how many][]
export const Herd = ({ crew }) => (
  <div className={css.herd} aria-hidden="true">
    {crew.flatMap(([id, owned], i) => Array.from({ length: Math.min(HERD_MAX, owned) }, (_, n) => (
      <span key={`${id}${n}`} style={spot(i, n)}><Icon id={id} /></span>
    )))}
  </div>
);
