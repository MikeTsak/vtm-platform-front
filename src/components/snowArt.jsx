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
// Past decillion it falls back to 1.23e+36: the DOUBLE columns hold ~1e308.
const BIG = [[1e33, 'decillion'], [1e30, 'nonillion'], [1e27, 'octillion'], [1e24, 'septillion'], [1e21, 'sextillion'],
  [1e18, 'quintillion'], [1e15, 'quadrillion'], [1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million']];
export function fmtSnow(n) {
  n = Number(n) || 0;
  if (n < 0) return `-${fmtSnow(-n)}`; // a loss reads like a gain: "-1.715 quintillion"
  if (n >= 1e36) return n.toExponential(3);
  for (const [v, name] of BIG) if (n >= v) return `${(Math.floor((n / v) * 1000) / 1000).toLocaleString('en-US')} ${name}`;
  return Math.floor(n).toLocaleString('en-US');
}

// A received gift as a line: the sender's name, or a secret admirer (from === null).
export const giftLine = (g) => (g.will
  ? `${g.from || 'Someone'} drank deep and left you ${fmtSnow(g.landed)} snow in their will`
  : `${g.from || 'A secret admirer'} sent you ${fmtSnow(g.landed)} snow`);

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
