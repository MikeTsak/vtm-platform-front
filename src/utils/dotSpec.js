/** Count bullets (•) in a string. */
export function bulletCount(s = '') {
  const m = String(s).match(/•/g);
  return m ? m.length : 0;
}

/**
 * Every rating a merit/flaw can have, from its display string:
 * "•••" -> [3], "• - •••" / "• to •••" -> [1,2,3], "•• or ••••" -> [2,4],
 * open-ended "• +" -> its minimum up to 5, unknown/blank -> [] (not selectable).
 * Mirrors allowedDots in back/utils/xpPurchase.js, which has the final say on a purchase.
 */
export function allowedDots(spec = '') {
  const src = String(spec).trim();

  if (!src) return [];

  // "A or B" (may appear with spaces around 'or')
  if (/\bor\b/i.test(src)) {
    const opts = src
      .split(/\bor\b/i)
      .map(s => bulletCount(s))
      .filter(n => n > 0);
    return Array.from(new Set(opts)).sort((a, b) => a - b);
  }

  // Range "• - •••" or "• to •••"
  if (src.includes('-') || src.includes('–') || src.includes('—') || /\bto\b/i.test(src)) {
    const [lo, hi] = src.split(/\s*(?:-|–|—|to)\s*/i).map(s => bulletCount(s));
    if (lo > 0 && hi > 0 && hi >= lo) {
      const out = [];
      for (let i = lo; i <= hi; i++) out.push(i);
      return out;
    }
  }

  if (src.includes('+')) {
    const min = Math.max(1, bulletCount(src));
    return Array.from({ length: 6 - min }, (_, i) => min + i);
  }

  // Plain bullets
  const n = bulletCount(src);
  if (n > 0) return [n];

  // Non-bullet case (e.g., em dash for thin-blood) -> not selectable here
  return [];
}

/**
 * Backgrounds can be held several times as separate entries (three Havens);
 * other merits are one entry that gets raised. Herd is one entry too: feeding
 * reads a single Herd. Mirrors back/utils/xpPurchase.js.
 */
export const isRepeatableMerit = (id) => /^backgrounds_/.test(id) && id !== 'backgrounds_herd__herd';

const plainName = (s) => String(s || '').replace(/\(.*?\)/g, '').trim().toLowerCase();

/** Is this sheet entry that catalog advantage? Older entries have no id and match by name. */
export const isSameAdvantage = (entry, id, name) =>
  entry?.id ? entry.id === id : !!entry?.name && plainName(entry.name) === plainName(name);

/**
 * Merits (or flaws) for a new sheet: the player's picks stay separate entries
 * (three Haven 1 are not a Haven 3), and what the predator type grants adds to
 * the first entry of the same name. Repeats are numbered, as the XP shop does,
 * so notes can tell them apart.
 */
export function mergeAdvantages(picks, grants) {
  const out = [];
  const add = (r, intoSame) => {
    const name = (r?.name || r?.id || '').trim();
    const dots = Number(r?.dots || r?.rating || 0);
    if (!name || dots <= 0) return;
    const same = intoSame && out.find(e => e.name === name);
    if (same) same.dots += dots;
    else out.push({ ...(r.id ? { id: r.id } : {}), name, dots, ...(r.notes ? { notes: r.notes } : {}) });
  };
  (picks || []).forEach(r => add(r, false));
  (grants || []).forEach(r => add(r, true));
  for (const e of out) {
    const twins = e.id ? out.filter(o => o.id === e.id) : [];
    if (twins.length > 1) e.instance = twins.indexOf(e) + 1;
  }
  return out;
}
