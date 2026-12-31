// src/components/snowSkiArt.js
//
// Κατάβαση στην Πάρνηθα: the drawings, by hand, in the snow game's doodle look (thick ink, flat
// colours). SVG text and not JSX so SnowSki.jsx can show them as plain pictures (the run itself is 3D: snowSkiModels.js). Each has the size it was drawn at; the ground is its bottom edge.
const INK = '#1e1b2e';
const L = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
const T = `stroke="${INK}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`;

// ── Ο Θηριάνθρωπος ── one body, three heads. Always the same sunglasses, scarf and open coat, hands in the pockets.
const SHADES = (y) => `<g transform="translate(60 ${y})"><path d="M-19 -5 L19 -5 L18 3 Q16 9 9 9 Q3 9 1.5 1 L-1.5 1 Q-3 9 -9 9 Q-16 9 -18 3 Z" fill="#15131f" ${T}/><path d="M-14 -1 l5 6 M6 -1 l5 6" stroke="#8fd3ff" stroke-width="2.4" stroke-linecap="round" fill="none"/></g>`;
const body = (fur, dark, chest) => `
  <path d="M44 132 L38 166 L51 166 L57 134 Z M76 132 L82 166 L69 166 L63 134 Z" fill="#3b4a6b" ${L}/>
  <path d="M30 170 Q29 163 37 162 L52 162 Q55 164 54 170 Z M66 170 Q65 164 68 162 L83 162 Q91 163 90 170 Z" fill="#5b3a29" ${L}/>
  <path d="M34 72 Q60 60 86 72 L92 140 Q60 150 28 140 Z" fill="${chest}" ${L}/>
  <path d="M44 96 q4 5 8 0 M56 104 q4 5 8 0 M66 95 q4 5 8 0 M50 116 q4 5 8 0 M63 118 q4 5 8 0" stroke="${dark}" stroke-width="2.4" fill="none" stroke-linecap="round"/>
  <path d="M36 70 Q22 78 19 104 L15 146 Q30 153 43 149 L48 78 Z" fill="#6d4b34" ${L}/>
  <path d="M84 70 Q98 78 101 104 L105 146 Q90 153 77 149 L72 78 Z" fill="#6d4b34" ${L}/>
  <path d="M21 82 Q8 104 20 122 L36 128 L40 116 L31 110 Q28 98 36 88 Z M99 82 Q112 104 100 122 L84 128 L80 116 L89 110 Q92 98 84 88 Z" fill="#7d583e" ${L}/>
  <path d="M27 118 L42 124 M93 118 L78 124" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
  <path d="M39 66 Q60 82 81 66 L83 78 Q60 93 37 78 Z" fill="#e63946" ${L}/>
  <path d="M72 80 L88 108 L78 113 L65 85 Z" fill="#e63946" ${L}/><path d="M80 98 l9 -4 M83 104 l8 -4" stroke="#fffaf0" stroke-width="2.6"/>`;
const HEADS = {
  wolf: ['#7d8597', '#4a5064', '#aeb6c6', (fur, dark) => `
    <path d="M34 32 L28 2 L49 18 Z M86 32 L92 2 L71 18 Z" fill="${fur}" ${L}/><path d="M36 25 L33 10 L44 19 Z M84 25 L87 10 L76 19 Z" fill="#f2b5b5"/>
    <path d="M31 38 Q31 14 60 13 Q89 14 89 38 L95 52 L84 53 L86 62 L74 60 Q60 74 46 60 L34 62 L36 53 L25 52 Z" fill="${fur}" ${L}/>
    <path d="M44 47 Q60 38 76 47 Q77 66 60 70 Q43 66 44 47 Z" fill="#e4e8ef" ${L}/>
    <path d="M53 47 Q60 43 67 47 Q66 54 60 55 Q54 54 53 47 Z" fill="${INK}"/><path d="M60 55 v4 M50 60 Q57 65 61 60 Q66 64 71 57" stroke="${INK}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    <path d="M66 61 l2 5 l3 -7z" fill="#fff" stroke="${INK}" stroke-width="1.4"/>${SHADES(35)}`],
  deer: ['#b07a4a', '#7a4f2c', '#e3c49c', (fur, dark) => `
    <path d="M45 18 Q36 6 38 -10 M39 2 Q28 0 25 -10 M41 10 Q28 12 20 4 M75 18 Q84 6 82 -10 M81 2 Q92 0 95 -10 M79 10 Q92 12 100 4" stroke="${INK}" stroke-width="9" fill="none" stroke-linecap="round"/>
    <path d="M45 18 Q36 6 38 -10 M39 2 Q28 0 25 -10 M41 10 Q28 12 20 4 M75 18 Q84 6 82 -10 M81 2 Q92 0 95 -10 M79 10 Q92 12 100 4" stroke="#ecdcb9" stroke-width="4.4" fill="none" stroke-linecap="round"/>
    <path d="M38 30 Q18 20 11 30 Q20 42 38 40 Z M82 30 Q102 20 109 30 Q100 42 82 40 Z" fill="${fur}" ${L}/>
    <path d="M38 32 Q40 14 60 14 Q80 14 82 32 L76 56 Q72 72 60 72 Q48 72 44 56 Z" fill="${fur}" ${L}/>
    <path d="M47 53 Q60 45 73 53 Q72 71 60 71 Q48 71 47 53 Z" fill="#f3e2c8" ${T}/>
    <path d="M53 53 Q60 49 67 53 Q66 60 60 61 Q54 60 53 53 Z" fill="${INK}"/><path d="M53 65 Q61 69 68 63" stroke="${INK}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    <circle cx="52" cy="21" r="2" fill="#f3e2c8"/><circle cx="60" cy="18" r="2" fill="#f3e2c8"/><circle cx="68" cy="21" r="2" fill="#f3e2c8"/>${SHADES(36)}`],
  goat: ['#e9e3d6', '#a79f8d', '#fffaf0', (fur, dark) => `
    <path d="M46 20 Q34 -8 16 6 Q6 20 20 30 Q28 30 26 22 Q20 14 28 14 Q36 16 40 28 Z M74 20 Q86 -8 104 6 Q114 20 100 30 Q92 30 94 22 Q100 14 92 14 Q84 16 80 28 Z" fill="#8b7355" ${L}/>
    <path d="M22 5 l5 8 M31 1 l1 9 M13 14 l9 3 M98 5 l-5 8 M89 1 l-1 9 M107 14 l-9 3" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M38 38 Q22 36 17 46 Q28 53 40 46 Z M82 38 Q98 36 103 46 Q92 53 80 46 Z" fill="${fur}" ${L}/>
    <path d="M38 34 Q40 14 60 14 Q80 14 82 34 L76 56 Q72 68 60 68 Q48 68 44 56 Z" fill="${fur}" ${L}/>
    <path d="M50 66 Q53 88 61 90 Q68 86 70 66 Z" fill="#fffaf0" ${L}/><path d="M57 70 v10 M63 70 v9" stroke="${dark}" stroke-width="2" stroke-linecap="round"/>
    <path d="M54 52 Q60 56 66 52 M60 55 v4 M52 62 Q61 65 69 59" stroke="${INK}" stroke-width="2.8" fill="none" stroke-linecap="round"/>
    <path d="M50 16 Q55 6 61 13 Q66 5 71 17 Q60 23 50 16 Z" fill="#fffaf0" ${T}/>${SHADES(36)}`],
};
const beast = (id) => {
  const [fur, dark, chest, head] = HEADS[id];
  return `<g transform="translate(0 16)"><path d="M34 164 L49 164 L46 182 Q38 188 31 182 Z M86 164 L71 164 L74 182 Q82 188 89 182 Z" fill="#ffd23f" ${L}/>${body(fur, dark, chest)}${head(fur, dark)}</g>`;
};

const POM = `<path d="M40 22 L35 7 L44 13 L50 4 L56 13 L65 7 L60 22 Z" fill="#c1121f" ${L}/><circle cx="50" cy="48" r="29" fill="#e63946" ${L}/><path d="M31 42 Q34 29 46 26" stroke="#ffb3b8" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M50 50 L66 34 Q76 46 70 60 Z" fill="#7a0c18" ${T}/><g fill="#ff8fa3"><circle cx="61" cy="46" r="3"/><circle cx="67" cy="50" r="3"/><circle cx="66" cy="42" r="2.6"/><circle cx="59" cy="52" r="2.2"/></g>`;

// id: [width, height, how tall it stands in metres, the drawing]
export const ART = {
  wolf: [120, 204, 7.6, beast('wolf')],
  deerman: [120, 204, 7.6, beast('deer')],
  goat: [120, 204, 7.6, beast('goat')],
  // head first in the snow, legs in the air
  crash: [110, 84, 3.4, `
    <path d="M46 52 L36 20 L28 14 L34 6 L46 14 L55 44 L64 12 L62 4 L74 2 L76 12 L68 54 Z" fill="#26233a" ${L}/>
    <path d="M22 62 Q28 40 55 44 Q84 40 90 62 Z" fill="#b00020" ${L}/>
    <path d="M4 82 Q10 62 28 66 Q36 54 52 62 Q70 52 80 66 Q98 60 106 82 Z" fill="#fff" ${L}/>
    <path d="M12 38 l-6 -5 M98 38 l7 -5 M18 26 l-3 -7 M92 24 l4 -7" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`],
  rodi: [100, 84, 2.9, POM],
  gold: [100, 84, 2.9, POM.replace(/#e63946|#c1121f/g, '#ffd23f')],
  // the power-ups, small enough for the bar on top of the run
  bat: [64, 64, 1, `<circle cx="32" cy="32" r="27" fill="#fff3c4" ${L}/><path d="M32 26 C24 16 12 16 5 24 C12 25 13 31 12 37 C18 32 24 35 26 42 L32 48 L38 42 C40 35 46 32 52 37 C51 31 52 25 59 24 C52 16 40 16 32 26 Z" fill="#5a1a86" ${L}/><path d="M27 25 L26 16 L32 21 L38 16 L37 25 Z" fill="#26233a" ${T}/>`],
  shade: [64, 64, 1, `<path d="M32 28 V54 C32 60 42 60 42 53" fill="none" ${L}/><path d="M4 32 C6 14 18 6 32 6 C46 6 58 14 60 32 C54 27 47 27 42 32 C38 27 27 27 22 32 C17 27 10 27 4 32 Z" fill="#e63946" ${L}/><path d="M22 32 C22 20 26 10 32 6 C38 10 42 20 42 32 C38 27 27 27 22 32 Z" fill="#fffaf0" ${T}/>`],
  eye: [64, 64, 1, `<circle cx="32" cy="34" r="26" fill="#1d4ed8" ${L}/><circle cx="32" cy="34" r="17" fill="#fffaf0"/><circle cx="32" cy="34" r="11" fill="#6ec3ff"/><circle cx="32" cy="34" r="5.5" fill="${INK}"/><circle cx="32" cy="6" r="4" fill="#ffd23f" ${T}/>`],
  magnet: [64, 64, 1, `<path d="M8 56 V30 C8 -2 56 -2 56 30 V56 H40 V30 C40 20 24 20 24 30 V56 Z" fill="#e63946" ${L}/><path d="M8 44 H24 V56 H8 Z M40 44 H56 V56 H40 Z" fill="#e4e8ef" ${L}/>`],
  mule: [64, 64, 1, `<path d="M18 26 C12 14 13 5 18 3 C24 6 26 14 26 22 M46 26 C52 14 51 5 46 3 C40 6 38 14 38 22" fill="#8a7466" ${L}/><path d="M18 24 C20 18 44 18 46 24 C48 36 44 46 42 54 C40 62 24 62 22 54 C20 46 16 36 18 24 Z" fill="#8a7466" ${L}/><path d="M22 47 C26 43 38 43 42 47 L41 55 C39 61 25 61 23 55 Z" fill="#efe3d2" ${T}/><circle cx="25" cy="33" r="3" fill="${INK}"/><circle cx="39" cy="33" r="3" fill="${INK}"/><circle cx="29" cy="52" r="1.6" fill="${INK}"/><circle cx="35" cy="52" r="1.6" fill="${INK}"/>`],
  cousin: [64, 64, 1, `<path d="M24 26 C14 22 10 14 10 4 M12 13 L4 10 M40 26 C50 22 54 14 54 4 M52 13 L60 10" fill="none" stroke="${INK}" stroke-width="8" stroke-linecap="round"/><path d="M24 26 C14 22 10 14 10 4 M12 13 L4 10 M40 26 C50 22 54 14 54 4 M52 13 L60 10" fill="none" stroke="#efe3c2" stroke-width="3.5" stroke-linecap="round"/><path d="M20 26 C22 20 42 20 44 26 C46 38 40 44 39 54 C38 60 26 60 25 54 C24 44 18 38 20 26 Z" fill="#7a5236" ${L}/><path d="M24 34 L31 37 L25 40 Z M40 34 L33 37 L39 40 Z" fill="#ff2d3f" ${T}/><path d="M26 52 L29 48 L32 52 L35 48 L38 52" fill="none" stroke="#fffaf0" stroke-width="2.5" stroke-linejoin="round"/>`],
};
export const FORMS = ['wolf', 'deerman', 'goat'];

export const svgText = (id) => { const [w, h, , d] = ART[id]; return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${d}</svg>`; };
export const artUrl = (id) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText(id))}`;
