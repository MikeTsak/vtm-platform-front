// Run from back/: npx vitest run ../front/src/components/snowSkiRun.test.js --root ..
// The mountain can always be passed, the sun always wins in the end, somebody who does nothing is caught
// soon, and no run is one the server would refuse. Uses the server's own numbers.
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { newRun, step, act, report, itemX, times, THINGS, LANE } from './snowSkiRun';

const ski = createRequire(import.meta.url)('../../../back/services/snowSki.js');
const info = (seed, sun = ski.SUN) => ({ seed, speed: ski.SPEED, sun, stop: ski.STOP, digit_gap: ski.DIGIT_GAP, power: ski.POWER, cousin: ski.COUSIN, score: ski.SCORE });
const ENDLESS = { ...ski.SUN, tire: 0, hit: 0 };

// Looks at the next two rows, picks the easiest lane, jumps and ducks in time.
export function bot(s) {
  const ahead = s.items.filter((it) => THINGS[it.type] && !it.gone && it.y > s.y - 2.3 && it.y < s.y + 45);
  const next = ahead.find((it) => it.y > s.y + 0.5);
  if (!next) return null;
  const cost = (lane, y) => ahead.filter((it) => Math.abs(it.y - y) < 0.5 && it.lane === lane).reduce((n, it) => n + { block: 100, jump: 4, duck: 4, ramp: 0 }[THINGS[it.type][0]], 0);
  const beside = (lane) => ahead.some((it) => THINGS[it.type][0] === 'block' && it.lane === lane && it.y < s.y + 3 && s.h < 3.4);
  const best = [-1, 0, 1].sort((a, b) => cost(a, next.y) + Math.abs(a - s.lane) - cost(b, next.y) - Math.abs(b - s.lane))[0];
  if (best !== s.lane) { const to = s.lane + Math.sign(best - s.lane); return beside(to) ? null : best < s.lane ? 'left' : 'right'; }
  const mine = ahead.find((it) => it.y > s.y && it.lane === s.lane);
  if (!mine) return null;
  const secs = (mine.y - s.y) / s.v, how = THINGS[mine.type][0];
  if (how === 'jump' && secs < 0.3 && !s.air) return 'jump';
  if (how === 'duck' && secs < 0.3 && !s.duck) return 'duck';
  return null;
}
const play = (i, mind, until = Infinity) => {
  const s = newRun(i);
  for (let n = 0; !s.over && s.y < until; n++) {
    const move = n % 6 === 0 && mind(s);
    if (move) act(s, move);
    const y = s.y;
    step(s);
    assert.ok(s.y - y <= (ski.SPEED.top + ski.SPEED.gold) / 120 + 1e-9);
  }
  return s;
};

test('the same mountain for the same day, however it is skied', () => {
  const rows = (mind) => { const s = newRun(info(5, ENDLESS)); const all = new Set(); for (let n = 0; n < 6000 && !s.over; n++) { const m = mind(s); if (m) act(s, m); step(s); s.items.forEach((it) => it.y < 500 && all.add(`${it.type}${it.lane}@${it.y.toFixed(3)}`)); } return [...all].sort().join(); };
  assert.equal(rows(bot), rows(() => null));
  assert.notEqual(newRun(info(5)).items[3].y, newRun(info(6)).items[3].y);
});

test('every mountain can be passed without a scratch, for 5 km', () => {
  const seeds = [ski.seedFor('2027-01-01'), ...Array.from({ length: 24 }, (_, i) => 1000 + i)];
  // without power-ups first: an eye or a mule would hide a place nobody can pass
  const hits = seeds.flatMap((seed) => [{ power: { ...ski.POWER, first: Infinity } }, {}].map((o) => play({ ...info(seed, ENDLESS), ...o }, bot, 5000).hits));
  assert.ok(hits.every((h) => h === 0), `hits: ${hits.join()}`);
});

test('the sun wins in the end, and the server believes every run', () => {
  for (const seed of [ski.seedFor('2027-01-01'), 1, 2, 3]) {
    const s = play(info(seed), bot);
    const r = report(s);
    const j = ski.judge(r, s.t * 1000);
    assert.ok(s.over && s.t < ski.RUN_MAX_MS / 1000 / 2, `${s.t}`);
    assert.ok(j && j.m === r.m && j.beat === s.beat, JSON.stringify(r));
    assert.ok(r.m > ski.STOP && s.taken >= 3, JSON.stringify(r));
  }
});

test('doing nothing gets you caught well before him', () => {
  for (let i = 0; i < 20; i++) { const s = play(info(2000 + i), () => null); assert.ok(s.y < 900, `${s.y}`); }
});

test('a jump clears a rock, a duck passes under a branch, a hit costs sunlight', () => {
  const one = (type, move) => {
    const s = newRun(info(1)); s.items = [{ type, lane: 0, y: 12 }]; s.gen.y = 1e9;
    while (s.y < 20) { if (move && s.y > 7.5 && s.y < 7.7) act(s, move); step(s); }
    return s;
  };
  assert.equal(one('rock', 'jump').hits, 0); assert.equal(one('rock').hits, 1); assert.equal(one('tree', 'jump').hits, 1);
  assert.equal(one('branch', 'duck').hits, 0); assert.equal(one('branch', 'jump').hits, 1);
  assert.ok(one('rock').sun < ski.SUN.start - ski.SUN.hit + 5);
  assert.equal(itemX({ type: 'deer', lane: 1, from: -1, y: 10 }, 10), LANE);
});

test('two falls close together end the run; one, shaken off, does not', () => {
  const fall = (gap) => { const s = newRun(info(1)); s.items = [{ type: 'tree', lane: 0, y: 20 }]; s.gen.y = 1e9; while (!s.hits) step(s); const t = s.t; while (!s.over && s.t < t + gap) step(s); if (!s.over) { s.items = [{ type: 'tree', lane: 0, y: s.y + 1 }]; for (let i = 0; i < 60 && !s.over; i++) step(s); } return s; };
  for (const gap of [2, 4, 8]) { const s = fall(gap); assert.ok(s.over && s.hits === 2, `after ${gap} s`); }
  const s = fall(16); assert.ok(!s.over && s.hits === 2);
});

test('every power-up does what the menu says', () => {
  const at = (items, secs, mind) => { const s = newRun(info(1)); s.items = items; s.gen.y = 1e9; const ev = []; while (s.t < secs) { const m = mind?.(s); if (m) act(s, m); ev.push(...step(s)); } return { s, ev }; };
  const tree = (y) => ({ type: 'tree', lane: 0, y });
  const eye = at([{ type: 'eye', lane: 0, y: 8 }, tree(20), tree(60)], 5);
  assert.ok(eye.ev.includes('crack') && eye.s.hits === 1 && !eye.s.eye);
  const mule = at([{ type: 'mule', lane: 0, y: 8 }, tree(30)], 3);
  assert.ok(mule.ev.includes('mule-off') && mule.s.hits === 0);
  const gold = at([{ type: 'gold', lane: 0, y: 8 }, tree(20), tree(40)], 3);
  assert.ok(gold.ev.filter((e) => e === 'smash').length === 2 && gold.s.hits === 0);
  const bat = at([{ type: 'bat', lane: 0, y: 8 }, tree(20), tree(60), tree(100)], 7, (s) => (s.t % 1 < 0.01 ? 'jump' : null));
  assert.ok(bat.s.hits === 0 && bat.s.rodia >= 5 && bat.s.h === 0 && !bat.s.air, JSON.stringify([bat.s.hits, bat.s.rodia, bat.s.h]));
  const far = [-1, 1].map((lane) => ({ type: 'rodi', lane, y: 20, h: 0 }));
  assert.equal(at([{ type: 'magnet', lane: 0, y: 8 }, ...far.map((x) => ({ ...x }))], 2).s.rodia, 2);
  assert.equal(at(far.map((x) => ({ ...x })), 2).s.rodia, 0);
  const shade = at([{ type: 'shade', lane: 0, y: 8 }, tree(20)], 2.2);
  assert.ok(shade.s.hits === 1 && shade.s.sun >= ski.SUN.start);
});

test('a combo grows, doubles on the mule, loosens with time and ends with a hit', () => {
  const s = newRun(info(1)); s.items = []; s.gen.y = 1e9;
  s.chain = ski.SCORE.every * 2; s.calm = ski.SCORE.hold;
  assert.equal(times(s), 3); s.mule = 1; assert.equal(times(s), 6); s.mule = 0;
  for (let i = 0; i < 120 * (ski.SCORE.hold + 0.1); i++) step(s);
  assert.equal(times(s), 2);
  s.items = [{ type: 'tree', lane: 0, y: s.y + 0.5 }]; step(s);
  assert.equal(times(s), 1);
});

test('the cousin always leaves one lane and comes back', () => {
  const s = play(info(ski.seedFor('2027-01-01'), ENDLESS), bot, 900);
  const zones = new Map(); while (s.y < 4000) { const m = bot(s); if (m) act(s, m); step(s); s.zones.forEach((z) => zones.set(z.from, z)); }
  assert.ok(zones.size >= 2);
  for (const z of zones.values()) { assert.equal(z.strikes.length, ski.COUSIN.strikes); for (const k of z.strikes) assert.ok(k.lanes.length < 3); assert.ok(z.from > ski.STOP + 60 || z.to < ski.STOP - 60, `${z.from}-${z.to}`); }
});
