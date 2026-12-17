// Ages derived from sheet dates (ISO YYYY-MM-DD). Nothing about age is stored.

const YEAR_MS = 365.2425 * 864e5;
// Past this a ghoul only lives on the Blood; catching up may kill them (Storyteller's call).
export const NATURAL_LIFESPAN = 100;

const toDate = (v) => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};
const whole = (years) => (years == null ? null : Math.max(0, Math.floor(years)));

// A vampire looks the age they died at (the Embrace); their true age runs from birth.
export function vampireAges(sheet, now = new Date()) {
  const birth = toDate(sheet?.birthDate);
  const death = toDate(sheet?.deathDate);
  return {
    apparent: birth && death ? whole((death - birth) / YEAR_MS) : null,
    real: birth ? whole((now - birth) / YEAR_MS) : null,
    sinceEmbrace: death ? whole((now - death) / YEAR_MS) : null,
  };
}

// Ghoul aging (user ruling 2026-10-30, after V5: vitae halts aging, and once it
// stops the held-back years catch up rapidly). The apparent age freezes on the
// day of ghouling; each starved cycle (`retainer.starvedAt`, from the server)
// closes half the gap to the real age, at least a year, never past it. Feeding
// again stops the catch-up but never turns it back. A mortal simply looks their age.
export function retainerAges(retainer, now = new Date()) {
  const sheet = retainer?.sheet || {};
  const birth = toDate(sheet.birthDate);
  if (!birth) return { apparent: null, real: null, pastLifespan: false, ageAtGhouling: null, steps: [] };
  const ageAt = (d) => (d - birth) / YEAR_MS;
  const real = ageAt(now);
  if (sheet.isGhoul !== true) return { apparent: whole(real), real: whole(real), pastLifespan: false, ageAtGhouling: null, steps: [] };

  const ghouled = toDate(sheet.ghouledDate) || toDate(retainer.created_at) || now;
  let apparent = Math.min(ageAt(ghouled), real);
  const ageAtGhouling = whole(apparent);
  // One step per starved cycle, for showing the working: { at, from, to }.
  const steps = [];
  for (const at of retainer.starvedAt || []) {
    const realThen = ageAt(toDate(at) || now);
    const from = apparent;
    apparent = Math.min(realThen, apparent + Math.max(1, (realThen - apparent) / 2));
    steps.push({ at, from: whole(from), to: whole(apparent) });
  }
  // Crone's Curse (ghoul Flaw): appears a decade older.
  const crone = (sheet.flaws || []).some((f) => /crone's curse/i.test(String(f?.name || '')));
  if (crone) apparent += 10;
  return { apparent: whole(apparent), real: whole(real), pastLifespan: real >= NATURAL_LIFESPAN, ageAtGhouling, steps, crone };
}

// "12 Mar 1987" for display; '' when unset.
export const formatDate = (v) => {
  const d = toDate(v);
  return d ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
};

export const MIN_ADULT_AGE = 18;

export const isISODate = (v) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = v.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

export const todayISO = (now = new Date()) => {
  const dt = now instanceof Date ? now : new Date(now);
  return Number.isNaN(dt.getTime()) ? new Date().toISOString().slice(0, 10) : dt.toISOString().slice(0, 10);
};

export const addYearsISO = (isoStr, years) => {
  if (!isISODate(isoStr)) return undefined;
  const [y, m, d] = isoStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y + years, m - 1, d));
  return dt.toISOString().slice(0, 10);
};

export function isAtLeastAge(birthStr, refStr, minAge = MIN_ADULT_AGE) {
  if (!isISODate(birthStr) || !isISODate(refStr)) return false;
  const [by, bm, bd] = birthStr.split('-').map(Number);
  const [ry, rm, rd] = refStr.split('-').map(Number);
  return Date.UTC(by + minAge, bm - 1, bd) <= Date.UTC(ry, rm - 1, rd);
}

export function adultDateBounds(sheet, kind = 'character', now = new Date()) {
  const today = todayISO(now);
  const maxBirthToday = addYearsISO(today, -MIN_ADULT_AGE);
  const birth = sheet?.birthDate;

  if (kind === 'retainer') {
    const ghouled = sheet?.isGhoul ? sheet?.ghouledDate : null;
    const maxFromGhouled = ghouled && isISODate(ghouled) ? addYearsISO(ghouled, -MIN_ADULT_AGE) : null;
    const maxBirth = maxFromGhouled && maxFromGhouled < maxBirthToday ? maxFromGhouled : maxBirthToday;
    const minGhouled = birth && isISODate(birth) ? addYearsISO(birth, MIN_ADULT_AGE) : undefined;
    return { today, maxBirth, minGhouled, maxGhouled: today };
  }

  const death = sheet?.deathDate;
  const maxFromDeath = death && isISODate(death) ? addYearsISO(death, -MIN_ADULT_AGE) : null;
  const maxBirth = maxFromDeath && maxFromDeath < maxBirthToday ? maxFromDeath : maxBirthToday;
  const minDeath = birth && isISODate(birth) ? addYearsISO(birth, MIN_ADULT_AGE) : undefined;
  return { today, maxBirth, minDeath, maxDeath: today };
}

export function validateAdultDates(sheet, kind = 'character', now = new Date()) {
  if (!sheet || typeof sheet !== 'object') return null;
  const today = todayISO(now);
  const birth = sheet.birthDate;

  if (birth !== undefined && birth !== null && birth !== '') {
    if (!isISODate(birth)) return 'Birth date must be a valid YYYY MM DD date.';
    if (birth > today) return 'Birth date cannot be in the future.';
    if (!isAtLeastAge(birth, today, MIN_ADULT_AGE)) {
      return 'Characters, retainers, and ghouls must be at least 18 years old: no minors allowed.';
    }
  }

  if (kind === 'character') {
    const death = sheet.deathDate;
    if (death !== undefined && death !== null && death !== '') {
      if (!isISODate(death)) return 'Embrace date must be a valid YYYY MM DD date.';
      if (death > today) return 'Embrace date cannot be in the future.';
      if (birth && isISODate(birth)) {
        if (death < birth) return 'Embrace date cannot be before birth date.';
        if (!isAtLeastAge(birth, death, MIN_ADULT_AGE)) {
          return 'A character cannot be Embraced as a minor: must be at least 18 years old at the Embrace.';
        }
      }
    }
  } else if (kind === 'retainer') {
    const ghouled = sheet.ghouledDate;
    if (ghouled !== undefined && ghouled !== null && ghouled !== '') {
      if (!isISODate(ghouled)) return 'Ghouling date must be a valid YYYY MM DD date.';
      if (ghouled > today) return 'Ghouling date cannot be in the future.';
      if (birth && isISODate(birth)) {
        if (ghouled < birth) return 'Ghouling date cannot be before birth date.';
        if (sheet.isGhoul === true && !isAtLeastAge(birth, ghouled, MIN_ADULT_AGE)) {
          return 'A ghoul cannot be ghouled as a minor: must be at least 18 years old at ghouling.';
        }
      }
    }
  }

  return null;
}
