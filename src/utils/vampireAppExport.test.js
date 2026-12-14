// Run from back/: npx vitest run --globals --root .. front/src/utils/vampireAppExport.test.js
import { buildVampireAppSheet } from './vampireAppExport';

// Key -> type taken from the one real export of the Android app (Ιωάννης ο Αρχαίος).
const SAMPLE_TYPES = {
  id: 'string', lastEdited: 'number', lastViewed: 'number', name: 'string', concept: 'string',
  attributes: 'string', skills: 'string', merits: 'string', flaws: 'string', humanity: 'number',
  stains: 'number', exp: 'number', spentExp: 'number', convictions: 'string', touchstones: 'string',
  ambition: 'string', dateOfBirth: 'number', superficialHealthDmg: 'number', aggravatedHealthDmg: 'number',
  superficialWillpowerDmg: 'number', aggravatedWillpowerDmg: 'number', chronicle: 'string',
  disciplines: 'string', player: 'string', desire: 'string', clan: 'number', predator: 'number',
  generation: 'number', bloodPotency: 'number', dateOfDeath: 'number', hunger: 'number',
  resonance: 'number', dyscrasia: 'string', sire: 'string', thinbloodFlawClanBane: 'number',
};

const character = {
  name: 'Test', clan: 'Nosferatu', xp: 35,
  sheet: {
    attributes: { Strength: 1, Dexterity: 2, Stamina: 5, Charisma: 5, Manipulation: 5, Composure: 5, Intelligence: 3, Wits: 4, Resolve: 4 },
    skills: { Athletics: { dots: 5, specialties: ['Dodge'] }, Brawl: 5, Occult: 5 },
    specialties: ['Brawl: Kindred'],
    predatorType: 'Blood Leech',
    advantages: { merits: [{ name: 'Retainer', dots: 2 }], flaws: [{ name: 'Ugly', dots: 2 }] },
    convictions: ['Thou shalt not torture'],
    touchstones: [{ name: 'Your human child', background: '' }],
    hunger: 4, blood_potency: 3, generation: 10,
  },
};

test('matches the sample export shape', () => {
  const out = buildVampireAppSheet(character);
  expect(Object.keys(out).sort()).toEqual(Object.keys(SAMPLE_TYPES).sort());
  Object.entries(SAMPLE_TYPES).forEach(([k, t]) => expect(typeof out[k]).toBe(t));
  expect(out.clan).toBe(3);
  expect(out.predator).toBe(2);
  expect(JSON.parse(out.attributes)).toEqual([1, 2, 5, 5, 5, 5, 3, 4, 4]);
  const skills = JSON.parse(out.skills);
  expect(skills).toHaveLength(27);
  expect(skills[0]).toEqual({ specialities: '["Dodge"]', rating: 5 });
  expect(skills[1]).toEqual({ specialities: '["Kindred"]', rating: 5 });
  expect(skills[2]).toEqual({});
  expect(skills[23]).toEqual({ rating: 5 });
  expect(JSON.parse(out.disciplines).map((d) => d.map((l) => l.length))[10]).toEqual([12, 8, 18, 9, 4]);
});
