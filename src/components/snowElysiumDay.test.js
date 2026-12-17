// Run from back/: npx vitest run ../front/src/components/snowElysiumDay.test.js --root ..
import { describe, it, expect, vi, afterEach } from 'vitest';
import { visitDay } from './snowElysiumDay';

const cat = {
  types: { dorm: {}, food: {}, power: {}, cell: { cell: true } },
  byId: { a: {}, b: {}, c: {}, d: {}, e: {}, f: {}, minos: { bound: 'x' }, medusa: { alone: 'x' } },
};
const house = () => ({
  rooms: [
    { id: 1, type: 'dorm', w: 1, ids: [] },
    { id: 2, type: 'food', w: 1, ids: ['c'], work: { c: 1 } },
    { id: 3, type: 'power', w: 1, ids: ['d', 'minos'], work: { d: 1 } },
    { id: 4, type: 'power', w: 1, ids: ['medusa'], work: { medusa: 1 } },
  ],
  inDorm: { 1: ['a', 'b', 'e', 'f'] },
});
const run = (h, v = {}, party = false) => { const { rooms, inDorm } = house(); return visitDay(cat, rooms, inDorm, party, v, {}, 1000, h); };

afterEach(() => vi.restoreAllMocks());

describe('visitDay', () => {
  it('nobody goes out by day or during a party', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    expect(run(10)).toEqual({});
    expect(run(23, {}, true)).toEqual({});
  });
  it('at dinner a dorm sleeper goes to the taverna, never into the room of someone who must be alone', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    expect(run(21)).toEqual({ a: { from: 1, to: 2, until: 26000 } });
    for (let i = 0; i < 20; i += 1) expect(Object.values(run(23)).map((x) => x.to)).not.toContain(4);
  });
  it('working and bound residents stay, a third of the house at most, visits end on time', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const v = { b: { from: 1, to: 2, until: 5e9 }, e: { from: 1, to: 2, until: 5e9 } };
    expect(Object.keys(run(23, v))).toEqual(['b', 'e']); // 8 residents: 2 out is the cap
    expect(run(23, { e: { from: 1, to: 2, until: 500 } }).e).toBeUndefined();
    const out = run(23);
    expect(Object.keys(out).every((id) => !['c', 'd', 'minos', 'medusa'].includes(id))).toBe(true);
  });
  it('a visit ends when the room catches fire', () => {
    const { rooms, inDorm } = house();
    rooms[1].inc = { kind: 'x' };
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    expect(visitDay(cat, rooms, inDorm, false, { a: { from: 1, to: 2, until: 5e9 } }, {}, 1000, 23)).toEqual({});
  });
});
