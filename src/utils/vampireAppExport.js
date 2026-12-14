// src/utils/vampireAppExport.js
// Exports a character in the JSON format of the Android app "Vampire V5
// Character Creator" (de.lilac.vampire_v5_character_creator).
//
// The app publishes no format documentation. Everything here is reverse
// engineered from ONE sample export (see vampireAppExport.test.js, which pins
// the key set and value types against it). Several fields are JSON *strings*
// holding JSON (attributes, skills, merits, ...), exactly as in the sample.
import { CLAN_NAMES } from '../data/clans';
import { PREDATOR_TYPE_NAMES } from '../data/predator_types';

const ATTRIBUTES = ['Strength', 'Dexterity', 'Stamina', 'Charisma', 'Manipulation', 'Composure', 'Intelligence', 'Wits', 'Resolve'];
const SKILLS = [
  'Athletics', 'Brawl', 'Craft', 'Drive', 'Firearms', 'Larceny', 'Melee', 'Stealth', 'Survival',
  'Animal Ken', 'Etiquette', 'Insight', 'Intimidation', 'Leadership', 'Performance', 'Persuasion', 'Streetwise', 'Subterfuge',
  'Academics', 'Awareness', 'Finance', 'Investigation', 'Medicine', 'Occult', 'Politics', 'Science', 'Technology',
];
// The app stores each of its 12 disciplines as 5 levels of per-power booleans.
// Power order inside a level is the app's own and unknown to us, so we emit the
// right shape with nothing ticked rather than tick the wrong powers.
// ponytail: fill in once someone maps the app's power lists; sizes are from the sample.
const DISCIPLINE_SHAPE = [
  [2, 6, 8, 3, 5], [3, 8, 5, 1, 4], [4, 5, 6, 4, 4], [3, 4, 6, 6, 2], [3, 6, 3, 5, 4], [4, 9, 4, 3, 3],
  [3, 6, 9, 4, 3], [3, 2, 6, 2, 3], [3, 4, 8, 7, 3], [4, 4, 5, 4, 7], [12, 8, 18, 9, 4], [4, 6, 6, 4, 5],
];

const ci = (obj, key) => {
  const k = Object.keys(obj || {}).find((x) => x.toLowerCase() === key.toLowerCase());
  return k === undefined ? undefined : obj[k];
};
const uuid = () => (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`);
const text = (v) => (typeof v === 'object' && v ? (v.name || v.title || '') : v || '');

const specialtiesFor = (sheet, key) => {
  const out = [];
  const node = ci(sheet.skills, key);
  if (node && typeof node === 'object' && Array.isArray(node.specialties)) out.push(...node.specialties);
  const loose = sheet.specialties;
  if (Array.isArray(loose)) {
    const k = key.toLowerCase();
    loose.forEach((s) => {
      const m = String(s || '').trim().match(/^(.+?)\s*[:(]\s*(.+?)\)?$/);
      if (m && m[1].toLowerCase() === k) out.push(m[2]);
    });
  } else if (loose && typeof loose === 'object' && Array.isArray(ci(loose, key))) {
    out.push(...ci(loose, key));
  }
  return [...new Set(out.filter(Boolean))];
};

// Merits/flaws/backgrounds go out as the app's "custom" entries (free-text label + uuid id).
const advantages = (list) => JSON.stringify((Array.isArray(list) ? list : []).map((e) => ({
  rating: Number(e.dots ?? e.rating ?? e.level ?? 0) || 0,
  label: e.name || e.label || String(e.id || ''),
  notes: e.notes || e.desc || e.description || '',
  id: uuid(),
})));

const touchstoneText = (t) => (typeof t === 'string' ? t : [t?.name, t?.background || t?.description].filter(Boolean).join(' - '));

export function buildVampireAppSheet(character) {
  const sheet = (typeof character.sheet === 'string' ? JSON.parse(character.sheet) : character.sheet) || character;
  const now = Date.now();
  const clanName = text(character.clan || sheet.clan);
  const predName = text(sheet.predatorType || sheet.predator_type);
  const exp = Number(character.xp ?? sheet.xp ?? 0) || 0;
  const totalXp = Number(character.total_xp ?? character.totalXp ?? sheet.total_xp ?? exp) || 0;
  const adv = sheet.advantages || {};

  return {
    id: uuid(),
    lastEdited: now,
    lastViewed: now,
    name: character.name || sheet.name || '',
    concept: sheet.concept || '',
    attributes: JSON.stringify(ATTRIBUTES.map((a) => Number(ci(sheet.attributes, a)) || 1)),
    skills: JSON.stringify(SKILLS.map((s) => {
      const node = ci(sheet.skills, s);
      const rating = Number(node && typeof node === 'object' ? node.dots : node) || 0;
      const specs = specialtiesFor(sheet, s);
      const o = {};
      if (specs.length) o.specialities = JSON.stringify(specs);
      if (rating) o.rating = rating;
      return o;
    })),
    merits: advantages([...(adv.merits || []), ...(sheet.backgrounds || []), ...(adv.backgrounds || [])]),
    flaws: advantages(adv.flaws),
    humanity: Number(sheet.morality?.humanity ?? sheet.humanity ?? 7),
    stains: Number(sheet.stains) || 0,
    exp,
    spentExp: Math.max(0, totalXp - exp),
    convictions: JSON.stringify((sheet.convictions || []).filter(Boolean).map(String)),
    touchstones: JSON.stringify((sheet.touchstones || []).map(touchstoneText).filter(Boolean)),
    ambition: sheet.ambition || '',
    dateOfBirth: Date.parse(sheet.birthDate) || now,
    superficialHealthDmg: Number(sheet.health?.superficial) || 0,
    aggravatedHealthDmg: Number(sheet.health?.aggravated) || 0,
    superficialWillpowerDmg: Number(sheet.willpower?.superficial) || 0,
    aggravatedWillpowerDmg: Number(sheet.willpower?.aggravated) || 0,
    chronicle: sheet.chronicle || '',
    disciplines: JSON.stringify(DISCIPLINE_SHAPE.map((lv) => lv.map((n) => Array(n).fill(false)))),
    player: character.username || character.player || sheet.player || '',
    desire: sheet.desire || '',
    clan: Math.max(0, CLAN_NAMES.findIndex((c) => c.toLowerCase() === String(clanName).toLowerCase())),
    predator: Math.max(0, PREDATOR_TYPE_NAMES.findIndex((p) => p.toLowerCase() === String(predName).toLowerCase())),
    generation: Number(sheet.generation) || 13,
    bloodPotency: Number(sheet.blood_potency ?? sheet.bloodPotency ?? character.blood_potency ?? 1) || 0,
    dateOfDeath: now,
    hunger: Number(sheet.hunger) || 0,
    resonance: 0,
    dyscrasia: '',
    sire: sheet.sire || '',
    thinbloodFlawClanBane: -1,
  };
}

export default function downloadVampireAppJson(character) {
  const data = buildVampireAppSheet(character);
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${(data.name || 'character').replace(/[^\w\- ]+/g, '_')}_vampire-app.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
