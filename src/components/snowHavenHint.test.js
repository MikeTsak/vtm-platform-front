// Run from back/: npx vitest run ../front/src/components/snowHavenHint.test.js --root ..
import { describe, it, expect } from 'vitest';
import { nextMove } from './snowHavenHint';

const cat = {
  types: {
    dorm: { name: 'Κοιτώνας', pop: 0 }, hatch: { name: 'Καταπακτή', stat: 'phys', makes: 'snow', pop: 0 },
    water: { name: 'ΕΥΔΑΠ', stat: 'men', makes: 'water', pop: 0 }, food: { name: 'Ταβέρνα', stat: 'soc', makes: 'food', pop: 0 },
    power: { name: 'Σταθμός ΔΕΗ', stat: 'phys', makes: 'power', pop: 0 }, fuel: { name: 'Διυλιστήριο', stat: 'phys', makes: 'fuel', pop: 5 },
  },
  byId: { elf: { name: 'Ξωτικό' } },
};
const room = (o) => ({ ids: [], seats: 2, cap: 10, stock: 0, inc: null, upgrade: null, ...o });
const house = (o = {}) => ({
  who: {}, pop: 0, beds: 4, fees: { elf: 50 }, flow: { power: -0.4, water: 0, food: 0, fuel: 0, blood: 0 },
  res: { power: 20, water: 20, food: 20, fuel: 0, blood: 0 }, haven: { next: { pop: 8, cost: 100, scale: 2 } },
  unlocked: ['dorm', 'hatch', 'water', 'food', 'power'], prices: { dorm: { build: 30 }, fuel: { unlock: 40 } }, ...o,
});
const rooms = () => [room({ id: 'r1', type: 'dorm', makes: null, seats: 0 }), room({ id: 'r2', type: 'hatch', makes: 'snow' })];

describe('nextMove', () => {
  it('a fire comes first, then a supply about to run out, then snow to gather', () => {
    const rs = rooms(); rs[1].inc = { kind: 'x' };
    expect(nextMove(cat, house(), rs, 1000).icon).toBe('local_fire_department');
    const dry = house({ flow: { power: 0, water: -2, food: 0, fuel: 0, blood: 0 }, res: { power: 20, water: 3, food: 20, fuel: 0, blood: 0 } });
    expect(nextMove(cat, dry, rooms(), 1000).text).toMatch(/χτίσε δωμάτιο «ΕΥΔΑΠ»/);
    const full = rooms(); full[1].live = 8;
    expect(nextMove(cat, house(), full, 1000).icon).toBe('back_hand');
  });
  it('a resident at rest goes to work; empty beds are filled; full beds want a dorm', () => {
    expect(nextMove(cat, house({ who: { elf: { r: null } }, pop: 1 }), rooms(), 1000).text).toMatch(/Ξωτικό δεν δουλεύει/);
    expect(nextMove(cat, house(), rooms(), 1000).icon).toBe('person_add');
    expect(nextMove(cat, house(), rooms(), 10).icon).not.toBe('person_add'); // can't pay anyone
    const packed = rooms(); packed[1].ids = ['a', 'b'];
    expect(nextMove(cat, house({ pop: 4, who: { a: { r: 'r2' }, b: { r: 'r2' }, c: { r: 'r2' }, d: { r: 'r2' } } }), packed, 1000).icon).toBe('bed');
  });
});

describe('nextMove names its room', () => {
  it('a fire or a free seat carries the room id, so «Δείξε μου» finds the right one', () => {
    const rs = rooms(); rs[1].inc = { kind: 'x' };
    expect(nextMove(cat, house(), rs, 1000).room).toBe('r2');
    expect(nextMove(cat, house({ who: { elf: { r: null } }, pop: 1 }), rooms(), 1000).room).toBe('r2');
  });
});
