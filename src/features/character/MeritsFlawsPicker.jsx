import React, { useMemo, useState } from 'react';
import styles from '../../styles/CharacterSetup.module.css';
import { MERITS_AND_FLAWS } from '../../data/merits_flaws';
import MiniSearch from 'minisearch';
import { allowedDots, isRepeatableMerit } from '../../utils/dotSpec';

/* ===========================
   Helpers (no assumptions)
   =========================== */

/** Flatten MERITS_AND_FLAWS into one list [{id, name, dotsSpec, type, category, description}] */
export function flattenData() {
  const out = [];

  for (const [cat, payload] of Object.entries(MERITS_AND_FLAWS)) {
    // Skip entire families the user asked to hide
    if (cat === 'Caitiff' || cat === 'Thin-blood' || cat === 'Ghouls' || cat === 'Cults') continue;

    if (payload.merits) {
      for (const m of payload.merits) {
        out.push({
          id: m.id,
          name: m.name,
          dotsSpec: m.dots,
          description: m.description,
          type: 'Merit',
          category: cat,
        });
      }
    }
    if (payload.flaws) {
      for (const f of payload.flaws) {
        out.push({
          id: f.id,
          name: f.name,
          dotsSpec: f.dots,
          description: f.description,
          type: 'Flaw',
          category: cat,
        });
      }
    }
    if (payload.groups) {
      for (const [sub, grp] of Object.entries(payload.groups)) {
        if (grp.merits) {
          for (const m of grp.merits) {
            out.push({
              id: m.id,
              name: m.name,
              dotsSpec: m.dots,
              description: m.description,
              type: 'Merit',
              category: `${cat} / ${sub}`,
            });
          }
        }
        if (grp.flaws) {
          for (const f of grp.flaws) {
            out.push({
              id: f.id,
              name: f.name,
              dotsSpec: f.dots,
              description: f.description,
              type: 'Flaw',
              category: `${cat} / ${sub}`,
            });
          }
        }
      }
    }
  }

  return out;
}

/** Human helper for dot glyphs. */
function glyph(n) {
  return '•'.repeat(Math.max(0, Number(n) || 0));
}

// A small, hand-picked "good defaults" list: broadly useful, simple, and
// LARP-friendly, spanning several categories, so new players have a quick
// first stop instead of having to scroll the whole compendium.
const SUGGESTED_MERIT_IDS = [
  'linguistics__linguistics',
  'looks__beautiful',
  'backgrounds_resources__resources',
  'backgrounds_contacts__contacts',
  'backgrounds_herd__herd',
  'backgrounds_haven__haven',
  'backgrounds_retainers__retainers',
  'backgrounds_status__status',
  'other__check_the_trunk',
  'feeding__bloodhound',
];

const SUGGESTED_FLAW_IDS = [
  'backgrounds_haven__no_haven',
  'backgrounds_resources__destitute',
  'backgrounds_fame__dark_secret',
  'backgrounds_retainers__stalkers',
  'backgrounds_status__suspect',
  'feeding__prey_exclusion',
  'feeding__farmer',
  'backgrounds_herd__obvious_predator',
  'backgrounds_allies__enemy',
  'other__weak-willed',
];

const TABS = [
  { key: 'suggested', label: 'Suggested' },
  { key: 'merits', label: 'All Merits' },
  { key: 'flaws', label: 'All Flaws' },
];

/* ===========================
   Main Picker
   =========================== */

export default function MeritsFlawsPicker({
  clan,                  // not used for hidden families (Caitiff/Thin-blood/etc already excluded)
  merits, setMerits,     // [{ id, name, dots, description, category }]
  flaws, setFlaws,       // [{ ... }]
  meritBudget = 7,       // total dots you allow for merits
}) {
  const [q, setQ] = useState('');
  const [tab, setTab] = useState('suggested');

  // Calculate Flaw Budget dynamically based on Merit Budget (2 Flaws for every 7 Merits)
  const flawBudget = Math.max(2, Math.floor(meritBudget / 7) * 2);

  const allItems = useMemo(() => flattenData(), []);
  const filtered = useMemo(() => {
    const s = q.trim();
    if (!s) return allItems;
    const ms = new MiniSearch({ fields: ['name', 'category', 'description'], searchOptions: { fuzzy: 0.2, prefix: true, combineWith: 'AND' } });
    ms.addAll(allItems);
    const results = ms.search(s);
    const idSet = new Set(results.map(r => r.id));
    return allItems.filter(it => idSet.has(it.id));
  }, [allItems, q]);

  const meritsSpent = useMemo(() => merits.reduce((a, m) => a + (Number(m.dots) || 0), 0), [merits]);
  const flawDots = useMemo(() => flaws.reduce((a, f) => a + (Number(f.dots) || 0), 0), [flaws]);

  // Picks are edited by their place in the list: a Background can be picked more than once.
  const sideOf = (type) => (type === 'Merit'
    ? { list: merits, setList: setMerits, spent: meritsSpent, budget: meritBudget }
    : { list: flaws, setList: setFlaws, spent: flawDots, budget: flawBudget });

  const onAdd = (item) => {
    const { setList, spent, budget } = sideOf(item.type);
    const dots = allowedDots(item.dotsSpec)[0];
    if (!dots || spent + dots > budget) return;
    setList(prev => [...prev, {
      id: item.id,
      name: item.name,
      description: item.description,
      category: item.category,
      dots
    }]);
  };
  const onRemove = (type, index) => sideOf(type).setList(prev => prev.filter((_, i) => i !== index));
  const onChange = (type, index, change) =>
    sideOf(type).setList(prev => prev.map((m, i) => (i === index ? { ...m, ...change } : m)));

  const renderRow = (it) => {
    const allowed = allowedDots(it.dotsSpec);
    if (!allowed.length) return null; // not selectable at creation
    const { list, spent, budget } = sideOf(it.type);
    const entries = list.map((entry, index) => ({ entry, index })).filter(e => e.entry.id === it.id);
    const picked = entries.length > 0;
    const noRoom = spent + allowed[0] > budget;
    const unavailable = !picked && noRoom;

    return (
      <div
        key={it.id}
        className={styles.flexRow}
        style={{
          alignItems: 'start',
          gap: 10,
          opacity: unavailable ? .55 : 1,
          border: '1px solid var(--border-color)',
          borderRadius: 10,
          padding: 10,
          background: 'var(--glass-inset)',
          marginBottom: 0,
        }}
      >
        {entries.length > 1 ? (
          <b className={styles.pill}>×{entries.length}</b>
        ) : (
          <button
            type="button"
            className={styles.ghostBtn}
            disabled={unavailable}
            onClick={() => (picked ? onRemove(it.type, entries[0].index) : onAdd(it))}
            title={picked ? 'Remove' : 'Add'}
            aria-label={`${picked ? 'Remove' : 'Add'} ${it.name}`}
          >
            {picked ? '−' : '+'}
          </button>
        )}
        <div style={{ display: 'grid', gap: 4, flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
            <b>{it.name}</b>
            {tab === 'suggested' && <span className={styles.suggestedTag}>Suggested</span>}
            <small className={styles.muted}>{it.category}</small>
            <small className={styles.pill}>{it.dotsSpec}</small>
          </div>
          <div className={styles.muted} style={{ whiteSpace: 'pre-wrap' }}>{it.description}</div>
          {entries.map(({ entry, index }, n) => {
            const label = entries.length > 1 ? `${it.name} ${n + 1}` : it.name;
            return (
              <div key={index} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 8 }}>
                {allowed.length > 1 ? (
                  <select
                    className={styles.input}
                    style={{ width: 100, padding: '4px 8px', height: 34 }}
                    value={entry.dots}
                    onChange={e => onChange(it.type, index, { dots: Number(e.target.value) })}
                    aria-label={`${label} rating`}
                  >
                    {allowed.map(d => (
                      <option key={d} value={d} disabled={spent - Number(entry.dots) + d > budget}>{glyph(d)} ({d})</option>
                    ))}
                  </select>
                ) : (
                  <small className={styles.muted}>Chosen: {glyph(entry.dots)} ({entry.dots})</small>
                )}
                <input
                  type="text"
                  className={styles.input}
                  style={{ flex: '1 1 90px', minWidth: 0, width: 'auto', padding: '6px 12px', fontSize: '13px' }}
                  placeholder={it.name === 'Retainers' ? "Name your retainer(s) here, e.g. \"Marcus, a loyal driver\"..." : "Custom description / notes..."}
                  value={entry.notes || ''}
                  onChange={e => onChange(it.type, index, { notes: e.target.value })}
                  aria-label={`${label} notes`}
                />
                {entries.length > 1 && (
                  <button type="button" className={styles.ghostBtn} style={{ padding: '6px 12px' }} onClick={() => onRemove(it.type, index)} title="Remove" aria-label={`Remove ${label}`}>−</button>
                )}
              </div>
            );
          })}
          {picked && it.type === 'Merit' && isRepeatableMerit(it.id) && (
            <button type="button" className={styles.ghostBtn} style={{ justifySelf: 'start', marginTop: 4 }} disabled={noRoom} onClick={() => onAdd(it)}>
              + Add another, separate {it.name}
            </button>
          )}
          {picked && it.name === 'Retainers' && (
            <small className={styles.muted}>
              You'll build their full sheet (stats, merits, ghoul status) on the Retainers page once your character is created.
            </small>
          )}
        </div>
      </div>
    );
  };

  const meritsList = filtered.filter(i => i.type === 'Merit');
  const flawsList = filtered.filter(i => i.type === 'Flaw');
  const suggestedMerits = allItems.filter(i => i.type === 'Merit' && SUGGESTED_MERIT_IDS.includes(i.id));
  const suggestedFlaws = allItems.filter(i => i.type === 'Flaw' && SUGGESTED_FLAW_IDS.includes(i.id));

  return (
    <div className={styles.cardIsh}>
      <div className={styles.grid2} style={{ alignItems: 'end', gap: 10 }}>
        <div>
          <h4 className={styles.sectionSub} style={{ marginTop: 0 }}>Pick Merits & Flaws</h4>
          <p className={styles.muted} style={{ marginTop: 4 }}>
            Merits budget: <b>{meritsSpent}/{meritBudget}</b> • Flaws required: <b>{flawDots}/{flawBudget}</b>
          </p>
        </div>
        <input
          className={styles.input}
          placeholder="Search name, category, or text…"
          value={q}
          onChange={e => { setQ(e.target.value); if (e.target.value.trim()) setTab('merits'); }}
        />
      </div>

      <div className={styles.tabs} style={{ margin: '10px 0 16px' }}>
        {TABS.map(t => (
          <button
            key={t.key}
            type="button"
            className={`${styles.tab} ${tab === t.key ? styles.tabActive : ''}`}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'suggested' && (
        <div className={styles.attrSkillGrid} style={{ marginTop: 0 }}>
          <div style={{ display: 'grid', gap: 10 }}>
            <h5 className={styles.sectionSub} style={{ marginTop: 0 }}>Suggested Merits</h5>
            {suggestedMerits.map(renderRow)}
          </div>
          <div style={{ display: 'grid', gap: 10 }}>
            <h5 className={styles.sectionSub} style={{ marginTop: 0 }}>Suggested Flaws</h5>
            {suggestedFlaws.map(renderRow)}
          </div>
        </div>
      )}

      {tab === 'merits' && (
        <div style={{ display: 'grid', gap: 10 }}>
          {meritsList.map(renderRow)}
          {!meritsList.length && <p className={styles.muted}>No merits match your search.</p>}
        </div>
      )}

      {tab === 'flaws' && (
        <div style={{ display: 'grid', gap: 10 }}>
          {flawsList.map(renderRow)}
          {!flawsList.length && <p className={styles.muted}>No flaws match your search.</p>}
        </div>
      )}

      <div className={styles.quotaBar} style={{ marginTop: 12 }}>
        <div className={styles.quotaHead}>Totals</div>
        <div className={styles.quotaPills}>
          <span className={`${styles.pill} ${meritsSpent <= meritBudget ? styles.done : ''}`}>
            Merits <b>• {meritsSpent}/{meritBudget}</b>
          </span>
          <span className={`${styles.pill} ${flawDots === flawBudget ? styles.done : ''}`}>
            Flaws <b>• {flawDots}/{flawBudget}</b>
          </span>
        </div>
        {(flawDots !== flawBudget) && (
          <div className={styles.alert} style={{ marginTop: 6 }}>
            <span className={styles.alertDot} /> Flaws must total exactly {flawBudget} dots for character creation.
          </div>
        )}
      </div>
    </div>
  );
}
