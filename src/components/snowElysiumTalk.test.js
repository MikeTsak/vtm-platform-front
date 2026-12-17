// The Haven's speech bubbles (snowElysiumTalk.js): short, by situation, never empty.
import { describe, it, expect } from 'vitest';
import { bubbleFor, BUBBLE, SECRET } from './snowElysiumTalk';

const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };

describe('bubbleFor', () => {
  it('a secret line only when the one they know is in the same room', () => {
    expect(bubbleFor({ id: 'penelope', kind: 'greek' }, { room: 'food', with: ['odysseus'] }, seq(0.1, 0))).toBe('Είκοσι χρόνια, και πάλι αργείς.');
    expect(Object.values(SECRET).flatMap(Object.values)).not.toContain(bubbleFor({ id: 'penelope', kind: 'greek' }, { room: 'food', with: ['zeus'] }, seq(0.1, 0)));
  });
  it('the party and an incident come first', () => {
    expect(BUBBLE.party).toContain(bubbleFor({ kind: 'greek' }, { room: 'food', party: true }, seq(0.9)));
    expect(BUBBLE.incident).toContain(bubbleFor({ kind: 'greek' }, { room: 'food', incident: true }, seq(0.9)));
  });
  it('resting in the dorms, working in a room, or the ability now and then', () => {
    expect(BUBBLE.idle).toContain(bubbleFor({ kind: 'greek' }, { room: null }, seq(0.9)));
    expect(BUBBLE.work.machine).toContain(bubbleFor({ kind: 'greek' }, { room: 'machine' }, seq(0.9)));
    expect(bubbleFor({ kind: 'greek', brave: 2 }, { room: 'power' }, seq(0.1, 0))).toBe(BUBBLE.ability.brave);
  });
  it('every line fits over a head on a phone', () => {
    const all = [...Object.values(BUBBLE.work).flat(), ...BUBBLE.idle, ...BUBBLE.party, ...BUBBLE.incident, ...Object.values(BUBBLE.ability)];
    for (const t of all) expect(t.length, t).toBeLessThanOrEqual(26);
  });
});

describe('every working room has its own lines', () => {
  it('the Καταπακτή shovels, it does not ask when its shift starts', () => {
    expect(BUBBLE.work.hatch).toContain(bubbleFor({ kind: 'greek' }, { room: 'hatch' }, seq(0.9)));
  });
});
