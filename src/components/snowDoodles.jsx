// src/components/snowDoodles.jsx
//
// Doodle art for the snow game window (SnowGame.jsx, lazy, so none of this
// loads until the game is opened): the big vampire snowball and one icon per
// helper (back/services/snowGame.js HELPERS, by id). Flat colours and thick
// dark outlines, party-game style. Inline SVG only.
import React from 'react';

const INK = '#1e1b2e';
const line = { stroke: INK, strokeWidth: 2.6, strokeLinecap: 'round', strokeLinejoin: 'round' };

// The big snowball has moods (SnowGame.jsx picks one from the game state):
// calm, hungry (Hunger rising), beast (the Beast is out), frenzy / rush (buffs),
// scared (a breach sent the helpers hiding), dizzy (a long click combo) and
// sleepy (nobody clicked for a while). It blinks, its eyes follow the pointer
// (--lx / --ly set on the button). Animations live in
// SnowGame.module.css (.sb*).
const SB_EYE = { calm: 1, hungry: 1, frenzy: 1, rush: 1 };

function Eyes({ mood, css }) {
  if (mood === 'sleepy') {
    return <path d="M68 104 Q78 112 88 104 M112 104 Q122 112 132 104" fill="none" {...line} strokeWidth="5" />;
  }
  if (mood === 'dizzy') {
    const spiral = (cx) => `M${cx} 104 m-2 0 a2 2 0 1 1 4 0 a5 5 0 1 1 -9 0 a8 8 0 1 1 15 0`;
    return <>{[78, 122].map((cx) => <g key={cx} className={css.sbSpin}><path d={spiral(cx)} fill="none" {...line} strokeWidth="3" /></g>)}</>;
  }
  const iris = mood === 'beast' ? '#e63946' : mood === 'frenzy' ? '#ffb300' : INK;
  const r = mood === 'scared' ? 6 : mood === 'beast' ? 10 : 8;
  const side = mood === 'scared' ? 6 : 0; // looking over its shoulder
  return (
    <g className={css.sbBlink}>
      {mood === 'beast' && <><circle cx="78" cy="104" r="13" fill="#fff" {...line} strokeWidth="3" /><circle cx="122" cy="104" r="13" fill="#fff" {...line} strokeWidth="3" /></>}
      <g className={SB_EYE[mood] ? css.sbLook : undefined}>
        <circle cx={78 + side} cy="104" r={r} fill={iris} stroke={INK} strokeWidth={mood === 'beast' || mood === 'frenzy' ? 2.5 : 0} />
        <circle cx={122 + side} cy="104" r={r} fill={iris} stroke={INK} strokeWidth={mood === 'beast' || mood === 'frenzy' ? 2.5 : 0} />
        {mood === 'frenzy'
          ? <path d={`M${78 + side} 98 l1.5 4 4 0 -3 2.5 1 4 -3.5 -2.5 -3.5 2.5 1 -4 -3 -2.5 4 0z M${122 + side} 98 l1.5 4 4 0 -3 2.5 1 4 -3.5 -2.5 -3.5 2.5 1 -4 -3 -2.5 4 0z`} fill="#fff" />
          : <><circle cx={80 + side} cy="101" r="2.5" fill="#fff" /><circle cx={124 + side} cy="101" r="2.5" fill="#fff" /></>}
      </g>
    </g>
  );
}

function Mouth({ mood, css }) {
  if (mood === 'beast') {
    return (
      <>
        <path d="M66 124 Q100 168 134 124 Z" fill="#7a0f1c" {...line} strokeWidth="5" />
        <path d="M75 124 L81 139 L88 124 Z M125 124 L119 139 L112 124 Z" fill="#fff" {...line} strokeWidth="3" />
        <path d="M81 142 q-2 8 1 14 M119 142 q2 8 -1 14" className={css.sbDrip} stroke="#e63946" strokeWidth="4" strokeLinecap="round" fill="none" />
      </>
    );
  }
  if (mood === 'scared') {
    return (
      <>
        <path d="M76 136 q6 -6 12 0 t12 0 t12 0 t12 0" fill="none" {...line} strokeWidth="4" />
        <path d="M150 70 q8 12 0 18 q-8 -6 0 -18 Z" fill="#8fd3ff" {...line} strokeWidth="2.5" className={css.sbSweat} />
      </>
    );
  }
  if (mood === 'sleepy') {
    return (
      <>
        <ellipse cx="100" cy="134" rx="9" ry="6" fill="#7a0f1c" {...line} strokeWidth="4" />
        <text x="150" y="58" className={css.sbZ} fontSize="26" fill="#fff" stroke={INK} strokeWidth="1.5" style={{ fontFamily: 'var(--hand)' }}>z</text>
      </>
    );
  }
  if (mood === 'dizzy') {
    return (
      <>
        <path d="M74 130 Q100 146 126 130" fill="none" {...line} strokeWidth="5" />
        <path d="M100 138 q-8 18 4 20 q8 -2 2 -18" fill="#ff8fab" {...line} strokeWidth="3" />
      </>
    );
  }
  const wide = mood === 'frenzy' || mood === 'rush';
  return (
    <>
      <path d={wide ? 'M68 124 Q100 160 132 124 Z' : 'M72 128 Q100 150 128 128'} fill={wide ? '#7a0f1c' : 'none'} {...line} strokeWidth="5" />
      {wide
        ? <path d="M79 124 L84 135 L89 124 Z M121 124 L116 135 L111 124 Z" fill="#fff" {...line} strokeWidth="3" />
        : <>
          <path d="M82 134 L86 148 L92 138 Z M118 134 L114 148 L108 138 Z" fill="#fff" {...line} strokeWidth="3" />
          <path d="M86 148 q-1 5 1 7" stroke="#e63946" strokeWidth="3" strokeLinecap="round" fill="none" />
        </>}
      {mood === 'hungry' && <path d="M114 148 q1 10 -1 18" className={css.sbDrip} stroke="#e63946" strokeWidth="4" strokeLinecap="round" fill="none" />}
    </>
  );
}

export function Snowball({ mood = 'calm', css = {} }) {
  const brows = mood === 'beast' ? 'M58 76 L92 92 M142 76 L108 92'
    : mood === 'scared' || mood === 'sleepy' ? 'M62 88 L86 84 M138 88 L114 84'
      : mood === 'dizzy' ? 'M62 84 Q74 78 86 86 M138 84 Q126 78 114 86'
        : 'M62 82 L88 92 M138 82 L112 92';
  const cheek = mood === 'beast' ? '#ff4d6d' : mood === 'frenzy' || mood === 'rush' ? '#ff8fab' : '#ffb3c1';
  return (
    <svg viewBox="0 0 200 200" width="100%" height="100%" aria-hidden="true">
      <circle cx="100" cy="104" r="84" fill={mood === 'beast' ? '#ffe3e6' : '#fff'} {...line} strokeWidth="6" />
      <path d="M40 150 A84 84 0 0 0 176 128 A70 70 0 0 1 40 150 Z" fill="#cfe3f7" />
      <circle cx="62" cy="62" r="9" fill="#fff" stroke="#e7f1fb" strokeWidth="5" />
      <path d={brows} fill="none" {...line} strokeWidth="6" />
      <Eyes mood={mood} css={css} />
      <Mouth mood={mood} css={css} />
      <ellipse cx="58" cy="122" rx="9" ry="5" fill={cheek} />
      <ellipse cx="142" cy="122" rx="9" ry="5" fill={cheek} />
      {/* scarf */}
      <path d="M38 158 Q100 186 166 156 L170 170 Q100 200 34 172 Z" fill="#e63946" {...line} strokeWidth="5" />
      <path d="M140 168 L150 196 L164 190 L156 164" fill="#e63946" {...line} strokeWidth="5" className={css.sbTail} />
    </svg>
  );
}

const HELPER_ART = {
  // Κασσιφώνη, a beautiful blonde Hecata: golden hair, dark dress, a ghost shovelling beside her
  kassifoni: (
    <>
      <path d="M4 46 Q4 30 18 28 Q32 30 32 46 Z" fill="#311b92" {...line} />
      <path d="M7 34 Q4 8 18 6 Q32 8 29 34 Q26 20 18 20 Q10 20 7 34 Z" fill="#ffd54f" {...line} />
      <circle cx="18" cy="18" r="8" fill="#f8e5d6" {...line} />
      <path d="M10 15 Q18 7 26 15 Q20 11 10 15 Z" fill="#ffca28" />
      <circle cx="15" cy="18" r="1.3" fill={INK} /><circle cx="21" cy="18" r="1.3" fill={INK} />
      <path d="M15.5 22 Q18 23.5 20.5 22" fill="none" stroke="#c2185b" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M36 46 L36 22 Q36 14 42 14 Q48 14 48 22 L48 46 L45 43 L42 46 L39 43 Z" fill="#eceff1" {...line} strokeWidth="1.6" />
      <circle cx="40" cy="22" r="1.2" fill={INK} /><circle cx="44" cy="22" r="1.2" fill={INK} />
      <path d="M34 30 L30 42" {...line} stroke="#8d5524" strokeWidth="2.5" />
    </>
  ),
  // Photographer: camera with a big flash, a snowflake posing
  akindynos: (
    <>
      <rect x="6" y="16" width="30" height="22" rx="4" fill="#37474f" {...line} />
      <rect x="12" y="11" width="10" height="6" rx="1.5" fill="#263238" {...line} />
      <circle cx="21" cy="27" r="7.5" fill="#90caf9" {...line} />
      <circle cx="21" cy="27" r="3.5" fill={INK} />
      <circle cx="19.5" cy="25.5" r="1.2" fill="#fff" />
      <rect x="29" y="19" width="5" height="3" fill="#ffd23f" {...line} strokeWidth="1.4" />
      <path d="M41 8 v12 M35 14 h12 M37 10 l8 8 M45 10 l-8 8" stroke="#90caf9" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  // Ministry: a columned building with a stamp
  ministry: (
    <>
      <path d="M4 18 L24 6 L44 18 Z" fill="#eceff1" {...line} />
      <rect x="6" y="18" width="36" height="4" fill="#cfd8dc" {...line} strokeWidth="1.6" />
      {[10, 18, 26, 34].map((x) => <rect key={x} x={x} y="22" width="4" height="16" fill="#fff" {...line} strokeWidth="1.6" />)}
      <rect x="4" y="38" width="40" height="5" fill="#cfd8dc" {...line} />
      <rect x="30" y="2" width="14" height="10" rx="2" fill="#e63946" {...line} transform="rotate(12 37 7)" />
    </>
  ),
  // Mages: pointy starry hat and a wand turning snow into a pigeon
  mages: (
    <>
      <path d="M8 46 Q8 30 20 28 Q32 30 32 46 Z" fill="#1565c0" {...line} />
      <circle cx="20" cy="22" r="8" fill="#f1e3d3" {...line} />
      <path d="M8 18 L20 0 L32 18 Z" fill="#283593" {...line} />
      <path d="M17 10 l1.5 1.5 M23 13 l1 1" stroke="#ffd23f" strokeWidth="2" strokeLinecap="round" />
      <circle cx="17" cy="22" r="1.4" fill={INK} /><circle cx="23" cy="22" r="1.4" fill={INK} />
      <path d="M30 34 L42 20" {...line} stroke="#5d4037" strokeWidth="3" />
      <path d="M40 10 q5 -3 7 2 q-3 1 -4 4 q-4 0 -3 -6 Z" fill="#b0bec5" {...line} strokeWidth="1.6" />
    </>
  ),
  // Therianthropes: half-shifted beast with claws and a snowball
  therian: (
    <>
      <path d="M6 46 Q6 28 22 26 Q38 28 38 46 Z" fill="#795548" {...line} />
      <path d="M10 12 L14 2 L19 11 M25 11 L30 2 L34 12" fill="#795548" {...line} />
      <ellipse cx="22" cy="18" rx="12" ry="10" fill="#8d6e63" {...line} />
      <ellipse cx="22" cy="23" rx="6" ry="4" fill="#d7ccc8" {...line} strokeWidth="1.6" />
      <circle cx="17" cy="16" r="1.6" fill="#ffd23f" /><circle cx="27" cy="16" r="1.6" fill="#ffd23f" />
      <path d="M19 26 l1.2 3 l1.2 -3 M23 26 l1.2 3 l1.2 -3" fill="#fff" {...line} strokeWidth="1.2" />
      <circle cx="41" cy="38" r="6" fill="#fff" {...line} />
    </>
  ),
  // Hades & the werewolves: a crowned dark head, a howling wolf beside him
  hades: (
    <>
      <path d="M4 46 Q4 30 16 28 Q28 30 28 46 Z" fill="#212121" {...line} />
      <circle cx="16" cy="20" r="8" fill="#b0bec5" {...line} />
      <path d="M8 14 L9 6 L12 10 L16 4 L20 10 L23 6 L24 14 Z" fill="#7e57c2" {...line} strokeWidth="1.6" />
      <circle cx="13" cy="20" r="1.4" fill="#e63946" /><circle cx="19" cy="20" r="1.4" fill="#e63946" />
      <path d="M30 46 L30 30 L34 18 L38 24 L44 20 L42 30 L46 46 Z" fill="#616161" {...line} />
      <path d="M38 24 L40 14" {...line} strokeWidth="1.6" />
      <circle cx="37" cy="27" r="1.2" fill="#ffd23f" />
    </>
  ),
  // The sanatorium: a long building on a hill, one window lit
  sanatorio: (
    <>
      <path d="M2 46 Q24 30 46 46 Z" fill="#cfd8dc" {...line} />
      <rect x="6" y="18" width="36" height="20" fill="#9e9e9e" {...line} />
      <path d="M4 18 L24 8 L44 18 Z" fill="#5d4037" {...line} />
      {[10, 18, 26, 34].map((x) => <rect key={x} x={x} y="23" width="4" height="5" fill={x === 26 ? '#ffd23f' : '#424242'} {...line} strokeWidth="1.2" />)}
      <rect x="21" y="30" width="6" height="8" fill="#3e2723" {...line} strokeWidth="1.4" />
    </>
  ),
  // The cult: hooded figure, Kronos's sickle, a snowflake sigil on the robe.
  kronos: (
    <>
      <path d="M36 4 Q48 8 44 20" fill="none" {...line} stroke="#b0bec5" strokeWidth="4" />
      <path d="M40 10 L33 46" {...line} stroke="#8d5524" strokeWidth="3.5" />
      <path d="M6 46 Q8 22 22 10 Q36 22 36 46 Z" fill="#4a148c" {...line} />
      <path d="M14 26 Q22 16 30 26 Q22 32 14 26 Z" fill={INK} />
      <circle cx="19" cy="25" r="1.4" fill="#ffd23f" /><circle cx="25" cy="25" r="1.4" fill="#ffd23f" />
      <path d="M21 34 v8 M17 36 l8 4 M25 36 l-8 4" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  // Accountant: glasses, tie, a calculator with a long receipt.
  logistis: (
    <>
      <path d="M6 46 Q6 30 20 29 Q34 30 34 46 Z" fill="#455a64" {...line} />
      <path d="M20 30 L17 38 L20 44 L23 38 Z" fill="#e63946" {...line} strokeWidth="1.6" />
      <circle cx="20" cy="18" r="10" fill="#f1e3d3" {...line} />
      <path d="M10 15 Q20 4 30 15" fill="#5d4037" {...line} />
      <circle cx="16" cy="19" r="3.2" fill="#fff" {...line} strokeWidth="1.6" /><circle cx="24" cy="19" r="3.2" fill="#fff" {...line} strokeWidth="1.6" />
      <path d="M19.2 19 h1.6" {...line} strokeWidth="1.6" />
      <path d="M17 24.5 Q20 26.5 23 24.5" fill="none" {...line} strokeWidth="1.8" />
      <path d="M36 14 L36 4 L46 4 L46 14" fill="#fffaf0" {...line} strokeWidth="1.6" />
      <path d="M38 7 h6 M38 10 h4" {...line} strokeWidth="1.2" />
      <rect x="32" y="14" width="16" height="22" rx="2" fill="#ffd23f" {...line} />
      <rect x="35" y="17" width="10" height="5" fill="#cfe8cf" {...line} strokeWidth="1.4" />
      <path d="M36 26 h2 M40 26 h2 M44 26 h1 M36 30 h2 M40 30 h2 M44 30 h1" {...line} strokeWidth="1.8" />
    </>
  ),
  ghoul: (
    <>
      <path d="M33 6 L22 40" {...line} stroke="#8d5524" strokeWidth="4" />
      <path d="M18 36 L27 39 L24 47 L15 44 Z" fill="#b0bec5" {...line} />
      <path d="M8 46 Q8 28 20 26 Q32 28 32 46 Z" fill="#6d4c41" {...line} />
      <circle cx="20" cy="18" r="9" fill="#c5d6a8" {...line} />
      <circle cx="17" cy="17" r="1.6" fill={INK} /><circle cx="23" cy="17" r="1.6" fill={INK} />
      <path d="M16 22 Q20 20 24 22" fill="none" {...line} strokeWidth="1.8" />
    </>
  ),
  thinblood: (
    <>
      <circle cx="38" cy="10" r="6" fill="#ffd23f" {...line} />
      <path d="M38 0 v2 M48 10 h-2 M45 3 l-1.5 1.5" {...line} />
      <path d="M8 46 Q8 30 22 30 Q36 30 36 46 Z" fill="#ff8c42" {...line} />
      <circle cx="22" cy="21" r="10" fill="#f1e3d3" {...line} />
      <rect x="13" y="17" width="8" height="5" rx="2" fill={INK} /><rect x="23" y="17" width="8" height="5" rx="2" fill={INK} />
      <path d="M21 19 h2" {...line} />
      <path d="M18 26 h8" {...line} strokeWidth="1.8" />
    </>
  ),
  warrens: (
    // Γιαννάκης: bald, pointy-eared, rat-toothed, peeking out of a manhole
    <>
      <ellipse cx="24" cy="38" rx="21" ry="9" fill="#5c6b73" {...line} />
      <ellipse cx="24" cy="38" rx="15" ry="5.5" fill={INK} />
      <path d="M11 37 Q10 16 24 13 Q38 16 37 37 Z" fill="#c9d8b6" {...line} />
      <path d="M12 24 L3 15 L13 20 M36 24 L45 15 L35 20" fill="#c9d8b6" {...line} />
      <path d="M15 24 q4 -3 8 0 M25 24 q4 -3 8 0" fill="none" {...line} strokeWidth="2" />
      <circle cx="19" cy="26" r="2.6" fill="#f4ff8a" stroke={INK} strokeWidth="1.4" /><circle cx="29" cy="26" r="2.6" fill="#f4ff8a" stroke={INK} strokeWidth="1.4" />
      <path d="M22 33 h4 v3 h-4 z" fill="#fff" {...line} strokeWidth="1.6" />
      <path d="M24 33 v3" stroke={INK} strokeWidth="1.2" />
      <path d="M17 18 q2 -2 4 0 M27 17 q2 -2 4 0" fill="none" stroke="#8a9a76" strokeWidth="1.4" strokeLinecap="round" />
    </>
  ),
  chantry: (
    <>
      <circle cx="24" cy="26" r="19" fill="#ffe8ec" {...line} />
      <path d="M24 8 L35 40 L7 20 L41 20 L13 40 Z" fill="none" stroke="#b00020" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M24 30 q-6 -6 0 -14 q6 8 0 14 Z" fill="#ff6b35" {...line} strokeWidth="2" />
    </>
  ),
  rabble: (
    // The Christmas Box: a parcel overflowing with snow, red ribbon
    <>
      <path d="M8 20 L24 14 L40 20 L40 40 L24 46 L8 40 Z" fill="#c8915a" {...line} />
      <path d="M8 20 L24 26 L40 20 M24 26 V46" fill="none" {...line} />
      <path d="M16 23 V43 M32 23 V43" stroke="#e63946" strokeWidth="3" />
      <path d="M10 19 Q14 8 22 12 Q26 4 32 11 Q40 9 38 19 Q30 15 24 17 Q16 14 10 19 Z" fill="#fff" {...line} strokeWidth="2.2" />
      <path d="M20 9 q-4 -6 2 -6 q3 0 2 6 M28 9 q4 -6 -2 -6 q-3 0 -2 6" fill="#e63946" {...line} strokeWidth="1.8" />
    </>
  ),
  fleet: (
    // «Δώσε χιόνι σε έναν αδελφό»: Άδμητος's CCTV camera with an ΕΠΚΑ rosette
    <>
      <path d="M24 44 V30" {...line} strokeWidth="3.5" />
      <path d="M16 45 h16" {...line} strokeWidth="3.5" />
      <rect x="6" y="14" width="28" height="14" rx="3" fill="#eceff1" {...line} transform="rotate(-12 20 21)" />
      <path d="M33 12 l9 -3 v14 l-9 1 z" fill="#90a4ae" {...line} />
      <circle cx="38" cy="16" r="2.4" fill={INK} />
      <circle cx="11" cy="17" r="2.6" fill="#e63946" />
      <circle cx="21" cy="21" r="5.5" fill="#1565c0" {...line} strokeWidth="2" />
      <path d="M18.5 21 h5 M21 18.5 v5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  elysium: (
    // ΑΑΔΕ Audit: the rubber stamp over a seized snow form
    <>
      <rect x="5" y="30" width="38" height="15" rx="2" fill="#fff" {...line} />
      <path d="M10 35 h14 M10 40 h20" stroke="#b0bec5" strokeWidth="2" strokeLinecap="round" />
      <ellipse cx="34" cy="38" rx="7" ry="4.5" fill="none" stroke="#e63946" strokeWidth="2" />
      <path d="M17 4 h14 v6 q0 4 -4 5 v5 h6 v6 H15 v-6 h6 v-5 q-4 -1 -4 -5 z" fill="#1565c0" {...line} />
      <path d="M15 26 h18" {...line} strokeWidth="3.4" />
      <text x="24" y="23.6" textAnchor="middle" fontSize="5.6" fontWeight="800" fill="#fff" fontFamily="system-ui, sans-serif">ΑΑΔΕ</text>
    </>
  ),  metro: (
    // Γραμμή 4: a tunnel mouth with the line's sign, and a skull from the catacombs
    <>
      <path d="M4 46 V26 Q4 8 24 8 Q44 8 44 26 V46 Z" fill="#8d6e63" {...line} />
      <path d="M11 46 V28 Q11 16 24 16 Q37 16 37 28 V46 Z" fill="#2b2238" {...line} />
      <circle cx="24" cy="8" r="7" fill="#ffd23f" {...line} />
      <text x="24" y="11" textAnchor="middle" fontSize="9" fontWeight="800" fill={INK} fontFamily="system-ui, sans-serif">4</text>
      <circle cx="24" cy="36" r="5" fill="#f1e3d3" {...line} strokeWidth="2" />
      <circle cx="22.2" cy="35.5" r="1.1" fill={INK} /><circle cx="25.8" cy="35.5" r="1.1" fill={INK} />
      <path d="M22 40 v2 M24 40 v2 M26 40 v2" {...line} strokeWidth="1.4" />
    </>
  ),
  kotes: (
    // Οι Κότες: a determined chicken
    <>
      <path d="M8 30 Q8 18 20 18 Q22 10 30 10 Q38 10 38 20 Q42 34 30 40 Q14 44 8 30 Z" fill="#fff" {...line} />
      <path d="M27 10 q1 -5 4 -4 q2 -4 5 -1 q3 -1 3 3 Z" fill="#e63946" {...line} strokeWidth="2" />
      <path d="M38 18 l7 2 l-7 3 Z" fill="#ffb300" {...line} strokeWidth="2" />
      <path d="M37 24 q2 3 0 5" fill="#e63946" stroke="#e63946" strokeWidth="2" />
      <circle cx="32" cy="17" r="1.8" fill={INK} />
      <path d="M12 26 q6 4 12 0" fill="none" {...line} strokeWidth="2" />
      <path d="M20 41 v6 M28 40 v7 M18 47 h5 M26 47 h5" stroke="#ffb300" strokeWidth="2.4" strokeLinecap="round" />
    </>
  ),
  kallikantzaroi: (
    // a Christmas goblin with a saw
    <>
      <path d="M10 46 Q10 32 22 32 Q34 32 34 46 Z" fill="#5d4037" {...line} />
      <path d="M6 16 L13 20 M38 16 L31 20" {...line} strokeWidth="3" />
      <circle cx="22" cy="21" r="10" fill="#7cb342" {...line} />
      <path d="M15 12 l2 -8 l3 7 M29 12 l-2 -8 l-3 7" fill="#4e342e" {...line} strokeWidth="2" />
      <circle cx="18" cy="20" r="2" fill="#ffeb3b" stroke={INK} strokeWidth="1.2" /><circle cx="26" cy="20" r="2" fill="#ffeb3b" stroke={INK} strokeWidth="1.2" />
      <path d="M17 26 l2 2 l3 -2 l3 2 l2 -2" fill="none" {...line} strokeWidth="1.6" />
      <path d="M32 34 L46 30 L46 36 L34 40 Z" fill="#b0bec5" {...line} strokeWidth="2" />
      <path d="M36 39 l1 -2 l1 2 l1 -2 l1 2 l1 -2 l1 2" fill="none" {...line} strokeWidth="1.2" />
    </>
  ),
  rumors: (
    // the anonymous rumour board: a speech bubble behind a mask
    <>
      <path d="M6 6 H42 Q46 6 46 10 V28 Q46 32 42 32 H22 L12 42 L14 32 H6 Q2 32 2 28 V10 Q2 6 6 6 Z" fill="#fff3e0" {...line} />
      <text x="24" y="25" textAnchor="middle" fontSize="16" fontWeight="800" fill="#e63946" fontFamily="system-ui, sans-serif">!?</text>
      <path d="M26 34 Q36 30 46 34 Q46 44 36 44 Q26 44 26 34 Z" fill={INK} {...line} strokeWidth="2" />
      <ellipse cx="32" cy="37" rx="2.4" ry="1.6" fill="#fff" /><ellipse cx="40" cy="37" rx="2.4" ry="1.6" fill="#fff" />
    </>
  ),
  alter: (
    // Το Alter: an old TV with the channel number
    <>
      <path d="M16 4 L24 12 L32 4" fill="none" {...line} />
      <rect x="4" y="12" width="40" height="30" rx="5" fill="#6d4c41" {...line} />
      <rect x="8" y="16" width="26" height="22" rx="4" fill="#90caf9" {...line} strokeWidth="2" />
      <text x="21" y="33" textAnchor="middle" fontSize="15" fontWeight="800" fill="#e63946" fontFamily="system-ui, sans-serif">5</text>
      <circle cx="39" cy="21" r="2" fill="#ffd23f" stroke={INK} strokeWidth="1.2" /><circle cx="39" cy="29" r="2" fill="#ffd23f" stroke={INK} strokeWidth="1.2" />
      <path d="M10 42 v4 M38 42 v4" {...line} />
    </>
  ),
  nekropoli: (
    // the Necropolis mission: a torch, a skull and a very rough map
    <>
      <path d="M4 32 L40 28 L44 46 L8 46 Z" fill="#fff8e1" {...line} />
      <path d="M12 38 q6 -4 10 0 t10 0" fill="none" stroke="#e63946" strokeWidth="1.8" strokeDasharray="2 2" />
      <path d="M34 40 l4 -4 M34 36 l4 4" stroke="#e63946" strokeWidth="2" strokeLinecap="round" />
      <circle cx="20" cy="16" r="9" fill="#f1e3d3" {...line} />
      <circle cx="16.8" cy="15" r="2.2" fill={INK} /><circle cx="23.2" cy="15" r="2.2" fill={INK} />
      <path d="M17 22 v3 M20 22 v3 M23 22 v3" {...line} strokeWidth="1.4" />
      <path d="M38 28 L36 10" {...line} stroke="#8d5524" strokeWidth="3" />
      <path d="M36 10 q-4 -4 0 -9 q4 5 0 9 Z" fill="#ffb300" {...line} strokeWidth="1.6" />
    </>
  ),
  triandria: (
    // Ο Ιωάννης ο Αρχαίος, the Triumvirate's Nosferatu: bald, bat ears, long fangs, a sewer grate
    <>
      <rect x="4" y="38" width="40" height="8" rx="1.5" fill="#455a64" {...line} />
      <path d="M10 38 v8 M18 38 v8 M26 38 v8 M34 38 v8" {...line} strokeWidth="1.6" />
      <path d="M8 40 Q8 24 24 22 Q40 24 40 40 Z" fill="#37474f" {...line} />
      <path d="M10 10 L16 18 M38 10 L32 18" {...line} />
      <path d="M8 8 L17 16 L14 21 Z M40 8 L31 16 L34 21 Z" fill="#b0bec5" {...line} strokeWidth="1.6" />
      <ellipse cx="24" cy="19" rx="10" ry="11" fill="#cfd8dc" {...line} />
      <circle cx="20" cy="17" r="1.8" fill="#e63946" /><circle cx="28" cy="17" r="1.8" fill="#e63946" />
      <path d="M19 25 h10" {...line} strokeWidth="1.8" />
      <path d="M21 25 l1 4 l1 -4 M25 25 l1 4 l1 -4" fill="#fff" {...line} strokeWidth="1.2" />
    </>
  ),
  grigorios: (
    // Ο Γρηγόριος ο Αρχαίος, the Lasombra: a dark noble whose shadow tendrils carry the snow
    <>
      <path d="M2 44 Q8 34 4 26 M46 44 Q40 34 44 24 M14 46 Q12 38 6 36 M34 46 Q36 38 42 36" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      <path d="M8 46 Q8 28 24 26 Q40 28 40 46 Z" fill="#1a1a2e" {...line} />
      <path d="M14 30 L24 40 L34 30" fill="none" stroke="#b71c1c" strokeWidth="2.2" />
      <circle cx="24" cy="17" r="9" fill="#e0d6cc" {...line} />
      <path d="M15 14 Q24 2 33 14 Q28 9 24 13 Q20 9 15 14 Z" fill="#111" />
      <circle cx="20.5" cy="17" r="1.3" fill={INK} /><circle cx="27.5" cy="17" r="1.3" fill={INK} />
      <path d="M21 22 Q24 20.5 27 22" fill="none" {...line} strokeWidth="1.6" />
      <circle cx="4" cy="24" r="3" fill="#fff" {...line} strokeWidth="1.2" /><circle cx="44" cy="22" r="3" fill="#fff" {...line} strokeWidth="1.2" />
    </>
  ),
  vasileios: (
    // Ο Βασίλειος ο Αρχαίος, the Malkavian: wild white hair, spiral eyes, a crooked smile
    <>
      <path d="M8 46 Q8 30 24 28 Q40 30 40 46 Z" fill="#6a1b9a" {...line} />
      <path d="M10 18 L4 12 L12 13 L8 5 L16 10 L18 2 L22 9 L26 2 L28 10 L36 4 L33 12 L42 10 L36 18 Z" fill="#eceff1" {...line} strokeWidth="1.6" />
      <circle cx="24" cy="19" r="9" fill="#f1e3d3" {...line} />
      <path d="M20 18 m-2.4 0 a2.4 2.4 0 1 0 4.8 0 a1.6 1.6 0 1 0 -3.2 0 a0.8 0.8 0 1 0 1.6 0" fill="none" {...line} strokeWidth="1.1" />
      <path d="M28 18 m-2.4 0 a2.4 2.4 0 1 0 4.8 0 a1.6 1.6 0 1 0 -3.2 0 a0.8 0.8 0 1 0 1.6 0" fill="none" {...line} strokeWidth="1.1" />
      <path d="M19 24 Q22 27 25 23 Q27 26 29 24" fill="none" {...line} strokeWidth="1.6" />
      <circle cx="42" cy="34" r="4" fill="#ffd23f" {...line} strokeWidth="1.4" />
      <path d="M41 33 h0.1 M43 33 h0.1 M40.5 35.5 Q42 37 43.5 35.5" {...line} strokeWidth="1.2" />
    </>
  ),
  bloodhunt: (
    // Blood Hunt: a blood drop in the crosshairs
    <>
      <circle cx="24" cy="26" r="18" fill="none" {...line} />
      <path d="M24 4 v8 M24 40 v8 M2 26 h8 M38 26 h8" {...line} />
      <path d="M24 12 Q34 26 31 31 Q28 37 24 37 Q20 37 17 31 Q14 26 24 12 Z" fill="#c62828" {...line} />
      <path d="M20 29 q0 3 2 4" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  sun: (
    // Ο Ήλιος (ναι, αυτός): in sunglasses, obviously
    <>
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <path key={a} d="M24 2 L27 10 L21 10 Z" fill="#ffb300" {...line} strokeWidth="1.6" transform={`rotate(${a} 24 24)`} />
      ))}
      <circle cx="24" cy="24" r="13" fill="#ffd23f" {...line} />
      <path d="M13 21 h22 M15 21 q0 6 4.5 6 q4 0 4.5 -6 M24 21 q0 6 4.5 6 q4 0 4.5 -6" fill={INK} {...line} strokeWidth="1.8" />
      <path d="M18 31 Q24 35 30 31" fill="none" {...line} strokeWidth="2" />
    </>
  ),
};

export function HelperIcon({ id }) {
  return (
    <svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true">
      {HELPER_ART[id] || <circle cx="24" cy="24" r="16" fill="#ddd" {...line} />}
    </svg>
  );
}

// A helper the player hasn't reached yet: a dark blob with a question mark.
export function MysteryIcon() {
  return (
    <svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true">
      <path d="M8 40 Q4 14 24 8 Q46 12 40 40 Z" fill="#3a3550" {...line} />
      <text x="24" y="34" textAnchor="middle" fontSize="22" fontWeight="700" fill="#9d97c2">?</text>
    </svg>
  );
}
