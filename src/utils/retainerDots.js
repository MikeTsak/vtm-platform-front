// Retainers dots on a character's own sheet are what the player owns; each
// personal retainer fills as many as its Tier. Mirrors back/utils/sheet.js.
export const RETAINERS_ID = 'backgrounds_retainers__retainers';

const isRetainersEntry = (e) => !!e && (e.id === RETAINERS_ID
  || /^retainers?$/i.test(String(e.name || '').replace(/\(.*?\)/g, '').trim()));

/** Total Retainers dots on a parsed sheet. */
export const retainerDots = (sheet) => [sheet?.advantages?.merits, sheet?.backgrounds].filter(Array.isArray).flat()
  .filter(isRetainersEntry)
  .reduce((sum, e) => sum + (Number(e.dots) || 0), 0);

/** Dots nobody fills yet; negative when the retainers need more than the sheet holds. */
export const unfilledRetainerDots = (sheet, retainers) =>
  retainerDots(sheet) - (retainers || []).reduce((sum, r) => sum + (Number(r.tier) || 0), 0);
