// The Haven's scenery: what each room has in it, what's buried in the earth between them, and how
// deep in Athens' past a floor sits. Pixel props as flat rects (no glow, no gradients); the room
// itself (wall, floor, light) is CSS. Decoration only: nothing here takes a pointer.
import React from 'react';
import css from '../styles/SnowElysium.module.css';

// the deeper you dig under the city, the older it gets: thirty years a floor while the city is still
// the one we know, then the jumps grow. Fixed years, counted from 2027 (the user's choice)
const ERAS = [
  { id: 'modern', year: '2027', name: 'Σήμερα' },
  { id: 'nineties', year: '1997', name: 'Τα ’90s' },
  { id: 'sixties', year: '1967', name: 'Η Αθήνα της αντιπαροχής' },
  { id: 'interwar', year: '1937', name: 'Ο Μεσοπόλεμος' },
  { id: 'neoclassic', year: '1907', name: 'Η νεοκλασική Αθήνα' },
  { id: 'othonian', year: '1877', name: 'Η Αθήνα του Όθωνα και μετά' },
  { id: 'ottoman', year: '1800', name: 'Τουρκοκρατία' },
  { id: 'byzantine', year: '1200', name: 'Βυζάντιο' },
  { id: 'classical', year: '430 π.Χ.', name: 'Κλασική Αθήνα' },
  { id: 'deep', year: '1500 π.Χ.', name: 'Πριν από όλα' },
];
export const eraOf = (f) => ERAS[Math.max(0, Math.min(ERAS.length - 1, f))];

// [x, y, w, h, colour, animation?] on a 60 × 40 slot, the floor at y = 40
const W = '#6b4426'; const DW = '#4e311b'; const STEEL = '#8a8f94'; const DARK = '#22262b'; const GOLD = '#d4af37';
const BLUE = '#2e6da4'; const RED = '#b3261e'; const PAPER = '#efe9dc'; const GREEN = '#3d7a4f';
const SETS = {
  // the hatch: the pavement grate in the ceiling, Athens' snow falling through, a heap, two shovels
  hatch: [
    [20, 0, 20, 3, DARK], [21, 0, 2, 3, STEEL], [25, 0, 2, 3, STEEL], [29, 0, 2, 3, STEEL], [33, 0, 2, 3, STEEL], [37, 0, 2, 3, STEEL],
    [24, 6, 2, 2, '#fff', 'p_fall'], [31, 10, 2, 2, '#fff', 'p_fall'], [27, 15, 2, 2, '#fff', 'p_fall'], [34, 20, 2, 2, '#fff', 'p_fall'], [22, 24, 2, 2, '#fff', 'p_fall'],
    [16, 32, 32, 8, '#e9eef5'], [20, 28, 24, 4, '#f4f7fa'], [26, 25, 12, 3, '#fff'], [18, 37, 30, 1, '#c9d2df'],
    [6, 14, 2, 22, W], [4, 36, 6, 4, STEEL], [52, 12, 2, 24, W], [50, 36, 6, 4, STEEL], [3, 38, 2, 2, DARK],
  ],
  dorm: [
    [6, 8, 2, 32, W], [26, 8, 2, 32, W], [8, 14, 18, 3, PAPER], [12, 12, 14, 5, RED], [8, 11, 4, 3, '#fff'],
    [8, 32, 18, 3, PAPER], [12, 30, 14, 5, BLUE], [8, 29, 4, 3, '#fff'], [6, 17, 22, 1, DW], [6, 35, 22, 1, DW],
    [24, 20, 2, 1, DW], [24, 24, 2, 1, DW], [24, 28, 2, 1, DW],
    [36, 30, 10, 10, '#7a5233'], [37, 34, 8, 1, DW], [40, 26, 2, 4, '#333'], [38, 22, 6, 4, '#f2c14e'],
    [48, 6, 9, 12, '#e8d5a6'], [49, 7, 7, 6, BLUE], [49, 14, 5, 1, RED],
  ],
  power: [
    [4, 36, 40, 4, '#1c1c1c'], [6, 36, 4, 4, '#f2c200'], [14, 36, 4, 4, '#f2c200'], [22, 36, 4, 4, '#f2c200'], [30, 36, 4, 4, '#f2c200'], [38, 36, 4, 4, '#f2c200'],
    [6, 14, 34, 22, '#9aa0a6'], [8, 16, 14, 18, '#6d7277'], [24, 18, 14, 1, '#55595d'], [24, 22, 14, 1, '#55595d'], [24, 26, 14, 1, '#55595d'], [24, 30, 14, 1, '#55595d'],
    [10, 18, 8, 8, '#f4f1e8'], [13, 19, 1, 5, RED, 'tick'], [10, 29, 2, 2, '#4ade80', 'blink'], [14, 29, 2, 2, '#f2c200', 'blink2'],
    [34, 4, 4, 10, '#55595d'], [40, 30, 14, 2, '#1c1c1c'], [52, 12, 2, 20, '#1c1c1c'], [48, 4, 10, 9, '#d9d4c5'], [52, 6, 2, 5, '#f2c200'],
  ],
  water: [
    [0, 5, 60, 3, '#5f7f95'], [6, 10, 16, 30, '#86aecb'], [6, 18, 16, 2, '#5f7f95'], [6, 30, 16, 2, '#5f7f95'], [18, 13, 2, 23, '#243f52'], [18, 24, 2, 12, '#8fdcff', 'bob'],
    [28, 16, 14, 24, '#86aecb'], [28, 24, 14, 2, '#5f7f95'], [38, 19, 2, 18, '#243f52'], [38, 27, 2, 10, '#8fdcff', 'bob2'],
    [12, 8, 3, 2, '#5f7f95'], [34, 8, 3, 8, '#5f7f95'], [46, 22, 14, 3, '#5f7f95'], [48, 20, 8, 2, RED], [51, 17, 2, 8, RED], [52, 26, 1, 2, '#8fdcff', 'drip'],
  ],
  food: [
    [3, 26, 14, 14, '#3b3b3b'], [3, 24, 14, 2, '#111'], [5, 20, 3, 4, '#ff8a1f', 'flick'], [9, 18, 3, 6, '#ffcc00', 'flick2'], [13, 21, 3, 3, '#ff5a2a', 'flick'],
    [24, 26, 24, 3, '#fff'], [24, 26, 3, 3, BLUE], [30, 26, 3, 3, BLUE], [36, 26, 3, 3, BLUE], [42, 26, 3, 3, BLUE],
    [25, 29, 22, 3, '#fff'], [27, 29, 3, 3, BLUE], [33, 29, 3, 3, BLUE], [39, 29, 3, 3, BLUE], [27, 32, 2, 8, W], [43, 32, 2, 8, W],
    [19, 22, 2, 18, '#8b5a2b'], [19, 31, 6, 2, '#8b5a2b'], [23, 33, 2, 7, '#8b5a2b'], [51, 22, 2, 18, '#8b5a2b'], [47, 31, 6, 2, '#8b5a2b'], [47, 33, 2, 7, '#8b5a2b'],
    [30, 21, 4, 5, '#b5651d'], [31, 20, 2, 1, '#b5651d'], [38, 23, 2, 3, '#9b1b30'], [41, 25, 5, 1, PAPER],
    [0, 3, 60, 1, '#333'], [5, 4, 2, 2, '#ffd34d', 'blink'], [15, 4, 2, 2, '#ffd34d', 'blink2'], [25, 4, 2, 2, '#ffd34d', 'blink'], [35, 4, 2, 2, '#ffd34d', 'blink2'], [45, 4, 2, 2, '#ffd34d', 'blink'], [55, 4, 2, 2, '#ffd34d', 'blink2'],
  ],
  fuel: [
    [4, 22, 10, 18, '#2f6b3a'], [4, 26, 10, 1, '#1e4426'], [4, 34, 10, 1, '#1e4426'], [15, 22, 10, 18, '#2f6b3a'], [15, 26, 10, 1, '#1e4426'], [15, 34, 10, 1, '#1e4426'],
    [9, 4, 10, 18, '#a33a2a'], [9, 8, 10, 1, '#6e2419'], [9, 16, 10, 1, '#6e2419'],
    [36, 14, 10, 26, '#ddd7c7'], [36, 11, 10, 3, RED], [38, 17, 6, 4, '#111'], [39, 18, 4, 2, '#4ade80', 'blink'],
    [46, 20, 2, 12, '#111'], [46, 30, 6, 2, '#111'], [50, 26, 3, 5, '#333'], [26, 39, 8, 1, '#111'],
  ],
  machine: [
    [6, 34, 28, 6, '#4b5563'], [8, 37, 4, 3, '#111'], [26, 37, 4, 3, '#111'],
    [8, 12, 26, 22, '#e3e9ee'], [8, 12, 26, 2, '#9aa7b2'], [11, 15, 20, 17, '#c5cfd7'],
    [15, 22, 12, 2, '#4f6f8a', 'spin'], [20, 17, 2, 12, '#4f6f8a', 'spin'], [20, 22, 2, 2, '#222'],
    [34, 16, 10, 6, '#9aa7b2'], [46, 14, 2, 2, '#fff', 'flake'], [50, 18, 2, 2, '#fff', 'flake2'], [54, 12, 2, 2, '#fff', 'flake'],
    [40, 35, 18, 5, '#f4f7fa'], [44, 32, 10, 3, '#f4f7fa'],
  ],
  blood: [
    [4, 6, 18, 34, '#e8ecef'], [4, 22, 18, 1, '#b9c2c9'], [19, 25, 1, 8, '#8a949c'], [6, 8, 11, 12, '#2b3a44'],
    [7, 9, 3, 5, '#b3001b'], [11, 9, 3, 5, '#b3001b'], [7, 15, 3, 4, '#8a0014'], [11, 15, 3, 4, '#b3001b'],
    [36, 8, 1, 32, '#8a949c'], [33, 8, 7, 1, '#8a949c'], [33, 9, 4, 6, '#c8102e', 'bob'], [35, 15, 1, 14, '#c8102e'], [32, 39, 9, 1, '#8a949c'],
    [44, 30, 12, 2, W], [45, 32, 1, 8, W], [54, 32, 1, 8, W], [48, 25, 4, 2, GOLD], [49, 27, 2, 3, GOLD],
  ],
  storage: [
    [2, 6, 2, 34, W], [30, 6, 2, 34, W], [2, 16, 30, 2, '#8b5a2b'], [2, 28, 30, 2, '#8b5a2b'], [2, 38, 30, 2, '#8b5a2b'],
    [5, 10, 8, 6, '#c49a5a'], [15, 11, 6, 5, '#a8783e'], [23, 9, 6, 7, '#c49a5a'], [6, 22, 10, 6, '#a8783e'], [18, 23, 8, 5, '#d9b77a'],
    [36, 26, 14, 14, '#b07b3c'], [36, 32, 14, 2, '#7a5226'], [42, 26, 2, 14, '#7a5226'], [50, 30, 9, 10, '#c49a5a'], [38, 18, 10, 8, '#c49a5a'], [38, 21, 10, 1, '#8b5a2b'],
  ],
  nuclear: [
    [14, 6, 22, 34, '#5b6b5e'], [20, 12, 10, 20, '#18241b'], [22, 14, 2, 16, '#8af58a', 'blink'], [26, 14, 2, 16, '#8af58a', 'blink2'],
    [12, 36, 26, 4, '#111'], [14, 36, 4, 4, '#f2c200'], [22, 36, 4, 4, '#f2c200'], [30, 36, 4, 4, '#f2c200'],
    [36, 10, 20, 3, STEEL], [54, 10, 3, 30, STEEL], [42, 18, 9, 9, '#f2c200'], [45, 21, 3, 3, '#111'],
  ],
  magic: [
    [12, 37, 36, 1, GOLD], [8, 38, 44, 1, GOLD], [12, 39, 36, 1, GOLD],
    [20, 26, 20, 12, '#2a2a2a'], [18, 24, 24, 3, '#3a3a3a'], [20, 24, 20, 1, '#5ad1c4'], [21, 38, 2, 1, '#2a2a2a'], [37, 38, 2, 1, '#2a2a2a'],
    [24, 20, 2, 2, '#5ad1c4', 'rise'], [32, 18, 2, 2, '#5ad1c4', 'rise2'], [28, 15, 1, 1, '#5ad1c4', 'rise'],
    [6, 30, 2, 6, '#f1e7c8'], [6, 28, 2, 2, '#ffb02e', 'flick'], [52, 30, 2, 6, '#f1e7c8'], [52, 28, 2, 2, '#ffb02e', 'flick2'],
    [44, 10, 8, 6, '#7a2e2e', 'bob'], [45, 11, 6, 4, '#f1e7c8', 'bob'],
  ],
  library: [
    [3, 4, 24, 36, '#5e3a1f'], [5, 6, 20, 32, '#3b2413'], [5, 16, 20, 1, '#5e3a1f'], [5, 27, 20, 1, '#5e3a1f'],
    [5, 8, 2, 8, '#9b2335'], [7, 9, 3, 7, BLUE], [10, 8, 2, 8, GOLD], [12, 10, 3, 6, GREEN], [15, 8, 2, 8, '#c45b28'], [17, 9, 3, 7, '#e8d5a6'], [20, 8, 2, 8, BLUE], [22, 10, 3, 6, '#9b2335'],
    [5, 19, 3, 8, GREEN], [8, 20, 2, 7, '#e8d5a6'], [10, 19, 3, 8, '#9b2335'], [13, 21, 2, 6, BLUE], [15, 19, 3, 8, GOLD], [19, 20, 2, 7, '#c45b28'], [21, 19, 3, 8, GREEN],
    [5, 30, 2, 8, GOLD], [7, 31, 3, 7, '#9b2335'], [11, 30, 2, 8, BLUE], [13, 32, 3, 6, '#e8d5a6'], [17, 30, 3, 8, GREEN], [21, 31, 2, 7, '#c45b28'],
    [34, 20, 4, 20, '#7a2e2e'], [34, 28, 16, 12, '#7a2e2e'], [38, 27, 12, 4, '#8f3a3a'], [54, 12, 1, 28, '#333'], [51, 8, 7, 4, '#e8c46a'],
  ],
  security: [
    [6, 28, 40, 3, '#4a4f57'], [8, 31, 2, 9, '#4a4f57'], [42, 31, 2, 9, '#4a4f57'],
    [8, 10, 14, 12, DARK], [24, 10, 14, 12, DARK], [9, 11, 12, 9, '#3f6f5f', 'blink'], [25, 11, 12, 9, '#3f6f5f', 'blink2'],
    [9, 14, 12, 1, '#8fd1b9', 'scan'], [25, 17, 12, 1, '#8fd1b9', 'scan'], [14, 22, 2, 6, DARK], [30, 22, 2, 6, DARK],
    [16, 26, 14, 2, '#9aa0a6'], [48, 26, 8, 2, '#111'], [54, 16, 2, 12, '#111'], [51, 28, 2, 12, '#111'], [28, 2, 4, 3, RED, 'blink'],
  ],
  armory: [
    [4, 6, 32, 26, '#5e3a1f'], [8, 8, 2, 22, '#2b2b2b'], [14, 8, 2, 22, '#2b2b2b'], [20, 8, 2, 22, '#2b2b2b'],
    [7, 24, 4, 6, '#7a5226'], [13, 24, 4, 6, '#7a5226'], [19, 24, 4, 6, '#7a5226'],
    [26, 8, 1, 18, '#c9ccd1'], [30, 8, 1, 18, '#c9ccd1'], [24, 26, 5, 1, GOLD], [28, 26, 5, 1, GOLD],
    [40, 30, 16, 10, '#4b5a3a'], [44, 34, 8, 2, '#d9d2b5'], [44, 8, 10, 12, '#8a1c1c'], [48, 12, 2, 3, GOLD],
  ],
  machineshop: [
    [4, 4, 30, 18, '#b08a5a'], [8, 6, 2, 12, '#7a5226'], [6, 6, 6, 3, '#55595d'], [16, 6, 2, 14, '#9aa0a6'], [15, 5, 4, 3, '#9aa0a6'], [22, 8, 10, 5, '#c9ccd1'], [22, 8, 3, 8, '#7a5226'],
    [4, 26, 36, 3, '#7a5226'], [6, 29, 3, 11, '#7a5226'], [35, 29, 3, 11, '#7a5226'], [6, 34, 32, 2, '#5e3a1f'], [30, 22, 6, 4, '#3b5a7a'],
    [48, 10, 2, 30, '#55595d'], [44, 10, 10, 6, RED], [43, 37, 12, 3, '#3b3b3b'], [40, 24, 1, 1, '#ffcc00', 'flick'], [38, 22, 1, 1, '#ffcc00', 'flick2'],
  ],
  luxury: [
    [29, 0, 1, 6, GOLD], [22, 6, 16, 3, GOLD], [23, 9, 1, 3, '#fff6d5'], [27, 9, 1, 3, '#fff6d5'], [32, 9, 1, 3, '#fff6d5'], [36, 9, 1, 3, '#fff6d5'], [22, 4, 2, 2, '#fff6d5'], [36, 4, 2, 2, '#fff6d5'],
    [4, 8, 14, 12, GOLD], [5, 9, 12, 10, '#2f5a4a'], [7, 14, 8, 3, '#c89a4a'],
    [20, 20, 30, 7, '#8f2a3a'], [20, 26, 30, 10, '#7a1f2e'], [18, 24, 4, 12, '#6b1a28'], [48, 24, 4, 12, '#6b1a28'], [21, 36, 2, 4, GOLD], [47, 36, 2, 4, GOLD],
    [24, 22, 8, 5, '#a33a4a'], [38, 22, 8, 5, '#a33a4a'], [54, 24, 5, 8, GREEN], [54, 32, 5, 8, '#c45b28'],
  ],
  business: [
    [14, 22, 44, 3, '#5e3a1f'], [16, 25, 40, 15, '#8b5a2b'], [18, 28, 36, 8, '#a36b37'],
    [42, 14, 12, 8, '#3b3b3b'], [44, 15, 6, 3, '#4ade80', 'blink'], [24, 19, 4, 3, GOLD], [25, 18, 2, 1, GOLD],
    [2, 6, 12, 2, '#5e3a1f'], [2, 16, 12, 2, '#5e3a1f'], [3, 2, 3, 4, RED], [7, 3, 3, 3, BLUE], [10, 2, 3, 4, '#f2c200'], [3, 12, 3, 4, GREEN], [7, 13, 3, 3, '#d9b77a'], [10, 12, 3, 4, RED],
  ],
  lab: [
    [4, 26, 40, 3, '#e8ecef'], [4, 29, 40, 11, '#c9d2d8'], [24, 29, 1, 11, '#9aa7b2'],
    [8, 18, 4, 8, '#9af0dc'], [9, 14, 2, 4, '#d8e4e8'], [9, 11, 1, 1, '#9af0dc', 'rise'], [16, 20, 3, 6, '#ff8a5c'], [16, 16, 3, 4, '#d8e4e8'],
    [24, 22, 10, 4, '#9aa7b2'], [25, 18, 2, 4, '#4ade80'], [28, 18, 2, 4, '#ffcc00'], [31, 18, 2, 4, '#ff5a47'],
    [36, 16, 2, 10, '#3b3b3b'], [34, 24, 7, 2, '#3b3b3b'], [35, 14, 4, 3, '#55595d'],
    [46, 6, 12, 10, '#f4f4f3'], [48, 9, 8, 1, BLUE], [48, 12, 6, 1, RED],
  ],
  surgery: [
    [10, 28, 32, 3, '#d8e4e8'], [24, 31, 4, 9, '#9aa7b2'], [12, 26, 28, 2, '#7fb8a8'], [26, 0, 1, 10, '#9aa7b2'], [20, 10, 13, 3, '#e8ecef'],
    [46, 24, 10, 2, '#c9ccd1'], [50, 26, 1, 14, '#c9ccd1'], [46, 8, 12, 10, DARK], [47, 13, 10, 1, '#4ade80', 'scan'],
  ],
  cell: [
    [2, 4, 30, 2, '#2b2b2b'], [2, 38, 30, 2, '#2b2b2b'], [4, 6, 2, 32, '#3b3b3b'], [9, 6, 2, 32, '#3b3b3b'], [14, 6, 2, 32, '#3b3b3b'], [19, 6, 2, 32, '#3b3b3b'], [24, 6, 2, 32, '#3b3b3b'], [29, 6, 2, 32, '#3b3b3b'],
    [36, 32, 20, 3, '#6b6b6b'], [38, 30, 16, 3, '#4a4f57'], [37, 35, 1, 5, '#6b6b6b'], [54, 35, 1, 5, '#6b6b6b'], [44, 8, 1, 10, STEEL], [42, 18, 5, 2, STEEL],
  ],
  shrine: [
    [14, 24, 32, 3, '#b9b09a'], [16, 27, 28, 13, '#d9d2c2'], [22, 27, 16, 10, '#8a1c1c'],
    [24, 6, 12, 16, GOLD], [26, 8, 8, 12, '#2f4a6a'], [28, 9, 4, 4, GOLD], [29, 11, 2, 3, '#e0b48a'],
    [6, 22, 2, 18, GOLD], [4, 20, 6, 2, GOLD], [4, 16, 1, 4, '#f1e7c8'], [7, 15, 1, 5, '#f1e7c8'], [4, 14, 1, 2, '#ffb02e', 'flick'], [7, 13, 1, 2, '#ffb02e', 'flick2'],
    [52, 22, 2, 18, GOLD], [50, 20, 6, 2, GOLD], [50, 16, 1, 4, '#f1e7c8'], [53, 15, 1, 5, '#f1e7c8'], [50, 14, 1, 2, '#ffb02e', 'flick2'], [53, 13, 1, 2, '#ffb02e', 'flick'],
    [29, 0, 1, 4, GOLD], [27, 2, 5, 2, '#8a1c1c'],
  ],
};
const SET_OF = { watchmen: 'security', location: 'business', postern: 'security', holy: 'shrine', warding: 'shrine', furcus: 'shrine' };

const Rects = ({ list }) => list.map(([x, y, w, h, fill, a], i) => (
  <rect key={i} x={x} y={y} width={w} height={h} fill={fill} className={a ? css[`p_${a}`] : undefined} />
));

// one set of furniture per slot the room spans, so a merged room is fuller rather than stretched
export function RoomProps({ type, w = 1, on }) {
  const list = SETS[SET_OF[type] || type] || SETS.storage;
  return (
    <span className={`${css.props} ${on ? css.propsOn : ''}`} aria-hidden="true">
      {Array.from({ length: w }, (_, i) => (
        <svg key={i} viewBox="0 0 60 40" preserveAspectRatio="xMidYMax meet" shapeRendering="crispEdges"><Rects list={list} /></svg>
      ))}
    </span>
  );
}

// what's buried in the earth, by era, picked by the slot so it never moves
const FINDS = {
  nineties: [
    [[10, 10, 20, 12, '#2b2b2b'], [13, 13, 14, 5, '#d9d2c2'], [15, 14, 3, 3, '#2b2b2b'], [22, 14, 3, 3, '#2b2b2b']], // a cassette
    [[0, 12, 40, 5, '#4b4f55'], [8, 11, 3, 7, '#5f646b'], [28, 11, 3, 7, '#5f646b']],
  ],
  sixties: [
    [[17, 6, 6, 4, '#3a6a4a'], [16, 10, 8, 14, '#4a8a5a'], [18, 13, 2, 8, '#8fcf9f']], // a bottle
    [[12, 10, 16, 16, '#1a1a1a'], [18, 16, 4, 4, '#c0392b']], // a record
  ],
  interwar: [
    [[16, 12, 8, 8, '#b87333'], [18, 14, 4, 4, '#8a5426']], // a drachma
    [[0, 16, 40, 3, '#6d6f73'], [4, 19, 6, 3, '#5a3d26'], [18, 19, 6, 3, '#5a3d26'], [32, 19, 6, 3, '#5a3d26']], // a tram rail
  ],
  neoclassic: [
    [[17, 6, 6, 3, '#2b2b2b'], [16, 9, 8, 8, '#c9b27c'], [18, 17, 4, 8, '#2b2b2b']], // a gas lamp
    [[0, 16, 40, 3, '#6d6f73'], [4, 19, 6, 3, '#5a3d26'], [18, 19, 6, 3, '#5a3d26'], [32, 19, 6, 3, '#5a3d26']],
  ],
  othonian: [
    [[12, 8, 4, 14, '#6d6f73'], [24, 8, 4, 14, '#6d6f73'], [12, 20, 16, 4, '#6d6f73']], // a horseshoe
    [[14, 16, 4, 4, '#3b3b3b'], [20, 18, 4, 4, '#3b3b3b'], [17, 12, 4, 4, '#3b3b3b']], // musket balls
  ],
  modern: [
    [[0, 12, 40, 5, '#4b4f55'], [8, 11, 3, 7, '#5f646b'], [28, 11, 3, 7, '#5f646b']], // a water main
    [[6, 6, 28, 20, '#2d2f33'], [9, 9, 22, 14, '#1a1b1d'], [9, 20, 22, 1, '#6d6f73'], [12, 21, 2, 2, '#6d6f73'], [26, 21, 2, 2, '#6d6f73']], // the metro tunnel
  ],
  ottoman: [
    [[14, 10, 10, 12, '#9a5b34'], [16, 7, 6, 3, '#9a5b34'], [24, 12, 3, 6, '#9a5b34'], [15, 14, 8, 1, '#c9874f']], // a jug
    [[10, 18, 20, 4, '#7d6a52'], [12, 14, 16, 4, '#8f7b60'], [14, 10, 12, 4, '#7d6a52']], // old steps
  ],
  byzantine: [
    [[16, 12, 8, 8, GOLD], [18, 14, 4, 4, '#b8912a']], // a coin
    [[6, 14, 12, 5, '#a0522d'], [20, 14, 12, 5, '#a0522d'], [12, 20, 12, 5, '#a0522d'], [26, 20, 8, 5, '#a0522d']], // bricks
  ],
  classical: [
    [[6, 12, 28, 10, '#d8d2c2'], [10, 12, 2, 10, '#b9b09a'], [16, 12, 2, 10, '#b9b09a'], [22, 12, 2, 10, '#b9b09a'], [28, 12, 2, 10, '#b9b09a']], // a column drum
    [[16, 6, 6, 3, '#b5651d'], [14, 9, 10, 12, '#c1703a'], [16, 21, 6, 3, '#b5651d'], [17, 24, 4, 2, '#b5651d'], [15, 12, 8, 1, '#1c1c1c']], // an amphora
  ],
  deep: [
    [[12, 10, 12, 9, '#e6dfcf'], [14, 13, 3, 3, '#2a2522'], [19, 13, 3, 3, '#2a2522'], [14, 19, 8, 3, '#e6dfcf']], // a skull
    [[8, 16, 22, 2, '#e6dfcf'], [6, 14, 3, 6, '#e6dfcf'], [29, 14, 3, 6, '#e6dfcf']], // a bone
  ],
};
// what a tapped find says (same order as FINDS). A small secret: nothing hints that they answer
const FIND_NOTE = {
  nineties: ['Κασέτα με γραμμένο στο χέρι «Τα καλύτερα του ’93». Η ταινία έχει βγει.', 'Σωλήνας της ΕΥΔΑΠ. Στάζει από τότε που τον έβαλαν.'],
  sixties: ['Μπουκάλι γκαζόζας. Άδειο, δυστυχώς.', 'Δίσκος 45 στροφών, ραγισμένος ακριβώς στο ρεφρέν.'],
  interwar: ['Μια δραχμή. Τότε έπαιρνες δύο κουλούρια.', 'Ράγα από το παλιό τραμ. Η Αθήνα θάβει τις ράγες της.'],
  neoclassic: ['Φανός γκαζιού. Κάποιος τον άναβε κάθε σούρουπο με ένα κοντάρι.', 'Κι άλλη ράγα. Πόσα τραμ είχε αυτή η πόλη;'],
  othonian: ['Πέταλο από άλογο της αυλής του Όθωνα. Για γούρι.', 'Μολυβένιες σφαίρες. Καλύτερα να μείνουν εδώ.'],
  modern: ['Ο κεντρικός αγωγός. Αν τον τρυπήσεις, ξέρεις ποιος πληρώνει.', 'Τούνελ του μετρό. Όποτε σκάβουν, βρίσκουν κάτι αρχαίο και σταματάνε.'],
  ottoman: ['Πήλινη στάμνα. Μυρίζει ακόμα κρασί.', 'Σκαλιά προς ένα σπίτι που δεν υπάρχει πια.'],
  byzantine: ['Χρυσό νόμισμα. Όχι, δεν το κρατάς. Είναι του μουσείου.', 'Τούβλα από εκκλησάκι που ξαναχτίστηκε τρεις φορές.'],
  classical: ['Σφόνδυλος κίονα. Κάπου πάνω στον βράχο κάτι λείπει.', 'Αμφορέας. Λάδι από την Αττική, πριν από 2.400 χρόνια.'],
  deep: ['Κρανίο. Μην το ρωτήσεις τίποτα: μπορεί να απαντήσει.', 'Κόκαλο. Κάποιος το έθαψε για να το βρει αργότερα.'],
};

export function Earth({ f, x }) {
  const [note, setNote] = React.useState(false);
  const era = eraOf(f).id;
  const i = (f * 7 + x * 3) % FINDS[era].length;
  const list = FINDS[era][i];
  const show = (f * 5 + x * 11) % 3 !== 1; // not every patch has something in it
  return (
    <span className={`${css.earth} ${css[`e_${era}`]}`} aria-hidden="true">
      {show && <svg className={css.find} onClick={() => { setNote(true); setTimeout(() => setNote(false), 3600); }} viewBox="0 0 40 30" style={{ left: `${10 + ((f * 13 + x * 29) % 50)}%` }} shapeRendering="crispEdges"><Rects list={list} /></svg>}
      {note && <span className={css.findNote}>{FIND_NOTE[era][i]}</span>}
    </span>
  );
}

// ---- the sky over the street follows Athens' own clock (not the phone's): one clock for the
// sky, the floodlights, how busy the street is, and the residents' day ----
export const athensHour = (t = Date.now()) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Athens', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return Number(p.hour) + Number(p.minute) / 60;
};
// winter hours: day, dusk, night, the small hours (the floodlights off, the stone moonlit), dawn
export const skyOf = (h) => (h >= 8 && h < 16.5 ? 'day' : h >= 16.5 && h < 18 ? 'dusk' : h >= 7 && h < 8 ? 'dawn' : h >= 2 && h < 7 ? 'late' : 'night');
export function useAthensHour() {
  const [h, setH] = React.useState(athensHour);
  React.useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) setH(athensHour()); }, 60e3);
    return () => clearInterval(t);
  }, []);
  return h;
}

// flat colours per sky; bands = stepped stripes down to the horizon (no gradients). rockL = the lit
// face of the rock (floodlit warm at night), rock = its shadow side
const SKY = {
  day: { bands: ['#9fb2c6', '#adbfd0', '#bccbd8', '#c9d5df'], far: '#7d8a99', haze: '#a3b0be', rock: '#7f7a6e', rockL: '#a49d8c', crack: '#6b675f', wall: '#a89d86', joint: '#8f846e', snow: '#f4f7fa',
    stone: '#ece4d0', stoneD: '#cfc4aa', shade: '#8f8570', cella: '#b3a88c', far2: '#a1977c', pine: '#4a5a4a', win: null, stars: 0, moon: false, chapel: '#f4f1e8' },
  dusk: { bands: ['#1b2433', '#2c3a4f', '#4a5566', '#8a6a52', '#c98a52'], far: '#262d3a', haze: '#3e4757', rock: '#262a33', rockL: '#3b3d42', crack: '#1d2028', wall: '#5a4c44', joint: '#44393a', snow: '#e8dcd2',
    stone: '#f0d29a', stoneD: '#cfaa70', shade: '#6e5a36', cella: '#8d7547', far2: '#7a6640', pine: '#161a22', win: '#e8c46a', stars: 4, moon: true, chapel: '#f4e2b0' },
  night: { bands: ['#0f1626'], far: '#161d2b', haze: '#1f2838', rock: '#1d2536', rockL: '#4a4232', crack: '#161d2b', wall: '#5d5440', joint: '#3a3428', snow: '#e9eef5',
    stone: '#e6cd93', stoneD: '#c4a66a', shade: '#6e5a36', cella: '#8d7547', far2: '#7a6640', pine: '#121a24', win: '#e8c46a', stars: 12, moon: true, chapel: '#f4e2b0' },
  late: { bands: ['#0c1220'], far: '#121827', haze: '#1a2232', rock: '#1a2131', rockL: '#2a3140', crack: '#141a28', wall: '#353a44', joint: '#2a2e36', snow: '#c9d2df',
    stone: '#a8adb6', stoneD: '#878d98', shade: '#3c414c', cella: '#5c626e', far2: '#4c525c', pine: '#0f1520', win: '#d9b860', stars: 12, moon: true, chapel: '#c9cfd8' },
  dawn: { bands: ['#22304a', '#3e4f6c', '#6f7f96', '#c4a08a', '#e6b98a'], far: '#363e50', haze: '#56607a', rock: '#363b4a', rockL: '#5a5650', crack: '#2c3040', wall: '#6e6458', joint: '#56504a', snow: '#eadfe0',
    stone: '#e9d6b4', stoneD: '#c8b294', shade: '#6e6250', cella: '#9a8c70', far2: '#887a60', pine: '#20242e', win: '#e8c46a', stars: 2, moon: false, chapel: '#f4e8d4' },
};
const STARS = [[22, 12], [97, 8], [262, 10], [186, 14], [338, 16], [140, 22], [301, 26], [61, 30], [377, 6], [355, 40], [12, 44], [228, 34]];

// The Acropolis from Filopappou, the way Athens knows it: a high rock with sheer cliffs, its walls
// along the rim, the Odeon of Herodes Atticus' arches at the south-west foot; up top, west to east:
// Athena Nike on its bastion, the Propylaea, the Erechtheion, and the Parthenon in three-quarter
// view: the west front with its pediment, the long south side, roofless (the sky shows between the
// columns) and broken in the middle where the 1687 blast took it; the restorers' crane that never
// leaves, and the flag on the east point. Snow on every ledge, step and cornice tonight.
function Columns({ from, n, step, y, h, w = 1.6, skip = [], k }) {
  return Array.from({ length: n }, (_, i) => i).filter((i) => !skip.includes(i)).map((i) => (
    <g key={i}><rect x={from + i * step} y={y} width={w} height={h} fill={k.stone} /><rect x={from + i * step + w * 0.6} y={y} width={w * 0.4} height={h} fill={k.stoneD} /></g>
  ));
}
const Snow = ({ x, y, w, k }) => <rect x={x} y={y} width={w} height="1" fill={k.snow} />;
function Acropolis({ k, onCrane }) {
  return (
    <g>
      {/* the rock: the shadowed mass, then its lit face, the cracks, snow on the ledges */}
      <path d="M108 100 L122 92 L134 84 L142 76 L150 70 L160 64 L306 62 L311 68 L316 78 L322 88 L334 100 Z" fill={k.rock} />
      <path d="M150 70 L160 64 L306 62 L309 66 L300 70 L262 71 L230 69 L196 72 L170 71 Z" fill={k.rockL} />
      {[[176, 72, 9], [198, 73, 12], [222, 71, 15], [248, 72, 10], [276, 71, 14], [298, 71, 11], [312, 80, 8], [146, 80, 7]].map(([x, y, h]) => <rect key={`c${x}`} x={x} y={y} width="1" height={h} fill={k.crack} />)}
      {[[164, 76, 10], [188, 80, 12], [214, 78, 9], [240, 81, 14], [266, 79, 10], [292, 78, 9], [138, 86, 8], [306, 86, 8]].map(([x, y, w]) => <Snow key={`l${x}`} x={x} y={y} w={w} k={k} />)}
      {/* the walls along the rim, snow on top */}
      <rect x="160" y="62" width="146" height="5" fill={k.wall} />
      {[172, 188, 210, 236, 258, 282, 300].map((x) => <rect key={`w${x}`} x={x} y="62" width="1" height="5" fill={k.joint} />)}
      <Snow x={160} y={61} w={146} k={k} />
      {/* the Odeon of Herodes Atticus at the foot: the arcade wall, three rows of arches */}
      <rect x="116" y="78" width="30" height="16" fill={k.wall} /><Snow x={116} y={77} w={30} k={k} />
      {[0, 1, 2].map((row) => Array.from({ length: row === 0 ? 5 : 6 }, (_, i) => (
        <rect key={`o${row}${i}`} x={118 + i * 4.6 + (row === 0 ? 2.3 : 0)} y={80 + row * 5} width="2.4" height={row === 2 ? 4 : 3} fill={k.shade} />
      )))}
      {/* Athena Nike on her bastion */}
      <rect x="140" y="61" width="13" height="9" fill={k.wall} /><Snow x={140} y={60} w={13} k={k} />
      <rect x="143" y="55" width="7" height="5" fill={k.shade} /><Columns from={143.3} n={4} step={1.8} y={55} h={5} w={1} k={k} />
      <rect x="142" y="53" width="9" height="2" fill={k.stoneD} /><Snow x={142} y={52} w={9} k={k} />
      {/* the Propylaea: the gateway, a portico of six and its wings */}
      <rect x="155" y="51" width="22" height="10" fill={k.shade} /><Columns from={155.6} n={6} step={3.6} y={51} h={10} w={1.8} k={k} />
      <rect x="154" y="48" width="24" height="3" fill={k.stone} /><rect x="154" y="50" width="24" height="1" fill={k.stoneD} /><Snow x={154} y={47} w={24} k={k} />
      <rect x="150" y="55" width="5" height="6" fill={k.stoneD} /><rect x="177" y="55" width="5" height="6" fill={k.stoneD} />
      {/* the Erechtheion and the Caryatids' porch */}
      <rect x="186" y="50" width="16" height="11" fill={k.stoneD} /><rect x="185" y="48" width="18" height="2" fill={k.stone} /><Snow x={185} y={47} w={18} k={k} />
      <rect x="187" y="52" width="8" height="9" fill={k.shade} /><Columns from={187.4} n={3} step={2.6} y={52} h={9} w={1.4} k={k} />
      <rect x="202" y="55" width="7" height="6" fill={k.shade} />
      {[202.4, 204.2, 206, 207.8].map((x) => <rect key={`k${x}`} x={x} y="55" width="1" height="6" fill={k.stone} />)}
      <rect x="201.5" y="54" width="8" height="1" fill={k.stone} /><Snow x={201.5} y={53} w={8} k={k} />
      {/* the Parthenon: three steps, then the west front ... */}
      <rect x="210" y="60" width="90" height="2" fill={k.stoneD} /><rect x="211" y="58" width="88" height="2" fill={k.stone} />
      <Snow x={210} y={59} w={1} k={k} /><Snow x={211} y={57} w={88} k={k} />
      <rect x="213" y="44" width="25" height="14" fill={k.shade} />
      <Columns from={213.4} n={8} step={3.1} y={44} h={14} w={2} k={k} />
      <rect x="212" y="41" width="27" height="3" fill={k.stone} />
      {Array.from({ length: 9 }, (_, i) => <rect key={`t${i}`} x={213 + i * 3} y="42" width="1" height="1.5" fill={k.stoneD} />)}
      <path d="M211 41 L225.5 33 L240 41 Z" fill={k.stone} /><path d="M215 40 L225.5 34.4 L236 40 Z" fill={k.stoneD} />
      <path d="M211 41 L225.5 33 L226.5 33.6 L212.4 41 Z" fill={k.snow} /><path d="M225.5 33 L240 41 L238.6 41 L224.6 33.5 Z" fill={k.snow} />
      {/* ... and the long south side: roofless, the cella wall low behind, the middle blown out */}
      <rect x="239" y="51" width="20" height="7" fill={k.cella} /><rect x="274" y="51" width="22" height="7" fill={k.cella} />
      {[262, 265, 268, 271].map((x) => <rect key={`n${x}`} x={x} y="49" width="1" height="9" fill={k.far2} />)}
      <Columns from={239.4} n={16} step={3.5} y={44} h={14} w={1.6} skip={[6, 7, 8, 9]} k={k} />
      {[[260.4, 52], [263.9, 55], [267.4, 50], [270.9, 54]].map(([x, y]) => <rect key={`s${x}`} x={x} y={y} width="1.6" height={58 - y} fill={k.stoneD} />)}
      {[[260.4, 51], [267.4, 49]].map(([x, y]) => <Snow key={`ss${x}`} x={x} y={y} w={1.6} k={k} />)}
      <rect x="238" y="41" width="22" height="3" fill={k.stone} /><rect x="273" y="41" width="25" height="3" fill={k.stone} />
      <rect x="238" y="43" width="22" height="1" fill={k.stoneD} /><rect x="273" y="43" width="25" height="1" fill={k.stoneD} />
      <Snow x={238} y={40} w={22} k={k} /><Snow x={273} y={40} w={25} k={k} />
      {/* the crane: the restoration has outlived several governments (and it answers taps) */}
      <g onClick={onCrane}>
      <rect x="268" y="14" width="32" height="28" fill="transparent" />
      <rect x="286" y="20" width="1.4" height="21" fill="#d9a400" /><rect x="272" y="20" width="24" height="1.4" fill="#d9a400" />
      <rect x="293" y="21" width="3" height="2.4" fill="#8a7a50" /><rect x="275" y="21" width="0.6" height="9" fill="#8a8f94" /><rect x="274" y="30" width="3" height="1.4" fill="#8a8f94" />
      <Snow x={272} y={19} w={24} k={k} />
      </g>
      {/* the flag on the Belvedere, the east point */}
      <rect x="304" y="48" width="0.8" height="14" fill="#cfd6e4" />
      {[0, 1, 2, 3, 4].map((i) => <rect key={`f${i}`} x="304.8" y={48 + i} width="7" height="1" fill={i % 2 ? '#f4f7fa' : '#1f5fb0'} />)}
      <rect x="304.8" y="48" width="3" height="3" fill="#1f5fb0" /><rect x="305.8" y="48" width="1" height="3" fill="#f4f7fa" /><rect x="304.8" y="49" width="3" height="1" fill="#f4f7fa" />
      {/* cypresses and pines on the slopes below the walls */}
      {[[128, 80, 7], [134, 76, 9], [318, 82, 8], [326, 88, 7], [150, 82, 6]].map(([x, y, h]) => <rect key={`y${x}`} x={x} y={y} width="2" height={h} fill={k.pine} />)}
      {[[128, 79], [134, 75], [318, 81], [326, 87], [150, 81]].map(([x, y]) => <Snow key={`ys${x}`} x={x} y={y} w={2} k={k} />)}
    </g>
  );
}

// Lycabettus, to the left of the rock and further off, as it stands from Filopappou: a rounded, pine-dark hill with the white
// chapel of Agios Georgios on the top (its lamp lit after dark), snow on its crown
function Lycabettus({ k }) {
  return (
    <g>
      <path d="M92 72 L104 65 L114 58 L122 51 L128 46 L133 43 L141 43 L146 46 L152 51 L160 58 L170 65 L180 72 Z" fill={k.haze} />
      <path d="M128 46 L133 43 L141 43 L146 46 L142 47 L137 46 L132 47 Z" fill={k.snow} />
      {[[116, 58], [122, 53], [150, 53], [158, 59], [110, 64], [164, 64]].map(([x, y]) => <rect key={`p${x}`} x={x} y={y} width="2" height="2" fill={k.far} />)}
      <rect x="134" y="39" width="6" height="4" fill={k.chapel} /><rect x="136" y="37" width="2" height="2" fill={k.chapel} />
      {k.win && <rect x="136.6" y="40" width="0.8" height="1" fill={k.win} className={css.p_twinkle} />}
    </g>
  );
}

// Plaka at the foot of the rock: low roofs under snow, tiles showing at the eaves, a church dome,
// windows lit after dark
const PLAKA = [[146, 82, 12, 8], [158, 84, 10, 6], [168, 80, 14, 10], [182, 83, 10, 7], [192, 81, 12, 9], [204, 84, 9, 6], [213, 80, 13, 10],
  [226, 82, 11, 8], [237, 79, 14, 11], [251, 83, 10, 7], [261, 81, 12, 9], [273, 84, 9, 6], [282, 80, 14, 10], [296, 82, 12, 8], [308, 84, 10, 6], [318, 81, 13, 9]];
function Plaka({ k }) {
  return (
    <g>
      {PLAKA.map(([x, y, w, h], i) => (
        <g key={x}>
          <rect x={x} y={y} width={w} height={h} fill={k.far} />
          <rect x={x} y={y} width={w} height="1" fill={k.snow} />
          {i % 3 !== 0 && <rect x={x} y={y + 1} width={w} height="1" fill="#8a4a32" />}
          {k.win && (i * 7) % 3 !== 0 && <rect x={x + 3 + (i % 3) * 2} y={y + 3} width="2" height="2" fill={k.win} className={i % 4 === 0 ? css.p_twinkle : undefined} />}
        </g>
      ))}
      <rect x="244" y="76" width="6" height="3" fill={k.far} /><rect x="245" y="74" width="4" height="2" fill={k.far} /><rect x="246.5" y="72" width="1" height="2" fill={k.far} />
      <rect x="245" y="74" width="4" height="1" fill={k.snow} />
    </g>
  );
}

// the street over the Haven: the sky, Lycabettus, the Acropolis, Plaka; the block and kiosk sit on top
export function Skyline({ sky = 'night', onCrane }) {
  const k = SKY[sky] || SKY.night;
  const band = 64 / k.bands.length;
  return (
    <svg className={css.sky} viewBox="0 0 400 100" preserveAspectRatio="xMidYMax slice" shapeRendering="crispEdges" aria-hidden="true">
      {k.bands.map((c, i) => <rect key={c} x="0" y={i === 0 ? -100 : i * band} width="400" height={i === 0 ? 100 + band : band} fill={c} />)}
      {k.bands.length > 1 && <rect x="0" y="64" width="400" height="36" fill={k.bands[k.bands.length - 1]} />}
      {STARS.slice(0, k.stars).map(([x, y]) => <rect key={`${x}${y}`} x={x} y={y} width="1.5" height="1.5" fill="#cfd6e4" className={css.p_twinkle} />)}
      {/* a waning crescent, row by row, over the Erechtheion */}
      {k.moon && [[200, 18, 4], [198, 19, 3], [197, 20, 2], [196, 21, 2], [196, 22, 2], [196, 23, 2], [196, 24, 2], [197, 25, 2], [198, 26, 3], [200, 27, 4]].map(([x, y, w]) => <rect key={`m${y}`} x={x} y={y} width={w} height="1" fill="#e9e4d3" />)}
      <Lycabettus k={k} />
      <Acropolis k={k} onCrane={onCrane} />
      <Plaka k={k} />
      {/* the rest of Athens, far off, roofs white */}
      <path d="M0 100 L0 84 L18 84 L18 78 L40 78 L40 86 L60 86 L60 80 L84 80 L84 88 L110 88 L110 82 L140 82 L140 100 Z" fill={k.far} />
      <path d="M332 100 L332 86 L344 86 L344 80 L362 80 L362 88 L382 88 L382 82 L400 82 L400 100 Z" fill={k.far} />
      {[[0, 84, 18], [18, 78, 22], [40, 86, 20], [60, 80, 24], [84, 88, 26], [110, 82, 30], [332, 86, 12], [344, 80, 18], [362, 88, 20], [382, 82, 18]].map(([x, y, w]) => <rect key={`r${x}`} x={x} y={y} width={w} height="1" fill={k.snow} />)}
      {k.win && [[24, 81], [66, 83], [90, 90], [120, 85], [350, 83], [370, 91]].map(([x, y]) => <rect key={`w${x}`} x={x} y={y} width="3" height="2" fill={k.win} />)}
    </svg>
  );
}

export function Kiosk() {
  return (
    <svg viewBox="0 0 40 44" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="2" y="6" width="36" height="4" fill="#f4f7fa" /> {/* snow on the roof */}
      <rect x="4" y="10" width="32" height="4" fill="#2f6b3a" />
      {[4, 12, 20, 28].map((x) => <rect key={x} x={x} y="14" width="4" height="4" fill="#2f6b3a" />)}
      {[8, 16, 24, 32].map((x) => <rect key={x} x={x} y="14" width="4" height="4" fill="#f4f1e8" />)}
      <rect x="6" y="18" width="28" height="24" fill="#c9b27c" />
      <rect x="9" y="20" width="22" height="11" fill="#1f2a38" />
      {[[10, 21, '#c0392b'], [14, 22, '#2e6da4'], [18, 21, '#f2c200'], [22, 22, '#3d7a4f'], [26, 21, '#e8d5a6']].map(([x, y, c]) => <rect key={x} x={x} y={y} width="3" height="5" fill={c} />)}
      <rect x="9" y="27" width="22" height="2" fill="#5e3a1f" />
      <rect x="6" y="33" width="28" height="2" fill="#8f7a4c" />
      <rect x="2" y="30" width="5" height="12" fill="#2e6da4" /><rect x="3" y="31" width="3" height="3" fill="#f4f1e8" />
      <rect x="33" y="28" width="6" height="14" fill="#b3261e" /><rect x="34" y="30" width="4" height="4" fill="#f4f1e8" />
    </svg>
  );
}

// the block of flats the Haven hides under: a lit entrance (the gate), balconies, awnings, air-con
export function Block() {
  const bars = Array.from({ length: 40 }, (_, i) => i * 4);
  const wins = [[10, true], [44, false], [78, true], [112, false], [140, true]];
  return (
    <svg viewBox="0 0 160 100" preserveAspectRatio="xMinYMax meet" shapeRendering="crispEdges" aria-hidden="true">
      <rect width="160" height="100" fill="#a99d87" />
      {[[10, false], [44, true], [78, false], [112, true], [140, false]].map(([x, lit]) => (
        <g key={`u${x}`}>
          <rect x={x} y="2" width="18" height="20" fill={lit ? '#e8c46a' : '#262b35'} /><rect x={x + 8} y="2" width="2" height="20" fill="#5e5446" />
          {!lit && <><rect x={x - 3} y="2" width="3" height="20" fill="#3d6b4a" /><rect x={x + 18} y="2" width="3" height="20" fill="#3d6b4a" /></>}
        </g>
      ))}
      <rect y="22" width="160" height="1" fill="#2f2a24" />
      {bars.map((x) => <rect key={`u${x}`} x={x} y="22" width="1" height="5" fill="#2f2a24" />)}
      <rect y="27" width="160" height="3" fill="#cfc5b1" /><rect y="25" width="160" height="2" fill="#f4f7fa" />
      <g transform="translate(0 30)">
      <rect y="46" width="160" height="24" fill="#2f2a24" />
      {[0, 77, 154].map((x) => <rect key={x} x={x} y="46" width="6" height="24" fill="#a99d87" />)}
      <rect x="8" y="48" width="22" height="22" fill="#5e5446" /><rect x="10" y="50" width="18" height="20" fill="#e8c46a" /><rect x="18" y="50" width="1" height="20" fill="#5e5446" />
      <rect x="36" y="54" width="10" height="8" fill="#8a8f94" />{[56, 59].map((y) => <rect key={y} x="37" y={y} width="8" height="1" fill="#3b3b3b" />)}
      {wins.map(([x, lit]) => (
        <g key={x}>
          <rect x={x} y="8" width="18" height="24" fill={lit ? '#e8c46a' : '#262b35'} />
          <rect x={x + 8} y="8" width="2" height="24" fill="#5e5446" />
          {!lit && <><rect x={x - 3} y="8" width="3" height="24" fill="#3d6b4a" /><rect x={x + 18} y="8" width="3" height="24" fill="#3d6b4a" /></>}
        </g>
      ))}
      {[0, 4, 8, 12, 16, 20].map((i) => <rect key={`a${i}`} x={40 + i} y="3" width="2" height="6" fill="#3d7a4f" />)}
      {[2, 6, 10, 14, 18, 22].map((i) => <rect key={`b${i}`} x={40 + i} y="3" width="2" height="6" fill="#f4f1e8" />)}
      {[0, 4, 8, 12, 16, 20].map((i) => <rect key={`c${i}`} x={108 + i} y="3" width="2" height="6" fill="#c96a2b" />)}
      {[2, 6, 10, 14, 18, 22].map((i) => <rect key={`d${i}`} x={108 + i} y="3" width="2" height="6" fill="#f4f1e8" />)}
      <rect y="30" width="160" height="1" fill="#2f2a24" />
      {bars.map((x) => <rect key={x} x={x} y="30" width="1" height="8" fill="#2f2a24" />)}
      <rect x="66" y="27" width="10" height="7" fill="#e9e9e9" /><rect x="67" y="29" width="8" height="1" fill="#9aa0a6" /><rect x="67" y="31" width="8" height="1" fill="#9aa0a6" />
      <rect x="132" y="31" width="6" height="5" fill="#c45b28" /><rect x="131" y="26" width="8" height="5" fill="#3d7a4f" />
      <rect y="38" width="160" height="4" fill="#cfc5b1" /><rect y="36" width="160" height="2" fill="#f4f7fa" />
      <rect y="42" width="160" height="2" fill="#8a7f6b" />
      </g>
    </svg>
  );
}

// ---- the street in front: who passes depends on Athens' hour (busy by day, a lone taxi in the
// small hours). Each crosser rides a full-width lane moved with transform only ----
const TAXI = [ // the Athens yellow taxi, with its roof sign
  [0, 5, 30, 5, '#f2c200'], [7, 1, 15, 4, '#f2c200'], [8.5, 2, 5, 3, '#2a3a4a'], [15, 2, 6, 3, '#2a3a4a'], [12, 0, 6, 1, '#f4f1e8'],
  [0, 8, 30, 1, '#c99f00'], [4, 9, 5, 3, '#1a1a1a'], [21, 9, 5, 3, '#1a1a1a'], [29, 6, 1, 2, '#fff6c0'], [0, 6, 1, 2, '#c0392b'],
];
const MOPED = [ // a delivery moped, the box on the back
  [1, 10, 4, 4, '#1a1a1a'], [11, 10, 4, 4, '#1a1a1a'], [3, 8, 11, 3, '#8a2a2a'], [12, 5, 2, 4, '#5a5a5a'], [13, 4, 3, 1, '#5a5a5a'],
  [6, 4, 4, 5, '#2a2a34'], [7, 1, 3, 3, '#e8e8e8'], [9, 2, 1, 1, '#2a3a4a'], [0, 2, 6, 6, '#c0392b'], [1, 4, 4, 1, '#f4f1e8'],
];
const WALKER = [ // someone under an umbrella, coat collar up
  [0, 0, 10, 2, '#1a1a1a'], [1, -1, 8, 1, '#1a1a1a'], [5, 2, 0.8, 4, '#5a5a5a'], [3.5, 4, 3, 3, '#e8b48c'], [2.5, 7, 5, 7, '#4a3e34'],
  [3, 14, 1.6, 4, '#22262b'], [5.6, 14, 1.6, 4, '#22262b'],
];
const KOULOURI = [ // the koulouri cart, rings stacked, and its man
  [1, 8, 12, 4, '#8a5a32'], [2, 12, 3, 3, '#1a1a1a'], [9, 12, 3, 3, '#1a1a1a'], [2, 5, 3, 3, '#c88a4a'], [6, 5, 3, 3, '#c88a4a'], [4, 3, 3, 2, '#c88a4a'],
  [3, 6, 1, 1, '#8a5a32'], [7, 6, 1, 1, '#8a5a32'], [14, 3, 3, 3, '#e8b48c'], [13.5, 6, 4, 6, '#3a4a6a'], [14, 12, 1.4, 4, '#22262b'], [16, 12, 1.4, 4, '#22262b'], [13, 2, 5, 1, '#1a1a1a'],
];
const PASSERS = {
  taxi: { list: TAXI, w: 30, h: 12, cls: 'pv' }, moped: { list: MOPED, w: 16, h: 14, cls: 'pv' },
  walker: { list: WALKER, w: 10, h: 18, cls: 'pw' }, koulouri: { list: KOULOURI, w: 18, h: 16, cls: 'pw' },
};
// [who, seconds to cross, delay, leftward?]
const TRAFFIC = {
  day: [['taxi', 9, 0], ['moped', 7, -4, true], ['walker', 34, -10], ['walker', 40, -28, true], ['koulouri', 60, -20]],
  dawn: [['koulouri', 60, -5], ['taxi', 12, -6, true], ['walker', 44, -18]],
  dusk: [['taxi', 9, -2], ['moped', 7, -9, true], ['walker', 36, -14], ['taxi', 11, -20, true]],
  night: [['taxi', 10, -3], ['moped', 8, -12, true], ['walker', 42, -25]],
  late: [['taxi', 26, -7, true]],
};
export function StreetLife({ sky = 'night' }) {
  return (
    <span className={css.life} aria-hidden="true">
      {(TRAFFIC[sky] || TRAFFIC.night).map(([who, d, delay, left], i) => {
        const P = PASSERS[who];
        return (
          <span key={i} className={`${css.lane} ${left ? css.laneL : ''}`} style={{ '--d': `${d}s`, '--delay': `${delay}s` }}>
            <svg className={`${css.passer} ${css[P.cls]}`} viewBox={`0 -1 ${P.w} ${P.h + 1}`} style={{ width: P.w * 1.6, height: (P.h + 1) * 1.6 }} shapeRendering="crispEdges"><Rects list={P.list} /></svg>
          </span>
        );
      })}
    </span>
  );
}

// a stray cat asleep on the kiosk roof, the tail going now and then
export function KioskCat({ onPet }) {
  return (
    <svg className={css.cat} onClick={onPet} viewBox="0 0 10 6" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="2" y="3" width="6" height="3" fill="#2b2b2b" /><rect x="6" y="1" width="3" height="3" fill="#2b2b2b" />
      <rect x="6" y="0" width="1" height="1" fill="#2b2b2b" /><rect x="8" y="0" width="1" height="1" fill="#2b2b2b" /><rect x="7" y="2" width="1" height="1" fill="#d9c24a" />
      <rect x="0" y="4" width="2" height="1" fill="#2b2b2b" className={css.tail} />
    </svg>
  );
}

// ---- incidents: what the trouble looks like, by the room it broke out in (the engine's INC_KIND
// keys). Drawn over the furniture on a 60 × 40 slot; flat rects, stepped motion ----
const FLAME = (x, s = 1) => [
  [x, 40 - 9 * s, 4 * s, 9 * s, '#c0392b', 'fxFlick'], [x + 1 * s, 40 - 7 * s, 2 * s, 7 * s, '#ff8a1f', 'fxFlick2'], [x + 1.5 * s, 40 - 4 * s, 1 * s, 4 * s, '#ffd34d', 'fxFlick'],
];
const FX = {
  fire: [...FLAME(4), ...FLAME(14, 1.4), ...FLAME(27), ...FLAME(36, 1.6), ...FLAME(50, 1.2),
    [10, 18, 4, 4, '#4a4a4a', 'fxRise'], [30, 14, 5, 5, '#3a3a3a', 'fxRise2'], [46, 20, 4, 4, '#4a4a4a', 'fxRise']],
  flood: [[0, 31, 60, 9, '#2e6da4', 'fxTide'], [0, 30, 60, 1, '#8fdcff', 'fxTide'], [6, 31, 8, 1, '#cfefff', 'fxWave'], [34, 33, 10, 1, '#cfefff', 'fxWave2'],
    [12, 6, 1, 3, '#8fdcff', 'fxDrip'], [40, 6, 1, 3, '#8fdcff', 'fxDrip2'], [26, 6, 1, 3, '#8fdcff', 'fxDrip']],
  leak: [[0, 32, 60, 8, '#3f8a3a', 'fxTide'], [0, 31, 60, 1, '#9cff7a', 'fxTide'], [8, 33, 8, 1, '#c8ffb0', 'fxWave'], [38, 35, 9, 1, '#c8ffb0', 'fxWave2'],
    [16, 20, 3, 3, '#9cff7a', 'fxRise'], [42, 16, 2, 2, '#9cff7a', 'fxRise2'], [30, 22, 2, 2, '#9cff7a', 'fxRise']],
  sparks: [[14, 6, 2, 6, '#ffe14d', 'fxZap'], [12, 12, 2, 5, '#ffe14d', 'fxZap'], [14, 17, 2, 6, '#ffe14d', 'fxZap'],
    [42, 8, 2, 5, '#ffe14d', 'fxZap2'], [44, 13, 2, 6, '#ffe14d', 'fxZap2'], [42, 19, 2, 5, '#ffe14d', 'fxZap2'],
    [20, 26, 1, 1, '#ffffff', 'fxZap'], [24, 22, 1, 1, '#ffffff', 'fxZap2'], [36, 28, 1, 1, '#ffffff', 'fxZap'], [30, 34, 1, 1, '#ffe14d', 'fxZap2'], [8, 30, 1, 1, '#ffffff', 'fxZap2']],
  frost: [[0, 0, 60, 2, '#dff4ff'], [4, 2, 1, 5, '#dff4ff'], [11, 2, 1, 3, '#dff4ff'], [19, 2, 1, 6, '#dff4ff'], [30, 2, 1, 4, '#dff4ff'], [41, 2, 1, 7, '#dff4ff'], [52, 2, 1, 3, '#dff4ff'],
    [0, 37, 60, 3, '#cfe8f5'], [6, 18, 3, 1, '#ffffff', 'fxTwinkle'], [7, 17, 1, 3, '#ffffff', 'fxTwinkle'], [46, 24, 3, 1, '#ffffff', 'fxTwinkle2'], [47, 23, 1, 3, '#ffffff', 'fxTwinkle2'],
    [28, 12, 3, 1, '#ffffff', 'fxTwinkle2'], [29, 11, 1, 3, '#ffffff', 'fxTwinkle2']],
  smoke: [[8, 24, 6, 6, '#5a5a5a', 'fxRise'], [20, 20, 8, 8, '#4a4a4a', 'fxRise2'], [34, 22, 7, 7, '#5a5a5a', 'fxRise'], [46, 18, 6, 6, '#4a4a4a', 'fxRise2'],
    [26, 30, 3, 2, '#ff8a1f', 'fxZap'], [38, 33, 2, 2, '#ffd34d', 'fxZap2']],
  spell: [[14, 20, 2, 2, '#c88aff', 'fxRise'], [22, 14, 2, 2, '#5ad1c4', 'fxRise2'], [30, 22, 3, 3, '#c88aff', 'fxRise'], [40, 12, 2, 2, '#5ad1c4', 'fxRise2'],
    [48, 24, 2, 2, '#c88aff', 'fxRise'], [10, 30, 1, 1, '#ffffff', 'fxTwinkle'], [36, 30, 1, 1, '#ffffff', 'fxTwinkle2'], [26, 8, 1, 1, '#ffffff', 'fxTwinkle']],
  chaos: [[14, 18, 22, 14, '#b9ad97', 'fxShake'], [18, 14, 14, 6, '#cfc5b1', 'fxShake'], [12, 22, 4, 4, '#b9ad97', 'fxShake'], [34, 20, 4, 4, '#cfc5b1', 'fxShake'],
    [20, 10, 2, 2, '#ffe14d', 'fxTwinkle'], [30, 8, 2, 2, '#ffe14d', 'fxTwinkle2'], [38, 12, 2, 2, '#ffe14d', 'fxTwinkle'],
    [44, 8, 4, 3, '#f4f1e8', 'fxPaper'], [8, 10, 4, 3, '#f4f1e8', 'fxPaper2'], [50, 20, 4, 3, '#f4f1e8', 'fxPaper2']],
};
const FX_OF = {
  food: 'fire', fuel: 'fire', library: 'fire', armory: 'fire', shrine: 'fire',
  water: 'flood', nuclear: 'leak', power: 'sparks', machineshop: 'sparks', machine: 'frost', hatch: 'frost',
  lab: 'smoke', magic: 'spell', dorm: 'chaos', storage: 'chaos', luxury: 'chaos', surgery: 'chaos', business: 'chaos', blood: 'chaos',
};
export function IncidentFx({ type, w = 1 }) {
  const list = FX[FX_OF[type] || 'smoke'];
  return (
    <span className={css.fx} aria-hidden="true">
      {Array.from({ length: w }, (_, i) => (
        <svg key={i} viewBox="0 0 60 40" preserveAspectRatio="xMidYMax meet" shapeRendering="crispEdges">
          {list.map(([x, y, ww, h, fill, a], j) => <rect key={j} x={x} y={y} width={ww} height={h} fill={fill} className={a ? css[a] : undefined} />)}
        </svg>
      ))}
    </span>
  );
}

// ---- signature moves: now and then a resident does its own thing over its head (Scrooge's coins,
// Zeus' bolt, Medusa's gaze...). Flat rects in a 40x40 box whose head sits near y 30; [x, y, w, h,
// fill, animation, stagger, drift]. Heroes swing instead (CSS on the button, no overlay).
const r_ = (x, y, w, h, fill, a, i = 0, dx = 0) => [x, y, w, h, fill, a, i, dx];
const coin = (x, y, i) => [r_(x, y, 4, 4, '#ffcc00', 'sgUp', i), r_(x + 1, y + 1, 2, 2, '#a88600', 'sgUp', i)];
const note = (x, y, i) => [r_(x + 3, y, 1, 6, '#fff', 'sgUp', i), r_(x, y + 5, 4, 3, '#fff', 'sgUp', i), r_(x + 4, y, 2, 2, '#fff', 'sgUp', i)];
const bat = (x, y, i, dx) => [r_(x + 2, y + 1, 2, 2, '#141414', 'sgFly', i, dx), r_(x, y, 2, 2, '#141414', 'sgFly', i, dx), r_(x + 4, y, 2, 2, '#141414', 'sgFly', i, dx)];
const heart = (x, y, i) => [[x, y, 2, 2], [x + 3, y, 2, 2], [x, y + 1, 5, 2], [x + 1, y + 3, 3, 1], [x + 2, y + 4, 1, 1]].map(([a, b, w, h]) => r_(a, b, w, h, '#d0312d', 'sgUp', i));
const spark = (x, y, i, c) => [r_(x + 2, y, 1, 5, c, 'sgTwinkle', i), r_(x, y + 2, 5, 1, c, 'sgTwinkle', i)];
const eye = (x, y, i) => [r_(x, y, 5, 3, '#fff', 'sgTwinkle', i), r_(x + 2, y + 1, 1, 1, '#141414', 'sgTwinkle', i)];
const zed = (x, y, i) => [[x, y, 4, 1], [x + 2, y + 1, 1, 1], [x + 1, y + 2, 1, 1], [x, y + 3, 4, 1]].map(([a, b, w, h]) => r_(a, b, w, h, '#fff', 'sgUp', i));
const flake = (x, y, i) => [r_(x + 1, y, 1, 3, '#fff', 'sgFall', i), r_(x, y + 1, 3, 1, '#fff', 'sgFall', i)];
const leaf = (x, y, i, c) => [r_(x, y, 3, 2, c, 'sgFall', i), r_(x + 1, y + 2, 2, 1, c, 'sgFall', i)];
const SIG = {
  coins: [...coin(6, 24, 0), ...coin(16, 18, 1), ...coin(26, 24, 2), ...coin(11, 12, 3), ...coin(22, 10, 4)],
  bolt: [[22, 0, 3, 7], [19, 6, 6, 3], [19, 8, 3, 7], [16, 14, 6, 3], [16, 16, 3, 9]].map(([x, y, w, h]) => r_(x, y, w, h, '#fff', 'sgFlash'))
    .concat([r_(23, 1, 1, 5, '#ffcc00', 'sgFlash'), r_(12, 26, 16, 2, '#ffcc00', 'sgFlash', 1)]),
  gaze: [r_(0, 35, 15, 2, '#ffcc00', 'sgFlash'), r_(25, 35, 15, 2, '#ffcc00', 'sgFlash'), r_(2, 32, 11, 1, '#b8b8b8', 'sgFlash', 1), r_(27, 32, 11, 1, '#b8b8b8', 'sgFlash', 1)],
  notes: [...note(4, 18, 0), ...note(18, 10, 1), ...note(31, 18, 2)],
  fire: [r_(26, 36, 4, 4, '#ff6a00', 'sgFlick'), r_(30, 33, 5, 6, '#ffcc00', 'sgFlick', 1), r_(34, 35, 5, 5, '#ff6a00', 'sgFlick', 2), r_(29, 36, 3, 3, '#fff1a8', 'sgFlick', 1)],
  bats: [...bat(14, 24, 0, -16), ...bat(21, 21, 1, 12), ...bat(9, 29, 2, -9), ...bat(25, 28, 3, 16)],
  hearts: [...heart(5, 22, 0), ...heart(17, 15, 1), ...heart(29, 22, 2)],
  sparkle: [...spark(3, 20, 0, '#fff'), ...spark(31, 18, 1, '#ffcc00'), ...spark(17, 8, 2, '#fff'), ...spark(28, 31, 3, '#ffcc00'), ...spark(6, 32, 4, '#ffcc00')],
  eyes: [...eye(1, 22, 0), ...eye(34, 22, 1), ...eye(7, 12, 2), ...eye(28, 12, 3), ...eye(17, 5, 4), ...eye(0, 33, 5), ...eye(35, 33, 2)],
  zzz: [...zed(22, 24, 0), ...zed(27, 16, 1), ...zed(32, 8, 2)],
  snow: [...flake(4, 4, 0), ...flake(14, 0, 1), ...flake(24, 6, 2), ...flake(34, 2, 3), ...flake(9, 14, 4), ...flake(30, 14, 5)],
  leaves: [...leaf(5, 4, 0, '#5a8a3a'), ...leaf(17, 0, 1, '#8ab04a'), ...leaf(28, 6, 2, '#c8a040'), ...leaf(11, 14, 3, '#5a8a3a'), ...leaf(33, 15, 4, '#8ab04a')],
  halo: [[13, 21, 14, 1], [13, 25, 14, 1], [11, 22, 2, 3], [27, 22, 2, 3]].map(([x, y, w, h]) => r_(x, y, w, h, '#ffcc00', 'sgFlash')),
  wisp: [r_(8, 26, 4, 3, '#cfd3d8', 'sgUp', 0), r_(24, 22, 5, 3, '#cfd3d8', 'sgUp', 1), r_(15, 15, 4, 3, '#cfd3d8', 'sgUp', 2), r_(29, 30, 3, 2, '#cfd3d8', 'sgUp', 3)],
};
const SIG_OF = {
  scrooge: 'coins', midas: 'coins', ventrue: 'coins', ministry: 'coins', hermes: 'coins',
  zeus: 'bolt', impundulu: 'bolt', vrontisas: 'bolt', typhon: 'bolt',
  medusa: 'gaze', gorgons: 'gaze', gorgona: 'gaze', sphinx: 'gaze',
  orpheus: 'notes', siren: 'notes', apollo: 'notes', echo: 'notes', neraida: 'notes', toreador: 'notes', dionysus: 'notes', pan: 'notes', satyr: 'notes', koutsavlos: 'notes',
  aphrodite: 'hearts', eros: 'hearts', narcissus: 'hearts', lamia: 'hearts',
  argus: 'eyes', malkavian: 'eyes', tiresias: 'eyes', graeae: 'eyes', moirai: 'eyes',
  morpheus: 'zzz', hypnos: 'zzz', snowman: 'snow', santa: 'snow',
  demeter: 'leaves', persephone: 'leaves', nymph: 'leaves', firtree: 'leaves',
  salubri: 'halo', asclepius: 'halo',
  karagiozis: 'swing', hatziavatis: 'swing', veligekas: 'swing', ares: 'swing', minotaur: 'swing', athena: 'swing', poseidon: 'swing', werewolf: 'swing',
  krampus: 'swing', hunter: 'swing', inquisitor: 'swing', centaur: 'swing', nutcracker: 'swing', toysoldier: 'swing',
  hades: 'wisp', pandora: 'wisp', stoicheio: 'wisp', baboulas: 'wisp', mora: 'zzz', nemesis: 'gaze', eris: 'bolt', dhampir: 'bats', elf: 'sparkle', daedalus: 'sparkle',
};
const SIG_TAG = [['vampire', 'bats'], ['magic', 'sparkle'], ['magi', 'sparkle'], ['fey', 'sparkle'], ['cold', 'snow'], ['fire', 'fire'], ['sun', 'fire'],
  ['undead', 'wisp'], ['underworld', 'wisp'], ['holy', 'halo'], ['hero', 'swing'], ['giant', 'swing'], ['goblin', 'swing'], ['sweet', 'snow'], ['olympian', 'sparkle']]; // sweets: powdered sugar
export const sigOf = (c) => (c && (SIG_OF[c.id] || SIG_TAG.find(([t]) => c.tags?.includes(t))?.[1])) || null;

export function Signature({ kind }) {
  const list = SIG[kind];
  if (!list) return null;
  return (
    <svg className={css.sig} viewBox="0 0 40 40" shapeRendering="crispEdges" aria-hidden="true">
      {list.map(([x, y, w, h, fill, a, i, dx], j) => (
        <rect key={j} x={x} y={y} width={w} height={h} fill={fill} className={css[a]} style={{ '--i': i, '--dx': `${dx}px` }} />
      ))}
    </svg>
  );
}

// ---- one thing on the wall of every room, by era: the floor's year at a glance. [x, y, w, h,
// colour] on a 20 x 20 box, hung under the room's header
const tile = (x, y) => [[x + 3, y + 3, 3, 3, '#1f5a9a'], [x + 4, y + 1, 1, 2, '#1f5a9a'], [x + 4, y + 6, 1, 2, '#1f5a9a'], [x + 1, y + 4, 2, 1, '#1f5a9a'], [x + 6, y + 4, 2, 1, '#1f5a9a'], [x + 4, y + 4, 1, 1, '#b3261e']];
const ERA_PROP = {
  modern: [[1, 5, 18, 8, '#ececec'], [1, 12, 18, 1, '#bdbdbd'], [3, 10, 14, 1, '#9a9a9a'], [15, 6, 2, 1, '#4caf50'], [16, 13, 1, 6, '#d0d0d0']], // the split A/C
  nineties: [[6, 3, 8, 12, '#d8ccb0'], [5, 2, 10, 3, '#c9bc9e'], [8, 7, 1, 1, '#7a705c'], [10, 7, 1, 1, '#7a705c'], [12, 7, 1, 1, '#7a705c'], [8, 9, 1, 1, '#7a705c'],
    [10, 9, 1, 1, '#7a705c'], [12, 9, 1, 1, '#7a705c'], [8, 11, 1, 1, '#7a705c'], [10, 11, 1, 1, '#7a705c'], [12, 11, 1, 1, '#7a705c'],
    [9, 15, 1, 1, '#c9bc9e'], [10, 16, 1, 1, '#c9bc9e'], [9, 17, 1, 1, '#c9bc9e'], [10, 18, 1, 1, '#c9bc9e']], // the wall phone, curly cord
  sixties: [[1, 15, 18, 2, '#5a3a1f'], [4, 7, 12, 8, '#d9732b'], [5, 8, 6, 6, '#efe2c8'], [5, 10, 6, 1, '#b8a888'], [5, 12, 6, 1, '#b8a888'], [12, 9, 3, 3, '#efe2c8'],
    [6, 5, 8, 1, '#333'], [6, 5, 1, 2, '#333'], [13, 5, 1, 2, '#333']], // a transistor radio on a shelf
  interwar: [[1, 16, 18, 2, '#3b2a1c'], [4, 4, 12, 12, '#7a4a24'], [5, 3, 10, 1, '#7a4a24'], [6, 2, 8, 1, '#7a4a24'], [6, 5, 8, 6, '#cdb98f'], [8, 5, 1, 6, '#7a4a24'],
    [11, 5, 1, 6, '#7a4a24'], [6, 13, 2, 2, '#2a1a0e'], [12, 13, 2, 2, '#2a1a0e'], [9, 13, 2, 2, '#efe2c8']], // the cathedral radio
  neoclassic: [[3, 1, 14, 18, '#c9a227'], [5, 3, 10, 14, '#2c3a33'], [8, 5, 4, 4, '#d9b08c'], [6, 10, 8, 7, '#1d1d22'], [9, 10, 2, 2, '#efe9dc'], [3, 18, 14, 1, '#8a6d18']], // a gilt portrait
  othonian: [[9, 13, 2, 5, '#3a3a3a'], [6, 18, 8, 1, '#3a3a3a'], [6, 13, 8, 3, '#b87333'], [8, 5, 4, 8, '#dde6ea'], [9, 9, 2, 3, '#ffb000'], [10, 8, 1, 1, '#fff1a8']], // an oil lamp
  ottoman: [[1, 1, 18, 18, '#f2ede2'], ...tile(1, 1), ...tile(10, 1), ...tile(1, 10), ...tile(10, 10), [1, 10, 18, 1, '#7a8ca0'], [10, 1, 1, 18, '#7a8ca0']], // İznik tiles
  byzantine: [[2, 3, 12, 16, '#7a3f22'], [3, 4, 10, 14, '#d4af37'], [5, 5, 6, 5, '#f0d77a'], [6, 6, 4, 4, '#b98a62'], [5, 10, 6, 8, '#7a1f1f'], [5, 10, 6, 2, '#2f4a6a'],
    [17, 0, 1, 6, '#8a6d18'], [15, 6, 5, 3, '#b3261e'], [17, 5, 1, 1, '#ffcc00']], // an icon and its καντήλι
  classical: [[3, 1, 14, 18, '#0000001f'], [8, 3, 4, 3, '#c46a2b'], [6, 4, 1, 5, '#c46a2b'], [13, 4, 1, 5, '#c46a2b'], [6, 7, 8, 8, '#c46a2b'], [7, 15, 6, 2, '#c46a2b'],
    [6, 9, 8, 3, '#1a1a1a'], [7, 13, 1, 1, '#1a1a1a'], [9, 13, 1, 1, '#1a1a1a'], [11, 13, 1, 1, '#1a1a1a'], [8, 17, 4, 2, '#1a1a1a']], // a black-figure amphora in a niche
  deep: [[1, 16, 18, 3, '#8a7f6e'], [4, 13, 12, 3, '#cfc4ae'], [5, 6, 3, 7, '#cfc4ae'], [12, 6, 3, 7, '#cfc4ae'], [4, 4, 2, 3, '#cfc4ae'], [14, 4, 2, 3, '#cfc4ae'], [4, 15, 12, 1, '#a89c84']], // horns of consecration
};
export function EraProp({ era }) {
  const list = ERA_PROP[era];
  return list ? <svg className={css.eraProp} viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true"><Rects list={list} /></svg> : null;
}

// ---- snow over Athens, in the street itself: the weather sets the base, and the more snow the
// house makes, the harder it falls (that is the story: the city snows, the Haven gathers it) ----
const STREET_SNOW = { light: [18, 7, 12], calm: [26, 6, 20], heavy: [38, 5, 26], gusts: [34, 3.6, 70], storm: [54, 2.4, 120] };
export function StreetSnow({ kind = 'calm', boost = 0 }) {
  const [n0, d, wind] = STREET_SNOW[kind] || STREET_SNOW.calm;
  const n = n0 + Math.max(0, Math.min(30, Math.round(boost)));
  return (
    <span className={css.streetSnow} style={{ '--wind': `${wind}px` }} aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <i key={i} style={{ '--x': `${(i * 37 + (i % 7) * 11) % 100}%`, '--s': `${2 + (i % 3)}px`, '--d': `${d + (i % 5) * (d / 6)}s`, '--delay': `${-((i * 0.73) % (d * 1.6))}s` }} />
      ))}
    </span>
  );
}
