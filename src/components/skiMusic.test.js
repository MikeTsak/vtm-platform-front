import { SONG, skiTrack } from './skiMusic';

const band = () => { const log = []; return { log, i: new Proxy({}, { get: (_, name) => (t, ...a) => { for (const x of [t, ...a.flat()]) if (typeof x === 'number' && !Number.isFinite(x)) throw new Error(`${name}: ${x}`); log.push(name); } }) }; };

test('every bar fits: notes on the grid, none longer than the gap to the next, all in A with the G and F naturals the chords bring', () => {
  for (const { tune } of SONG) {
    const at = Object.keys(tune).map(Number);
    at.forEach((s, j) => { expect(tune[s][1]).toBeLessThanOrEqual((at[j + 1] ?? 16) - s); expect([9, 11, 1, 2, 4, 6, 8, 7, 5]).toContain(tune[s][0] % 12); });
  }
});

test('it waits for the countdown, starts on the riff, plays round and round, and ends once', () => {
  const now = { go: false, fast: 0, near: false, power: false, over: false };
  const tr = skiTrack(now);
  const { log, i } = band();
  let n = 0;
  const play = (steps) => { log.length = 0; for (let j = 0; j < steps; j += 1) tr.play(n++, n * 0.1, i); return new Set(log); };
  expect([...play(20)]).toEqual(['sleigh', 'bell']);
  now.go = true;
  expect(play(1).has('kick')).toBe(true);
  expect(play(SONG.length * 32).has('lead')).toBe(true);
  now.near = now.power = true; now.fast = 1;
  play(64);
  expect(tr.tempo()).toBe(132);
  now.over = true;
  expect(play(1).size).toBeGreaterThan(0);
  expect(play(50).size).toBe(0);
});
