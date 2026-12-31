// src/components/snowSkiRun.js
//
// Κατάβαση στην Πάρνηθα, the run itself, with nothing drawn: three lanes, what stands in them, the
// jumps, the hits, the power-ups, the score and the sunlight coming down behind. snowSki3d.js draws it. The
// numbers that matter (speed, sun, stop, digit_gap, power, cousin, score) come from the server (back/services/snowSki.js), so the game can be made
// easier or harder there. The same seed is the same mountain, for ever: rows are made as you get near.
export const STEP = 1 / 120;
export const LANE = 2.6;            // metres between two lanes
export const YEAR = ['2', '0', '2', '7'];
const SIGHT = 230;                  // how far ahead the mountain exists
const SIDE_SPEED = 15;              // m/s from lane to lane
const JUMP = { secs: 0.72, high: 2.5 };
const RAMP = { secs: 1.5, high: 5.2 };
const DUCK_SECS = 0.7, DOWN_SECS = 0.9, SAFE_SECS = 1.8, SAVED_SECS = 1.2, WANT_SECS = 0.22;
export const FLY = 6.2;              // how high the bat flies
// how to get past each thing, and half its length down the slope
export const THINGS = {
  tree: ['block', 0.8], car: ['block', 2.2], rock: ['jump', 0.8], log: ['jump', 0.5], deer: ['jump', 0.7], branch: ['duck', 0.45], ramp: ['ramp', 1.3], claw: ['block', 0.9],
};
const CLEAR = { jump: 0.85, block: 3.4 }; // feet this high go over it
// gold: smash through everything; bat: fly; shade: the sun waits; eye: takes one hit; magnet: every ρόδι
// comes to you; mule: faster, double points, takes one hit
export const POWERS = ['gold', 'bat', 'shade', 'eye', 'magnet', 'mule'];

function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const speedNow = (info, t) => Math.min(info.speed.top, info.speed.start + info.speed.gain * t);
const speedAt = (info, y) => Math.min(info.speed.top, Math.sqrt(info.speed.start ** 2 + 2 * info.speed.gain * y));

// The scary cousin's stretch: nothing on it but the lanes he strikes, one or two at a time, never all three.
function lair(s, y, v) {
  const { info, gen } = s;
  const strikes = [];
  for (let i = 0; i < info.cousin.strikes; i++, y += info.cousin.gap * v) {
    const lanes = [-1, 0, 1].sort(() => gen.rnd() - 0.5);
    const hit = lanes.slice(0, i < 2 ? 1 : 2);
    for (const lane of hit) s.items.push({ type: 'claw', y, lane });
    for (let k = 1; k <= 3; k++) s.items.push({ type: 'rodi', y: y + k * 0.09 * v, lane: lanes[2], h: 0 });
    strikes.push({ y, lanes: hit });
  }
  const from = strikes[0].y - 1.6 * v, to = y - 0.4 * v;
  s.zones.push({ from, to, strikes });
  return to;
}

// Rows of things, a breath apart. Every row leaves a lane that is free, or can be jumped or ducked.
function grow(s) {
  const { info, gen } = s;
  const { rnd } = gen;
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  while (gen.y < s.y + SIGHT) {
    const v = speedAt(info, gen.y);
    const gap = v * (1.5 - 0.5 * Math.min(1, gen.y / 2200));
    const from = gen.y;
    let y = Math.max(from + gap, gen.clear);
    if (from > gen.cousin) {
      gen.y = lair(s, y + 1.2 * v, v);
      gen.cousin = gen.y + info.cousin.every;
      continue;
    }
    const slot = Math.ceil(from / info.digit_gap) * info.digit_gap || info.digit_gap;
    if (slot < y + 0.5 * v) { // a digit gets room to itself
      s.items.push({ type: 'digit', y: slot, lane: pick([-1, 0, 1]) });
      y = Math.max(y, slot + 0.75 * v);
    }
    const hard = Math.min(1, y / 1600);
    const add = (type, lane, more) => s.items.push({ type, y, lane, flip: rnd() < 0.5, ...more });
    const lanes = [-1, 0, 1].sort(() => rnd() - 0.5);
    const what = rnd();
    let open = lanes[0];
    let over = null; // the row's way through, when it has to be jumped
    if (what < 0.08 && y > 200) {
      add('ramp', open);
      add('tree', lanes[1]);
      if (rnd() < 0.6) add('rock', lanes[2]);
      gen.clear = y + 2.3 * v; // land first, then think
    } else if (what < 0.19 && y > 120) {
      add('deer', open, { from: rnd() < 0.5 ? 1 : -1 });
      open = lanes[1];
    } else {
      const full = rnd() < 0.12 + hard * 0.5;
      const two = full || rnd() < 0.5 + hard * 0.4;
      const wall = () => (rnd() < 0.2 && y > 160 ? 'car' : 'tree');
      const low = () => pick(['rock', 'log', 'branch']);
      add(rnd() < 0.7 ? wall() : low(), lanes[2]);
      if (two) add(rnd() < 0.6 ? wall() : low(), lanes[1]);
      if (full) { const type = low(); add(type, open); if (type !== 'branch') over = type; }
    }
    // ρόδια show the way
    if (y > gen.power && y - from > 0.9 * v) {
      if (!gen.bag.length) gen.bag = [...POWERS].sort(() => rnd() - 0.5);
      s.items.push({ type: gen.bag.pop(), y: from + (y - from) * 0.55, lane: open, h: 0 });
      gen.power = y + info.power.gap;
    } else if (rnd() < 0.62) {
      const span = over ? JUMP.secs * v : (y - from) * 0.42;
      const start = over ? y - span / 2 : from + (y - from) * 0.34;
      for (let i = 0; i < 5; i++) { const u = (i + 0.5) / 5; s.items.push({ type: 'rodi', y: start + span * u, lane: open, h: over ? JUMP.high * 4 * u * (1 - u) : 0 }); }
    }
    gen.y = y;
  }
  s.items.sort((a, b) => a.y - b.y);
}

// A deer crosses while you come, and is in its own lane when you get there.
export const itemX = (it, y) => it.lane * LANE + (it.from ? it.from * Math.max(0, it.y - y) * 0.16 : 0);

export function newRun(info) {
  const s = {
    info, items: [], zones: [], gen: { rnd: random(info.seed), y: 38, clear: 0, power: info.power.first, bag: [], cousin: info.cousin.first },
    t: 0, y: 0, v: info.speed.start, lane: 0, x: 0, h: 0, vy: 0, g: 0, air: false,
    duck: 0, down: 0, safe: 0, want: null, wantFor: 0, left: null,
    gold: 0, bat: 0, shade: 0, eye: false, magnet: 0, mule: 0, zone: null,
    score: 0, chain: 0, best: 0, calm: 0, // the combo: things done in a row, the longest, and how long it still holds
    sun: info.sun.start, taken: 0, hits: 0, rodia: 0, beat: false, over: false,
  };
  grow(s);
  return s;
}

function leap(s, { secs, high }) {
  s.g = (8 * high) / secs ** 2;
  s.vy = (s.g * secs) / 2;
  s.air = true;
  s.duck = 0;
}

// left | right | jump | duck, whenever the player says so. What cannot be done yet waits a moment.
export function act(s, move) {
  if (s.over) return null;
  if (move === 'left' || move === 'right') {
    const lane = Math.max(-1, Math.min(1, s.lane + (move === 'left' ? -1 : 1)));
    if (lane === s.lane) return null;
    s.left = { lane: s.lane, t: s.t };
    s.lane = lane;
    return 'lane';
  }
  if (s.bat > 0) return null;
  if (s.down > 0 || (move === 'jump' && s.air)) { s.want = move; s.wantFor = WANT_SECS; return null; }
  if (move === 'jump') { leap(s, JUMP); return 'jump'; }
  if (s.air) { s.vy = Math.min(s.vy, -24); s.want = 'duck'; s.wantFor = 0.5; } else s.duck = DUCK_SECS; // in the air: down at once
  return 'duck';
}

// The multiplier: one more for every `every` things in a row, up to `top`; the mule doubles it.
export const times = (s) => Math.min(s.info.score.top, 1 + Math.floor(s.chain / s.info.score.every)) * (s.mule > 0 ? 2 : 1);
function scored(s, points, links) {
  s.chain += links;
  s.best = Math.max(s.best, s.chain);
  s.calm = s.info.score.hold;
  s.score += points * times(s);
}

function take(s, it, ev) {
  const { info } = s;
  it.gone = true;
  if (it.type === 'rodi') {
    s.rodia += 1;
    s.sun = Math.min(info.sun.max, s.sun + info.sun.rodi);
    scored(s, info.score.rodi, 1);
    ev.push('rodi');
  } else if (it.type === 'digit') {
    if (s.taken >= YEAR.length) return;
    s.taken += 1;
    scored(s, info.score.digit, 5);
    ev.push(s.taken === YEAR.length ? 'year' : 'digit');
  } else {
    if (it.type === 'eye') s.eye = true; else s[it.type] = info.power[it.type];
    if (it.type === 'bat') { // a road of ρόδια in the sky
      s.air = true; s.vy = 0; s.duck = 0; s.want = null;
      const far = info.power.bat * (s.v + info.speed.gold) - 14;
      for (let i = 0, y = s.y + 14; y < s.y + far; i++, y += 4.2) s.items.push({ type: 'rodi', y, lane: [0, 1, 0, -1][Math.floor(i / 5) % 4], h: FLY });
      s.items.sort((a, b) => a.y - b.y);
    }
    scored(s, info.score.power, 3);
    ev.push(it.type);
  }
}

// One STEP of time. Returns what happened, usually nothing.
export function step(s) {
  if (s.over) return [];
  const { info } = s;
  const dt = STEP;
  const ev = [];
  s.t += dt;
  for (const k of ['duck', 'safe', 'wantFor']) s[k] = Math.max(0, s[k] - dt);
  for (const k of ['gold', 'bat', 'shade', 'magnet', 'mule']) if (s[k] > 0) { s[k] = Math.max(0, s[k] - dt); if (!s[k]) { ev.push(`${k}-off`); if (k === 'bat') { s.vy = 0; s.g = 30; s.safe = SAVED_SECS + 0.4; } } }
  if (s.chain) { s.calm -= dt; if (s.calm <= 0) { s.chain = Math.max(0, s.chain - info.score.every); s.calm = info.score.hold; } }
  if (s.down > 0) { s.down = Math.max(0, s.down - dt); if (!s.down) s.safe = SAFE_SECS - DOWN_SECS; }
  // out of the gate from almost nothing: he pushes off
  s.v = Math.min(1, 0.15 + s.t * 1.1) * (speedNow(info, s.t) + (s.gold > 0 || s.bat > 0 || s.mule > 0 ? info.speed.gold : 0)) * (s.down > 0 ? 0.35 : 1);
  s.y += s.v * dt;
  s.score += s.v * dt * info.score.metre * times(s);
  const side = s.lane * LANE - s.x;
  s.x += Math.max(-SIDE_SPEED * dt, Math.min(SIDE_SPEED * dt, side));
  if (s.bat > 0) s.h += (FLY - s.h) * Math.min(1, dt * 7);
  else if (s.air) {
    s.vy -= s.g * dt;
    s.h += s.vy * dt;
    if (s.h <= 0 && s.vy < 0) { s.h = 0; s.air = false; ev.push('land'); }
  }
  if (s.want && s.wantFor > 0 && !s.air && !s.down) { const e = act(s, s.want); if (e) { ev.push(e); s.want = null; } }

  const sun = (info.sun.rest - info.sun.tire * s.t) * dt;
  s.sun = Math.min(info.sun.max, s.sun + (s.shade > 0 ? Math.max(0, sun) : sun));

  while (s.zones.length && s.zones[0].to < s.y) { s.zones.shift(); scored(s, info.score.cousin, 5); ev.push('escaped'); }
  if (s.zones.length && s.zones[0].from <= s.y && s.zone !== s.zones[0]) { [s.zone] = s.zones; ev.push('cousin'); }
  if (!s.zones.length || s.zones[0].from > s.y) s.zone = null;

  while (s.items.length && s.items[0].y < s.y - 14) s.items.shift();
  for (const it of [...s.items]) { // a copy: taking a bat adds more
    if (it.y > s.y + 3) break;
    if (it.gone) continue;
    const off = Math.abs(itemX(it, s.y) - s.x), near = Math.abs(it.y - s.y);
    if (!THINGS[it.type]) {
      const pulled = it.type === 'rodi' && s.magnet > 0;
      if (near <= 0.9 && (pulled || (off <= 1.15 && Math.abs((it.h || 0) - s.h) <= 1.7))) take(s, it, ev);
      continue;
    }
    if (!it.past && it.y <= s.y && it.type !== 'ramp' && !s.down && !s.bat) { // behind you: how close was that?
      it.past = true;
      if (s.left && s.left.lane === it.lane && s.t - s.left.t < info.score.close) { scored(s, info.score.shave, 2); ev.push('shave'); }
      else if (off <= 1.15 && !s.safe) scored(s, info.score.over, 1);
    }
    if (off > 1.15) continue;
    const [how, deep] = THINGS[it.type];
    if (near > deep) continue;
    if (how === 'ramp') { if (!s.air && !s.down) { leap(s, RAMP); scored(s, info.score.over, 2); ev.push('ramp'); } continue; }
    if (how === 'duck' ? s.duck > 0 : s.h > CLEAR[how]) continue;
    if (s.bat > 0) continue;
    if (s.gold > 0) { it.gone = true; scored(s, info.score.shave, 2); ev.push('smash'); continue; }
    if (s.down > 0 || s.safe > 0) continue;
    it.gone = true;
    if (s.mule > 0 || s.eye) { // something else takes it
      if (s.mule > 0) { s.mule = 0; ev.push('mule-off'); } else { s.eye = false; ev.push('crack'); }
      s.safe = SAVED_SECS;
      continue;
    }
    s.chain = 0;
    s.hits += 1;
    s.down = DOWN_SECS; s.duck = 0; s.want = null;
    if (!s.shade) s.sun -= info.sun.hit;
    ev.push('hit');
  }
  if (!s.beat && Math.floor(s.y) > info.stop) { s.beat = true; scored(s, info.score.rival, 5); ev.push('beat'); }
  if (s.sun <= 0) { s.sun = 0; s.over = true; ev.push('over'); return ev; }
  if (s.gen.y < s.y + SIGHT - 30) grow(s);
  return ev;
}

// what the digit ahead reads: always the next one missing
export const digitNow = (s) => YEAR[Math.min(s.taken, YEAR.length - 1)];
export const report = (s) => ({ m: Math.floor(s.y), gates: s.taken, score: Math.floor(s.score), rodia: s.rodia, combo: s.best });
