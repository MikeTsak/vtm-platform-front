// Run from back/: npx vitest run --globals --root .. front/src/utils/ages.test.js
import { vampireAges, retainerAges, validateAdultDates, adultDateBounds } from './ages';

const NOW = new Date('2026-10-30T12:00:00Z');

describe('vampireAges', () => {
  it('looks the age they were Embraced at; true age runs from birth', () => {
    expect(vampireAges({ birthDate: '1900-05-01', deathDate: '1930-06-01' }, NOW)).toMatchObject({ apparent: 30, real: 126 });
    expect(vampireAges({}, NOW)).toMatchObject({ apparent: null, real: null });
  });
});

describe('retainerAges', () => {
  const ghoul = (starvedAt = []) => ({
    sheet: { isGhoul: true, birthDate: '1940-01-01', ghouledDate: '1970-01-01' },
    starvedAt,
  });

  it('a mortal looks their age', () => {
    expect(retainerAges({ sheet: { birthDate: '1990-01-01' } }, NOW)).toMatchObject({ apparent: 36, real: 36 });
  });

  it('a fed ghoul stays the age they were ghouled at', () => {
    expect(retainerAges(ghoul(), NOW)).toMatchObject({ apparent: 30, real: 86, pastLifespan: false });
  });

  it('each starved cycle closes half the gap to the true age, and never passes it', () => {
    const once = retainerAges(ghoul(['2026-09-01']), NOW);
    expect(once.apparent).toBe(58); // 30 + (86.67 - 30) / 2
    const many = retainerAges(ghoul(Array(12).fill('2026-09-01')), NOW);
    expect(many.apparent).toBe(86);
  });

  it('a small gap still costs a full year', () => {
    const young = { sheet: { isGhoul: true, birthDate: '2000-01-01', ghouledDate: '2025-06-01' }, starvedAt: ['2026-09-01'] };
    expect(retainerAges(young, NOW).apparent).toBe(26);
  });
});

describe("Crone's Curse", () => {
  it('looks a decade older', () => {
    const g = { sheet: { isGhoul: true, birthDate: '1940-01-01', ghouledDate: '1970-01-01', flaws: [{ name: "Crone's Curse (Errata)" }] } };
    expect(retainerAges(g, NOW).apparent).toBe(40);
  });
});

describe('validateAdultDates & adultDateBounds', () => {
  it('blocks underage characters, Embrace as a minor, and born-today vampires', () => {
    expect(validateAdultDates({ birthDate: '2026-10-30' }, 'character', NOW)).toMatch(/18/);
    expect(validateAdultDates({ birthDate: '2026-10-30', deathDate: '2026-10-30' }, 'character', NOW)).toMatch(/18/);
    expect(validateAdultDates({ birthDate: '1900-05-01', deathDate: '1917-05-01' }, 'character', NOW)).toMatch(/minor/i);
    expect(validateAdultDates({ birthDate: '1900-05-01', deathDate: '1918-05-01' }, 'character', NOW)).toBeNull();
  });

  it('blocks underage retainers and ghouls ghouled as minors', () => {
    expect(validateAdultDates({ birthDate: '2010-01-01' }, 'retainer', NOW)).toMatch(/18/);
    expect(validateAdultDates({ isGhoul: true, birthDate: '1990-05-01', ghouledDate: '2005-05-01' }, 'retainer', NOW)).toMatch(/minor/i);
    expect(validateAdultDates({ isGhoul: true, birthDate: '1990-05-01', ghouledDate: '2008-05-01' }, 'retainer', NOW)).toBeNull();
  });

  it('computes 18+ date picker bounds', () => {
    expect(adultDateBounds({}, 'character', NOW)).toMatchObject({ maxBirth: '2008-10-30', maxDeath: '2026-10-30' });
    expect(adultDateBounds({ birthDate: '1990-05-01', deathDate: '2005-01-01' }, 'character', NOW)).toMatchObject({
      maxBirth: '1987-01-01',
      minDeath: '2008-05-01',
    });
  });
});
