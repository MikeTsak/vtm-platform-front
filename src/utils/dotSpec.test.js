// Run from back/: npx vitest run --globals --root .. front/src/utils/dotSpec.test.js
import { createRequire } from 'module';
import { retainerDots } from './retainerDots';
import { allowedDots, isRepeatableMerit, isSameAdvantage, mergeAdvantages } from './dotSpec';

const require = createRequire(import.meta.url);
const server = require('../../../back/utils/xpPurchase');

it('open-ended merits go past 1', () => {
  expect(allowedDots('• +')).toEqual([1, 2, 3, 4, 5]);
});

it('a new sheet keeps separate picks apart and adds predator grants to the first', () => {
  const h = { id: 'backgrounds_haven__haven', name: 'Haven', dots: 1, category: 'x' };
  expect(mergeAdvantages([{ ...h, notes: 'Loft' }, h, h, { name: '', dots: 0 }], [{ name: 'Haven', dots: 1 }, { name: 'Herd', dots: 2 }])).toEqual([
    { id: h.id, name: 'Haven', dots: 2, notes: 'Loft', instance: 1 },
    { id: h.id, name: 'Haven', dots: 1, instance: 2 },
    { id: h.id, name: 'Haven', dots: 1, instance: 3 },
    { name: 'Herd', dots: 2 },
  ]);
});

it('the shop offers exactly the ratings the server accepts', () => {
  const items = Object.values(server.CATALOG.advantages).filter(a => !/thin-blood/i.test(a.dots));
  expect(items.length).toBeGreaterThan(100);
  for (const a of items) expect([a.name, allowedDots(a.dots)]).toEqual([a.name, server.allowedDots(a.dots)]);
});

it('the shop and the server agree on what can be held twice and what counts as owned', () => {
  for (const [id, a] of Object.entries(server.CATALOG.advantages)) {
    expect([id, isRepeatableMerit(id)]).toEqual([id, server.isRepeatableMerit(id)]);
    for (const e of [{ id }, { id: 'x', name: a.name }, { name: `${a.name} (note)` }, { name: 'Other' }, {}, null]) {
      expect(isSameAdvantage(e, id, a.name)).toBe(server.isSameAdvantage(e, id, a.name));
    }
  }
  expect(isSameAdvantage({ name: 'Contacts (criminals)' }, 'backgrounds_contacts__contacts', 'Contacts')).toBe(true);
});

it('counts the same Retainers dots as the server, old names included', () => {
  const merits = [{ id: 'backgrounds_retainers__retainers', name: 'x', dots: 3 }, { name: 'Retainer', dots: 1 },
    { name: 'Retainers (Tasos)', dots: 1 }, { id: 'backgrounds_retainers__stalkers', name: 'Stalkers', dots: 1 }, null];
  const sheet = { advantages: { merits }, backgrounds: [{ name: 'retainers', dots: 2 }] };
  expect(retainerDots(sheet)).toBe(7);
  expect(require('../../../back/utils/sheet').retainerDots(sheet)).toBe(7);
});
