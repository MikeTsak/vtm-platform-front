// src/components/snowArt.jsx
//
// Art for the snow game, all inline SVG or CSS (no image files): the golden
// snowflake, one icon per tool on the ladder (services/snowGame.js TOOLS on the
// server, same order), and the CSS vampire snowplow that drives along the pile.
import React, { forwardRef } from 'react';
import css from '../styles/Snow.module.css';

// The game's handwriting: Patrick Hand (Latin) + Comic Relief (Greek: Patrick
// Hand has none, and a missing font let iPhones fall back to a fancy script).
// Injected on first use, so the rest of the site never downloads it.
export function loadFont() {
  if (document.getElementById('snow-game-font')) return;
  const l = document.createElement('link');
  l.id = 'snow-game-font';
  l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Patrick+Hand&family=Comic+Relief&display=swap';
  document.head.appendChild(l);
}

// Snow counts: whole numbers up to a million, then "1.234 million" and so on.
// Every short-scale name up to uncentillion (1e306): the top of a DOUBLE, 1.8e308 (server: utils/bigNumber.js).
const ONES = ['', 'un', 'duo', 'tre', 'quattuor', 'quin', 'sex', 'septen', 'octo', 'novem'];
const TENS = ['dec', 'vigint', 'trigint', 'quadragint', 'quinquagint', 'sexagint', 'septuagint', 'octogint', 'nonagint', 'cent'];
const BIG = ['million', 'billion', 'trillion', 'quadrillion', 'quintillion', 'sextillion', 'septillion', 'octillion', 'nonillion',
  ...TENS.flatMap((t) => ONES.map((o) => `${o}${t}illion`))].slice(0, 101).map((name, i) => [Number(`1e${3 * i + 6}`), name]).reverse();
export function fmtSnow(n) {
  n = Number(n) || 0;
  if (n < 0) return `-${fmtSnow(-n)}`; // a loss reads like a gain: "-1.715 quintillion"
  for (const [v, name] of BIG) if (n >= v) return `${(Math.floor((n / v) * 1000) / 1000).toLocaleString('en-US')} ${name}`;
  return Math.floor(n).toLocaleString('en-US');
}

// A received gift as a line: the sender's name, or a secret admirer (from === null).
export const giftLine = (g) => (g.will
  ? `${g.from || 'Someone'} drank deep and left you ${fmtSnow(g.landed)} snow in their will`
  : `${g.from || 'A secret admirer'} sent you ${fmtSnow(g.landed)} snow`);

// A tuft of grass (25 December, SnowGrass.jsx): five blades and a little earth.
export function GrassIcon({ className }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <g stroke="#1e1b2e" strokeWidth="1.6" strokeLinejoin="round">
        <path d="M17 42 Q15 26 3 19 Q8 32 12 42 Z" fill="#4c9a2a" />
        <path d="M31 42 Q33 26 45 19 Q40 32 36 42 Z" fill="#4c9a2a" />
        <path d="M22 42 Q20 20 11 8 Q13 28 15 42 Z" fill="#6abf3a" />
        <path d="M26 42 Q28 20 38 7 Q35 28 33 42 Z" fill="#6abf3a" />
        <path d="M19 42 Q19 18 25 2 Q29 20 29 42 Z" fill="#8ede5a" />
        <path d="M6 42 Q24 36 42 42 Q40 47 24 47 Q8 47 6 42 Z" fill="#7a4a24" />
      </g>
    </svg>
  );
}

export function GoldenFlakeSvg() {
  return (
    <svg viewBox="-50 -50 100 100" width="100%" height="100%" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none">
        {[0, 60, 120, 180, 240, 300].map((a) => (
          <g key={a} transform={`rotate(${a})`}>
            <line x1="0" y1="-6" x2="0" y2="-44" />
            <polyline points="-12,-30 0,-21 12,-30" />
            <polyline points="-8,-43 0,-36 8,-43" />
          </g>
        ))}
      </g>
      <circle r="7" fill="currentColor" />
    </svg>
  );
}

// Tool icons, 48x48, ordered like the server's TOOLS ladder (Vampire: the
// Masquerade themed: Protean claws, a Hecata spade, Nosferatu ironwork, a
// Camarilla push-blade, an Anarch snowblower, the Gangrel Prince's plow, then a
// big Pinocchio nose, Kronos's sickle and Calypso's cup).
const BONE = '#e8e0cc';
const BLOOD = '#b00020';
const GOLD = '#d4af37';
const TOOL_SVGS = [
  // 0 Feral Weapons: a dark furred paw with long bone claws, blood on the tips
  <g key="claws">
    <ellipse cx="24" cy="36" rx="11" ry="8.5" fill="#4a3a2e" />
    <path d="M14 42 l-2 3 M19 44 l-1 3 M26 44 l1 3 M32 42 l2 3" stroke="#4a3a2e" strokeWidth="2" strokeLinecap="round" />
    <g fill={BONE} stroke="#1b1b1b" strokeWidth="1" strokeLinejoin="round">
      <path d="M14 31 Q7 21 11 8 Q12 20 19 29 Z" />
      <path d="M20 28 Q16 15 21 4 Q21 16 25 27 Z" />
      <path d="M27 27 Q29 14 35 6 Q31 17 31 28 Z" />
      <path d="M33 31 Q39 23 44 16 Q40 26 36 33 Z" />
    </g>
    <path d="M11 8 q-1.6 3 0 4.4 q1.6 -1.2 0 -4.4z" fill={BLOOD} />
    <path d="M35 6 q-1.4 2.6 0 3.8 q1.4 -1.1 0 -3.8z" fill={BLOOD} />
    <circle cx="22" cy="47" r="1.2" fill={BLOOD} />
  </g>,
  // 1 Gravedigger's Pride: bone T-grip, black wood, iron spade with a skull
  <g key="spade">
    <line x1="10" y1="8" x2="28" y2="28" stroke="#3e2723" strokeWidth="4" strokeLinecap="round" />
    <line x1="4" y1="12" x2="14" y2="2" stroke={BONE} strokeWidth="4" strokeLinecap="round" />
    <circle cx="4" cy="12" r="2.4" fill={BONE} /><circle cx="14" cy="2" r="2.4" fill={BONE} />
    <path d="M26 26 L42 33 L38 46 L22 40 Z" fill="#546e7a" stroke="#1c262b" strokeWidth="1.5" strokeLinejoin="round" />
    <circle cx="32" cy="36" r="3.6" fill={BONE} />
    <circle cx="30.8" cy="35.6" r="0.95" fill="#1c262b" /><circle cx="33.2" cy="35.6" r="0.95" fill="#1c262b" />
    <rect x="30.6" y="38.6" width="2.8" height="1.8" fill={BONE} />
  </g>,
  // 2 Warrens Shovel: rusted blade dripping sewer slime, a rat's tail round the shaft
  <g key="shovel">
    <line x1="9" y1="8" x2="25" y2="26" stroke="#5d4037" strokeWidth="3.5" strokeLinecap="round" />
    <line x1="4" y1="11" x2="12" y2="3" stroke="#2b1b17" strokeWidth="4.5" strokeLinecap="round" />
    <path d="M14 13 q-6 4 -2 9 q4 4 -1 8" stroke="#f48fb1" strokeWidth="1.3" fill="none" strokeLinecap="round" />
    <path d="M20 24 L43 30 L40 45 L16 40 Z" fill="#8d5a2b" stroke="#3e2410" strokeWidth="1.5" strokeLinejoin="round" />
    <circle cx="27" cy="31" r="1.6" fill="#b5651d" /><circle cx="35" cy="36" r="2" fill="#b5651d" /><circle cx="24" cy="37" r="1.2" fill="#6d3d16" />
    <path d="M21 40 q0 4 1.6 5.4 q1.6 -1.2 0 -5.4z" fill="#7cb342" />
    <path d="M37 44 q0 2.6 1.2 3.6 q1.2 -1 0 -3.6z" fill="#7cb342" />
  </g>,
  // 3 Steak του Σερίφη: a sharpened wooden stake with the Sheriff's badge
  <g key="pusher">
    <path d="M30 4 L40 12 L14 42 L8 44 L9 38 Z" fill="#a1683a" stroke="#3e2410" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M14 42 L8 44 L9 38 Z" fill="#e8d3b0" stroke="#3e2410" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M28 10 L22 18 M33 14 L26 22" stroke="#7a4a24" strokeWidth="1.2" strokeLinecap="round" />
    <path d="M37 22 l2.4 5 5.4 0.6 -4 3.7 1.1 5.3 -4.9 -2.7 -4.9 2.7 1.1 -5.3 -4 -3.7 5.4 -0.6z" fill={GOLD} stroke="#5c4400" strokeWidth="1" strokeLinejoin="round" />
    <circle cx="8.6" cy="43.4" r="1.5" fill={BLOOD} />
  </g>,
  // 4 Ο Φυσητήρας του Κακού Λύκου: black machine, red anarchy A, throwing snow
  <g key="blower">
    <path d="M30 20 L36 6 L42 8 L37 21" fill="#212121" stroke="#000" strokeWidth="1.2" />
    <circle cx="40" cy="4" r="2" fill="#fff" /><circle cx="44" cy="7" r="1.6" fill="#fff" /><circle cx="36" cy="2" r="1.4" fill="#fff" />
    <rect x="8" y="19" width="32" height="17" rx="4" fill="#263238" stroke="#000" strokeWidth="1.5" />
    <path d="M10 35 a6 6 0 0 1 12 0" fill="#0d0d0d" stroke="#757575" strokeWidth="1" />
    <circle cx="31" cy="27.5" r="5" stroke="#e53935" strokeWidth="1.6" fill="none" />
    <path d="M28.2 31.2 L31 23.8 L33.8 31.2 M29.2 28.6 H32.8" stroke="#e53935" strokeWidth="1.4" fill="none" strokeLinejoin="round" />
    <line x1="4" y1="10" x2="12" y2="21" stroke="#9e9e9e" strokeWidth="2.5" strokeLinecap="round" />
    <circle cx="14" cy="40" r="5" fill="#111" stroke="#616161" strokeWidth="2" />
    <circle cx="34" cy="40" r="5" fill="#111" stroke="#616161" strokeWidth="2" />
  </g>,
  // 5 The Prince's Plow: Gangrel mud and moss with claw scratches, a crown on the hood, the Prince at the wheel (grey make-up, dark hair and beard, gold crown)
  <g key="plow">
    <rect x="4" y="22" width="30" height="14" rx="3" fill="#4f3f2a" stroke="#2f3b22" strokeWidth="1.5" />
    <path d="M14 25 l-3 8 M18 25 l-3 8 M22 25 l-3 8" stroke="#e8dcc4" strokeWidth="1.3" strokeLinecap="round" />
    <path d="M10 22 v-9 h15 l4 9" fill="rgba(170,215,255,0.3)" stroke="#4a5a33" strokeWidth="1.5" />
    <circle cx="19" cy="15" r="4" fill="#c3c8cc" />
    <path d="M15 14 q0 -6 4 -6 q4 0 4 6 q-1 -3 -4 -3 q-3 0 -4 3z" fill="#141210" />
    <path d="M15.5 16 q3.5 2 7 0 q-0.5 3.5 -3.5 3.5 q-3 0 -3.5 -3.5z" fill="#1f1a17" />
    <circle cx="17.6" cy="15" r="0.9" fill="#1c1a22" /><circle cx="20.4" cy="15" r="0.9" fill="#1c1a22" />
    <path d="M16.5 8 v-3 l1.25 1.5 l1.25 -2.5 l1.25 2.5 l1.25 -1.5 v3z" fill={GOLD} />
    <path d="M26 22 l1.5 -4 l1.5 2.5 l1.5 -2.5 l1.5 2.5 l1.5 -2.5 l1.5 4z" fill={GOLD} />
    <path d="M34 18 L46 22 L45 40 L34 38z" fill="#cfd8dc" stroke="#546e7a" strokeWidth="1.5" strokeLinejoin="round" />
    <circle cx="12" cy="39" r="5" fill="#111" stroke="#6d5a3a" strokeWidth="2" />
    <circle cx="27" cy="39" r="5" fill="#111" stroke="#6d5a3a" strokeWidth="2" />
  </g>,
  // 6 Πινπινδόριο's nose: a face in profile with a very long wooden nose pushing snow
  <g key="nose">
    <circle cx="12" cy="22" r="9" fill="#f1d0b0" stroke="#000" strokeWidth="1.5" />
    <path d="M4 18 Q8 9 18 13" fill="#6d4c41" stroke="#000" strokeWidth="1.2" />
    <circle cx="14" cy="20" r="1.4" fill="#000" />
    <path d="M10 27 Q13 29 16 27" fill="none" stroke="#000" strokeWidth="1.2" strokeLinecap="round" />
    <path d="M19 21 L42 19 L42 23 L19 24 Z" fill="#d7a26a" stroke="#000" strokeWidth="1.3" strokeLinejoin="round" />
    <path d="M30 20 l2 -4 M36 20 l1 -3" stroke="#2e7d32" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M38 28 Q44 24 47 30 Q42 33 38 28 Z" fill="#fff" stroke="#90a4ae" strokeWidth="1" />
  </g>,
  // 7 Kronos's sickle: a curved silver blade on a dark haft
  <g key="sickle">
    <path d="M14 44 L26 22" stroke="#4e342e" strokeWidth="4" strokeLinecap="round" />
    <path d="M26 22 Q14 6 30 4 Q46 6 42 22 Q38 12 30 12 Q24 14 26 22 Z" fill="#cfd8dc" stroke="#37474f" strokeWidth="1.5" strokeLinejoin="round" />
    <circle cx="26" cy="22" r="2.2" fill={GOLD} />
  </g>,
  // 8 Calypso's cup: a gold goblet with sea-blue wine, a wave at the foot
  <g key="calypso">
    <path d="M12 8 H36 Q36 24 24 26 Q12 24 12 8 Z" fill={GOLD} stroke="#000" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M14 11 H34 Q33 20 24 22 Q15 20 14 11 Z" fill="#1e88e5" />
    <path d="M17 13 Q20 11 23 13" fill="none" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" />
    <path d="M24 26 V36" stroke={GOLD} strokeWidth="3" />
    <path d="M15 38 Q24 34 33 38 L33 40 H15 Z" fill={GOLD} stroke="#000" strokeWidth="1.3" />
    <path d="M6 45 Q12 41 18 45 Q24 41 30 45 Q36 41 42 45" fill="none" stroke="#1e88e5" strokeWidth="2.2" strokeLinecap="round" />
  </g>,
];

export function ToolIcon({ tier = 0, className }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      {TOOL_SVGS[Math.max(0, Math.min(TOOL_SVGS.length - 1, tier))]}
    </svg>
  );
}

// The Prince's Plow (top tool) on screen, all CSS. Faces right; flip with scaleX(-1).
export const VampirePlow = forwardRef(function VampirePlow({ className = '', style }, ref) {
  return (
    <div ref={ref} className={`${css.plow} ${className}`} style={style} aria-hidden="true">
      <div className={css.plowBob}>
        <div className={css.plowCab} />
        <div className={css.collar} />
        <div className={css.head} />
        <div className={css.hat} />
        <div className={css.pom} />
        <div className={css.plowBody} />
        <div className={css.blade} />
        <span className={css.wheel} />
        <span className={css.wheel} />
      </div>
    </div>
  );
});

// The grass day's gardener: a vampire dressed as Santa, pushing a mower along the bottom of the page
// (Snowfall.jsx moves him). Faces right; flip with scaleX(-1).
const INKED = { stroke: '#1e1b2e', strokeWidth: 3, strokeLinejoin: 'round', strokeLinecap: 'round' };
export const SantaMower = forwardRef(function SantaMower({ className = '' }, ref) {
  return (
    <div ref={ref} className={className} aria-hidden="true">
      <svg viewBox="0 0 170 130" className={css.santaBob}>
        <g {...INKED}>
          {/* the cape, flying behind him */}
          <path className={css.santaCape} fill="#2a1030" d="M58 50 Q34 58 22 82 Q14 98 4 100 Q14 104 22 101 Q22 108 16 113 Q30 112 38 103 Q42 109 40 114 Q58 106 66 88 Z" />
          <path className={css.santaCape} fill="#c1121f" stroke="none" d="M56 58 Q42 68 38 84 Q35 94 30 100 Q38 98 41 93 Q45 97 45 102 Q56 94 60 82 Z" />
          {/* legs: black boots, in step */}
          <g className={css.santaLeg}><path fill="#b3121d" d="M56 90 L54 108 H66 L68 90 Z" /><path fill="#241f33" d="M52 106 H67 V116 L76 120 V125 H52 Z" /></g>
          <g className={`${css.santaLeg} ${css.santaLeg2}`}><path fill="#d61f2c" d="M66 90 L66 108 H78 L79 90 Z" /><path fill="#3a3350" d="M64 106 H79 V116 L88 120 V125 H64 Z" /></g>
          {/* the coat, with the belly he borrowed */}
          <path fill="#e02634" d="M52 54 Q66 46 80 54 Q94 70 88 92 Q70 100 50 92 Q44 72 52 54 Z" />
          <path fill="#fffaf0" d="M48 87 Q69 97 90 87 L91 96 Q69 106 47 96 Z" />
          <path fill="#241f33" d="M47 73 Q69 82 92 73 L92 81 Q69 90 47 81 Z" /><rect x="69" y="74" width="13" height="12" rx="2" fill="#ffd23f" /><path fill="none" d="M75 78 v4" />
          {/* the cape's collar */}
          <path fill="#2a1030" d="M50 58 Q42 42 46 34 Q56 42 62 54 Z" />
          {/* the head: widow's peak, pointed ear, a beard on an elastic, fangs */}
          <path fill="#e6e3ee" d="M50 32 Q50 16 68 15 Q88 16 88 34 Q88 52 70 53 Q51 52 50 32 Z" />
          <path fill="#e6e3ee" d="M57 36 Q48 28 44 22 Q43 36 54 42 Z" />
          <path fill="#241f33" d="M50 30 Q50 14 70 14 Q88 16 88 28 Q82 21 76 27 Q72 21 66 22 Q58 24 57 34 Z" />
          <path fill="none" d="M69 29 L77 31 M82 31 L88 29" />
          <circle cx="75" cy="35" r="2.600" fill="#e02634" strokeWidth="1.500" /><circle cx="85" cy="35" r="2.300" fill="#e02634" strokeWidth="1.500" />
          <path fill="#fffaf0" d="M58 41 Q66 44 72 42 Q80 39 90 43 Q96 52 88 58 Q88 66 80 65 Q74 71 68 65 Q60 66 60 58 Q54 50 58 41 Z" />
          <path fill="#5a0f1c" strokeWidth="2" d="M72 47 Q80 50 88 47 Q86 54 80 54 Q74 54 72 47 Z" /><path fill="#fff" strokeWidth="1.200" d="M75 48.500 l1.500 5 l2 -4.500 Z M83 49 l1.500 4.500 l2 -5 Z" />
          {/* the hat */}
          <path fill="#e02634" d="M50 20 Q54 0 74 3 Q58 4 42 6 Q32 8 30 18 Q38 14 46 16 Z" />
          <path fill="#e02634" d="M50 21 Q56 1 72 3 Q86 7 88 21 Z" /><path fill="#fffaf0" d="M47 17 Q68 10 90 18 Q93 24 89 27 Q68 19 49 27 Q44 23 47 17 Z" />
          <circle className={css.santaPom} cx="29" cy="21" r="6.500" fill="#fffaf0" />
          {/* the machine */}
          <g className={css.santaShake}>
            <path fill="none" stroke="#1e1b2e" strokeWidth="7" d="M128 98 L104 66 H96" /><path fill="none" stroke="#9aa3b2" strokeWidth="3" d="M128 98 L104 66 H96" />
            <path fill="#ffb703" d="M112 100 Q114 86 130 86 H148 Q162 88 164 104 V112 H112 Z" /><path fill="#e02634" stroke="none" d="M115 103 H162 V107 H115 Z" />
            <path fill="#5b5b6b" d="M126 86 V74 H148 V86 Z" /><path fill="none" strokeWidth="2" d="M131 78 v5 M137 78 v5 M143 78 v5" /><path fill="#e02634" d="M130 74 V69 H144 V74 Z" />
            <path fill="#fff" strokeWidth="1.500" d="M146 112 l2.500 7 l3 -7 Z M154 112 l2.500 7 l3 -7 Z" /><circle cx="155" cy="96" r="3" fill="#e02634" strokeWidth="2" />
          </g>
          <g className={css.santaWheel}><circle cx="122" cy="115" r="10" fill="#2f2b3d" /><path fill="none" stroke="#9aa3b2" strokeWidth="2" d="M122 109 V121 M116 115 H128" /></g>
          {/* the arm over it all, white cuff, black glove */}
          <path fill="none" strokeWidth="15" d="M64 62 Q74 74 92 68" /><path fill="none" stroke="#e02634" strokeWidth="9.500" d="M64 62 Q74 74 92 68" />
          <path fill="#fffaf0" d="M87 62 L95 61 L97 73 L89 75 Z" /><circle cx="101" cy="66.500" r="6" fill="#3a3350" />
        </g>
      </svg>
    </div>
  );
});
