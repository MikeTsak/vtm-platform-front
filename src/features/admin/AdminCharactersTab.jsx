// src/components/admin/AdminCharactersTab.jsx
import React, { useMemo, useState, useEffect } from 'react';
import api from '../../core/api';
import styles from '../../styles/Admin.module.css';
import FaGlyph from '../../ui/FaGlyph';
import generateVTMCharacterSheetPDF from '../../utils/pdfGenerator';
import downloadVampireAppJson from '../../utils/vampireAppExport';
import MiniSearch from 'minisearch';
import Avatar from '../../components/Avatar';
import { symlogo, CLAN_HEX as CLAN_COLORS } from '../../data/clans';
import { maxHealth as deriveMaxHealth } from '../../utils/derivedStats';
import { getBloodPotencyStats } from '../../utils/liveSessionMechanics';

// ---------- TRACKER DISPLAY ----------
const TrackerDisplay = ({ label, currentObj, max, onUpdate, isValueTracker = false, value = 0, stains = 0, extraInfo }) => {
  const trackSize = max || 1;
  const agg = currentObj?.aggravated || 0;
  const sup = currentObj?.superficial || 0;

  const boxes = [];
  for (let i = 0; i < trackSize; i++) {
    let content = '';
    let isFilled = false;

    if (isValueTracker) {
      if (i < value) isFilled = true;
      if (i >= trackSize - stains) content = '/';
      if (isFilled) {
         if (label === 'Hunger') {
           content = <FaGlyph name="fa-droplet" size={12} />;
         } else {
           // We'll handle filled state via className
         }
      }
    } else {
      if (i < agg) { content = 'X'; }
      else if (i < agg + sup) { content = '/'; }
    }

    // Determine box class based on state
    let boxClass = styles.trackerBox;
    if (isValueTracker && isFilled) {
      if (label === 'Hunger') {
        boxClass += ` ${styles.trackerBoxFilledHunger}`;
      } else {
        boxClass += ` ${styles.trackerBoxFilled}`;
      }
    } else if (!isValueTracker) {
      if (i < agg) {
        boxClass += ` ${styles.trackerBoxAggravated}`;
      } else if (i < agg + sup) {
        boxClass += ` ${styles.trackerBoxSuperficial}`;
      }
    }

    boxes.push(<div key={i} className={boxClass} title={`Box ${i+1}`}>{content}</div>);
  }

  return (
    <div className={styles.trackerContainer}>
      <div className={styles.trackerLabel}>
        <span>
          {label}
          {extraInfo && <span style={{ fontSize: '0.72rem', color: '#c084fc', textTransform: 'none', marginLeft: '4px' }}>{extraInfo}</span>}
        </span>
        <span className={styles.trackerMax}>MAX: {trackSize}</span>
      </div>
      <div className={styles.trackerBoxes}>{boxes}</div>
      <div className={styles.trackerControls}>
        {!isValueTracker ? (
          <>
            <div className={styles.trackerControl}>
              <span className={styles.trackerControlLabel}>Sup</span>
              <button className={styles.trackerStepBtn} onClick={() => onUpdate('superficial', -1)} aria-label={`Decrease ${label} superficial damage`}>−</button>
              <button className={styles.trackerStepBtn} onClick={() => onUpdate('superficial', 1)} aria-label={`Increase ${label} superficial damage`}>+</button>
            </div>
            <div className={styles.trackerControl}>
              <span className={styles.trackerControlLabel}>Agg</span>
              <button className={styles.trackerStepBtn} onClick={() => onUpdate('aggravated', -1)} aria-label={`Decrease ${label} aggravated damage`}>−</button>
              <button className={styles.trackerStepBtn} onClick={() => onUpdate('aggravated', 1)} aria-label={`Increase ${label} aggravated damage`}>+</button>
            </div>
          </>
        ) : (
          <>
            <div className={styles.trackerControl}>
              <span className={styles.trackerControlLabel}>{label}</span>
              <button className={styles.trackerStepBtn} onClick={() => onUpdate('value', -1)} aria-label={`Decrease ${label}`}>−</button>
              <button className={styles.trackerStepBtn} onClick={() => onUpdate('value', 1)} aria-label={`Increase ${label}`}>+</button>
            </div>
            {label === 'Humanity' && (
              <div className={styles.trackerControl}>
                <span className={styles.trackerControlLabel}>Stains</span>
                <button className={styles.trackerStepBtn} onClick={() => onUpdate('stains', -1)} aria-label="Decrease Humanity stains">−</button>
                <button className={styles.trackerStepBtn} onClick={() => onUpdate('stains', 1)} aria-label="Increase Humanity stains">+</button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

// ---------- MAIN COMPONENT ----------
export default function AdminCharactersTab({ users, onOpenEditor, onChanged }) {
  const baseChars = useMemo(() => users.filter(u => u.character_id).map(u => ({
    id: u.character_id, user_id: u.id, name: u.char_name || '', clan: u.clan || '',
    xp: u.xp || 0, sheet: u.sheet || null, owner: `${u.display_name} <${u.email}>`,
    has_avatar: Boolean(u.has_avatar)
  })), [users]);

  const [sheetStates, setSheetStates] = useState({});
  const [expandedCards, setExpandedCards] = useState(new Set());
  const [filterText, setFilterText] = useState('');
  const [clanFilter, setClanFilter] = useState('');
  const [sortBy, setSortBy] = useState('id'); // 'id' | 'name' | 'clan' | 'xp'
  // The editor page is a separate, sometimes-not-yet-cached chunk: give the
  // click itself instant feedback instead of leaving the button looking
  // inert while the route transition and character fetch are in flight.
  const [openingId, setOpeningId] = useState(null);
  const [confirmDialog, setConfirmDialog] = useState(null);
  // Retired characters (one account plays one character at a time; see
  // back/services/characterRetirement.js). Fetched with the roster.
  const [retired, setRetired] = useState([]);
  const [actionErr, setActionErr] = useState('');

  useEffect(() => {
    api.get('/admin/characters?retired=1')
      .then(({ data }) => setRetired(data.characters || []))
      .catch(() => setActionErr('Could not load retired characters.'));
  }, [users]);

  useEffect(() => {
    const newStates = {};
    baseChars.forEach(c => { newStates[c.id] = JSON.stringify(c.sheet || {}, null, 2); });
    setSheetStates(newStates);
  }, [baseChars]);

  const clanCounts = useMemo(() => {
    const counts = {};
    baseChars.forEach(c => {
      if (c.clan) {
        counts[c.clan] = (counts[c.clan] || 0) + 1;
      }
    });
    return counts;
  }, [baseChars]);

  const clanOptions = useMemo(() => Object.keys(clanCounts).sort(), [clanCounts]);

  const filteredChars = useMemo(() => {
    let list = baseChars;

    if (filterText.trim()) {
      const q = filterText.trim();
      const ms = new MiniSearch({ fields: ['name', 'clan', 'owner'], searchOptions: { fuzzy: 0.2, prefix: true, combineWith: 'AND' } });
      ms.addAll(list);
      const results = ms.search(q);
      const idSet = new Set(results.map(r => r.id));
      list = list.filter(c => idSet.has(c.id));
    }

    if (clanFilter) list = list.filter(c => c.clan === clanFilter);

    list = [...list].sort((a, b) => {
      if (sortBy === 'id') {
        const numA = Number(a.id);
        const numB = Number(b.id);
        if (!Number.isNaN(numA) && !Number.isNaN(numB)) {
          return numA - numB;
        }
        return String(a.id).localeCompare(String(b.id), undefined, { numeric: true });
      }
      if (sortBy === 'clan') {
        const clanDiff = (a.clan || '').localeCompare(b.clan || '');
        if (clanDiff !== 0) return clanDiff;
        return a.name.localeCompare(b.name);
      }
      if (sortBy === 'xp') {
        const xpDiff = (b.xp || 0) - (a.xp || 0);
        if (xpDiff !== 0) return xpDiff;
        return a.name.localeCompare(b.name);
      }
      return a.name.localeCompare(b.name);
    });

    return list;
  }, [baseChars, filterText, clanFilter, sortBy]);

  const getSheetObj = (charId) => {
    try { return JSON.parse(sheetStates[charId] || '{}'); } 
    catch (e) { return {}; }
  };

  const setSheetState = (charId, newSheetObj) => {
    setSheetStates(prev => ({ ...prev, [charId]: JSON.stringify(newSheetObj, null, 2) }));
  };

  const toggleExpand = (charId) => {
    setExpandedCards(prev => {
      const next = new Set(prev);
      if (next.has(charId)) next.delete(charId);
      else next.add(charId);
      return next;
    });
  };

  const calculateStats = (sheetObj) => {
    let data = sheetObj;
    const attrs = data.attributes || {};
    const maxHealth = deriveMaxHealth(data);
    const maxWillpower = (Number(attrs.Composure) || 1) + (Number(attrs.Resolve) || 1);
    return { maxHealth, maxWillpower, sheetObj: data };
  };

  // Only the top-level keys that changed go to the server, which sets them on
  // the stored sheet. Sending the whole cached sheet would undo anything saved
  // since this tab loaded (XP purchases, rouses, other Storytellers' edits).
  const changedKeys = (before, after) => Object.fromEntries(
    Object.keys(after).filter(k => JSON.stringify(after[k]) !== JSON.stringify(before[k])).map(k => [k, after[k]])
  );

  // Take the server's fresh sheet, keeping the local value of the keys just
  // sent (the notes box saves per keystroke; an older reply must not undo typing).
  const refreshSheet = (charId, fresh, sentKeys) => {
    if (!fresh) return;
    setSheetStates(prev => {
      let local = {};
      try { local = JSON.parse(prev[charId] || '{}'); } catch { /* keep server copy */ }
      const kept = Object.fromEntries(sentKeys.filter(k => k in local).map(k => [k, local[k]]));
      return { ...prev, [charId]: JSON.stringify({ ...fresh, ...kept }, null, 2) };
    });
  };

  const patchSheet = async (char, before, after) => {
    const sheetPatch = changedKeys(before, after);
    const keys = Object.keys(sheetPatch);
    if (!keys.length) return;
    const { data } = await api.patch(`/admin/characters/${char.id}`, { sheetPatch });
    refreshSheet(char.id, data?.character?.sheet, keys);
  };

  // --- UNIFIED SHEET UPDATER (Handles Trackers, Notes, Active/Reset flags) ---
  const updateSheetData = async (char, updaterFn) => {
    const sheetObj = getSheetObj(char.id);
    let data = {};
    try { data = JSON.parse(JSON.stringify(sheetObj)); }
    catch (e) { alert("Invalid JSON. Please fix syntax errors before updating."); return; }

    data = updaterFn(data);
    setSheetState(char.id, data);

    try {
      await patchSheet(char, sheetObj, data);
    } catch (error) {
      console.error("Auto-save failed:", error);
      alert("Failed to auto-save. Check your connection.");
      setSheetState(char.id, sheetObj); // Revert on fail
    }
  };

  // Tracker Specific logic wrapping the unified updater
  const updateTracker = (char, category, type, delta) => {
    updateSheetData(char, (data) => {
      if (category === 'hunger') {
         data.hunger = Math.max(0, Math.min(5, (data.hunger || 0) + delta));
      } else if (category === 'humanity') {
         if (type === 'value') {
            const current = data.morality?.humanity ?? data.humanity ?? 7;
            const next = Math.max(0, Math.min(10, current + delta));
            data.humanity = next;
            if (!data.morality) data.morality = {};
            data.morality.humanity = next;
         } else if (type === 'stains') {
            data.stains = Math.max(0, Math.min(10, (data.stains || 0) + delta));
         }
      } else {
         if (!data[category]) data[category] = {};
         data[category][type] = Math.max(0, (data[category][type] || 0) + delta);
      }
      return data;
    });
  };



  // --- GLOBAL ACTIONS ---
  const requestGlobalReset = (trackersToReset) => {
    setConfirmDialog({
      title: 'Confirm Global Reset',
      message: `Are you absolutely sure you want to reset ${trackersToReset.join(', ')} for ALL characters? This cannot be undone.`,
      onConfirm: () => resetAllCharacters(trackersToReset)
    });
  };

  const resetAllCharacters = async (trackersToReset) => {
    const updatePromises = baseChars.map(async (c) => {
      const sheetObj = getSheetObj(c.id);
      let data = {};
      try { data = JSON.parse(JSON.stringify(sheetObj)); } catch (e) { return Promise.resolve(); }

      if (trackersToReset.includes('health')) data.health = { superficial: 0, aggravated: 0 };
      if (trackersToReset.includes('willpower')) data.willpower = { superficial: 0, aggravated: 0 };
      if (trackersToReset.includes('hunger')) data.hunger = 1;

      setSheetState(c.id, data);
      return patchSheet(c, sheetObj, data);
    });

    try {
      await Promise.all(updatePromises);
      alert(`Success! ${trackersToReset.join(' and ')} reset for all characters.`);
    } catch (error) { alert("Error saving some characters. Check console."); }
  };

  const runCharAction = async (path, okMsg) => {
    setActionErr('');
    try {
      await api.post(path);
      onChanged?.();
      alert(okMsg);
    } catch (e) {
      setActionErr(e?.response?.data?.error || 'Action failed.');
    }
  };
  const requestRetire = (c) => setConfirmDialog({
    title: 'Retire character',
    message: `Retire ${c.name}? They leave play and any coterie, and ${c.owner} can create a new character. The sheet, domains and history stay; a retired character can be restored later.`,
    onConfirm: () => runCharAction(`/admin/characters/${c.id}/retire`, `${c.name} retired.`),
  });
  const requestRestore = (r) => setConfirmDialog({
    title: 'Restore character',
    message: `Make ${r.name} ${r.display_name}'s current character again? Their current character, if any, is retired in its place. Final Death is cleared; coterie membership is not restored.`,
    onConfirm: () => runCharAction(`/admin/characters/${r.id}/restore`, `${r.name} restored.`),
  });

  const handleToggleActive = (char) => updateSheetData(char, d => { d.is_active = !(d.is_active === true); return d; });
  const handleReset = (char) => { if(window.confirm(`Allow Re-Roll?`)) updateSheetData(char, d => { d.allow_reset = true; return d; }); };
  const handleRevokeReset = (char) => { if(window.confirm(`Revoke Re-Roll?`)) updateSheetData(char, d => { d.allow_reset = false; return d; }); };
  // Any reason, not only Final Death (missing, a player change...). The server
  // archives this character only when the player creates the new one, so the
  // grant can still be revoked until then (back/services/characterRetirement.js).
  const handleAllowNew = (char) => { if (window.confirm(`Let ${char.owner || 'the player'} start a new character? ${char.name} is archived when they create it; until then you can revoke this.`)) updateSheetData(char, d => { d.allow_new_character = true; return d; }); };
  const handleRevokeNew = (char) => { if (window.confirm(`Revoke the new-character permission for ${char.name}?`)) updateSheetData(char, d => { d.allow_new_character = false; return d; }); };

  return (
    <div className={styles.stack12}>
      <div className={styles.row} style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
        <h3 style={{ margin: 0 }}>Characters</h3>

        {filteredChars.length > 0 && (
          <div className={`${styles.alert} ${styles.alertInfo}`} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px', marginBottom: 0 }}>
            <span className={styles.hl} style={{ fontSize: '0.8rem' }}>GLOBAL ACTIONS:</span>
            <button className={`${styles.btn} ${styles.btnGhost} ${styles.btnSmall}`} onClick={() => requestGlobalReset(['health'])}>Heal All</button>
            <button className={`${styles.btn} ${styles.btnGhost} ${styles.btnSmall}`} onClick={() => requestGlobalReset(['willpower'])}>Restore WP</button>
            <button className={`${styles.btn} ${styles.btnGhost} ${styles.btnSmall}`} onClick={() => requestGlobalReset(['hunger'])}>Reset Hunger</button>
            <button className={`${styles.btn} ${styles.btnDanger} ${styles.btnSmall}`} onClick={() => requestGlobalReset(['health', 'willpower', 'hunger'])}>Reset All</button>
          </div>
        )}
      </div>

      <div className={styles.row} style={{ flexWrap: 'wrap', gap: '10px' }}>
        <input type="text" placeholder="Filter by name, clan, or owner..." value={filterText} onChange={e => setFilterText(e.target.value)} className={styles.input} style={{ flex: 1, maxWidth: '400px' }} />
        <select className={styles.select} value={clanFilter} onChange={e => setClanFilter(e.target.value)} style={{ maxWidth: '220px' }}>
          <option value="">All clans</option>
          {clanOptions.map(clan => <option key={clan} value={clan}>{clan} ({clanCounts[clan] || 0})</option>)}
        </select>
        <select className={styles.select} value={sortBy} onChange={e => setSortBy(e.target.value)} style={{ maxWidth: '190px' }}>
          <option value="id">Sort: Character ID</option>
          <option value="name">Sort: Name</option>
          <option value="clan">Sort: Clan</option>
          <option value="xp">Sort: XP (high to low)</option>
        </select>
        <span className={styles.subtle} style={{ marginLeft: 'auto' }}>{filteredChars.length} of {baseChars.length} characters</span>
      </div>

      <div className={styles.characterCardGrid}>
        {filteredChars.map(c => {
          const clanColor = CLAN_COLORS[c.clan] || 'var(--accent-purple)';
          const clanLogoUrl = symlogo(c.clan);
          const sheetObj = getSheetObj(c.id);
          const { maxHealth, maxWillpower, sheetObj: data } = calculateStats(sheetObj);
          const isExpanded = expandedCards.has(c.id);
          const isActive = data.is_active === true;

          return (
            <div
              key={c.id}
              className={`${styles.characterCard} ${!isActive ? styles.charCardInactive : ''}`}
              style={{ '--clan-color': clanColor, '--clan-logo-url': clanLogoUrl ? `url(${clanLogoUrl})` : 'none' }}
            >

              {/* CARD HEADER */}
              <div className={styles.charCardHeader} onClick={() => toggleExpand(c.id)}>
                <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                  <div onClick={(e) => e.stopPropagation()}>
                    <Avatar
                      userId={c.user_id}
                      hasAvatar={c.has_avatar}
                      clan={c.clan}
                      size={48}
                      fallback={symlogo(c.clan) || '/img/ATT-logo(1).webp'}
                      style={{ borderRadius: '50%', flexShrink: 0 }}
                      editable={true}
                    />
                  </div>
                  <div className={styles.cardOwnerInfo}>
                    <div className={styles.charCardOwnerLabel}>
                      Owner: {c.owner} <span className={styles.subtle}>(#{c.id})</span>
                      {!isActive && <span className={styles.charInactiveTag}>INACTIVE</span>}
                    </div>
                    <div className={styles.charCardName}>
                      {c.name}
                      <span className={styles.charCardClanPill} style={{ background: clanColor }}>{c.clan}</span>
                    </div>
                  </div>
                </div>
                <div className={styles.charCardHeaderRight}>
                  {clanLogoUrl && <div className={styles.charCardClanLogo} />}
                  <span className={`${styles.charCardChevron} ${isExpanded ? styles.charCardChevronOpen : ''}`}>▼</span>
                </div>
              </div>

              {/* EXPANDED CONTENT (BODY & FOOTER) */}
              {isExpanded && (
                <>
                  {/* CARD BODY */}
                  <div className={styles.charCardBody}>
                {/* Vitals Summary */}
                {(() => {
                  const bpStats = getBloodPotencyStats(data.blood_potency || 1);
                  return (
                    <div className={styles.charVitalsRow}>
                      <div className={styles.charVitalChip}><b>XP:</b> {c.xp}</div>
                      <div className={styles.charVitalChip}><b>Gen:</b> {data.generation || 'Unset'}</div>
                      <div
                        className={styles.charVitalChip}
                        title={`Surge +${bpStats.surgeBonus}, Mend ${bpStats.mendAmount}, Bane ${bpStats.baneSeverity}, Feeding: ${bpStats.feedingPenalty}`}
                      >
                        <b>BP:</b> {data.blood_potency || 1}
                      </div>
                      <div className={styles.charVitalChip}><b>Sire:</b> {data.sire || 'Unknown'}</div>
                    </div>
                  );
                })()}

                {/* Trackers (Always Visible) */}
                <div className={styles.charTrackersPanel}>
                  <TrackerDisplay label="Health" max={maxHealth} currentObj={data.health || {}} onUpdate={(type, delta) => updateTracker(c, 'health', type, delta)} />
                  <TrackerDisplay label="Willpower" max={maxWillpower} currentObj={data.willpower || {}} onUpdate={(type, delta) => updateTracker(c, 'willpower', type, delta)} />
                  {(() => {
                    const hasMonstrous = Boolean(data.ingrained_discipline_flaw?.active && data.ingrained_discipline_flaw?.flaw_name === 'Monstrous' && Number(data.disciplines?.Oblivion || 0) >= 3);
                    const rawHum = data.morality?.humanity ?? data.humanity ?? 7;
                    const effHum = hasMonstrous ? Math.max(0, rawHum - 3) : rawHum;
                    const humExtra = hasMonstrous ? `(Eff: ${effHum}${effHum < 1 ? ', Repulsive' : ''})` : null;
                    return (
                      <TrackerDisplay
                        label="Humanity"
                        max={10}
                        isValueTracker={true}
                        value={rawHum}
                        stains={data.stains || 0}
                        extraInfo={humExtra}
                        onUpdate={(type, delta) => updateTracker(c, 'humanity', type, delta)}
                      />
                    );
                  })()}
                  <TrackerDisplay label="Hunger" max={5} isValueTracker={true} value={data.hunger || 0} onUpdate={(type, delta) => updateTracker(c, 'hunger', type, delta)} />
                </div>

                  <div className={styles.charExpandedPanel}>

                    {/* Admin Notes Section */}
                    <div className={styles.charSectionBlock}>
                      <h4 className={styles.charSectionTitle} style={{ color: 'var(--color-warn)' }}>Admin Notes (Hidden from Player)</h4>
                      <textarea className={`${styles.textarea} ${styles.charNotesArea}`} value={data.admin_notes || ''} onChange={(e) => updateSheetData(c, d => { d.admin_notes = e.target.value; return d; })} placeholder="Add story notes, warnings, or plot hooks here..." />
                    </div>

                  </div>
              </div>

              {/* CARD FOOTER */}
              <div className={styles.charCardFooter}>
                {/* Primary Actions */}
                <div className={styles.charCardFooterRow}>
                  <button
                    className={`${styles.btn} ${styles.btnPrimary}`}
                    disabled={openingId === c.id}
                    onClick={() => { setOpeningId(c.id); onOpenEditor({ ...c, sheet: getSheetObj(c.id) }); }}
                  >
                    {openingId === c.id ? 'Opening…' : 'Open Editor'}
                  </button>
                  <button className={`${styles.btn} ${styles.btnSecondary}`} onClick={() => generateVTMCharacterSheetPDF(c)}>PDF</button>
                  <button
                    className={`${styles.btn} ${styles.btnSecondary}`}
                    onClick={() => downloadVampireAppJson(c)}
                    title="Download a .json that imports into the Android app Vampire V5 Character Creator"
                  >
                    Vampire App
                  </button>
                </div>

                {/* Secondary Actions */}
                <div className={styles.charCardFooterRow}>
                  <button className={`${styles.btn} ${styles.btnGhost}`} onClick={() => handleToggleActive(c)}>
                    {isActive ? 'Deactivate' : 'Activate'}
                  </button>
                  <button className={`${styles.btn} ${data.allow_reset ? styles.btnGhost : styles.btnWarning}`} onClick={() => data.allow_reset ? handleRevokeReset(c) : handleReset(c)}>
                    {data.allow_reset ? 'Revoke Re-Roll' : 'Allow Re-Roll'}
                  </button>
                  <button
                    className={`${styles.btn} ${data.allow_new_character ? styles.btnGhost : styles.btnWarning}`}
                    onClick={() => data.allow_new_character ? handleRevokeNew(c) : handleAllowNew(c)}
                    title="Lets the player start a new character for any reason (missing, a player change...). This one is archived when they create it."
                  >
                    {data.allow_new_character ? 'Revoke New Character' : 'Allow New Character'}
                  </button>
                  <button className={`${styles.btn} ${styles.btnWarning}`} onClick={() => requestRetire(c)} title="Final Death or leaving play: frees the player to make a new character">Retire</button>                </div>
              </div>
                </>
              )}
            </div>
          );
        })}
      </div>

      {actionErr && <div className={`${styles.alert} ${styles.alertError}`} role="alert">{actionErr}</div>}

      {retired.length > 0 && (
        <details className={styles.charSectionBlock}>
          <summary className={styles.charSectionTitle} style={{ cursor: 'pointer' }}>Retired characters ({retired.length})</summary>
          <div className={styles.stack12} style={{ marginTop: '0.75rem' }}>
            {retired.map(r => (
              <div key={r.id} className={styles.row} style={{ flexWrap: 'wrap', gap: '10px', justifyContent: 'space-between' }}>
                <div>
                  <b>{r.name}</b> <span className={styles.subtle}>{r.clan} (#{r.id}){r.is_deceased ? ' · Final Death' : ''}</span>
                  <div className={styles.subtle}>
                    {r.display_name} &lt;{r.email}&gt; · retired {r.retired_at ? new Date(r.retired_at).toLocaleDateString() : ''}
                  </div>
                </div>
                <div className={styles.row} style={{ gap: '8px' }}>
                  <button className={`${styles.btn} ${styles.btnSecondary}`} onClick={() => onOpenEditor({ id: r.id, owner: `${r.display_name} <${r.email}>` })}>Open</button>
                  <button className={`${styles.btn} ${styles.btnPrimary}`} onClick={() => requestRestore(r)}>Restore</button>
                </div>
              </div>
            ))}
          </div>
        </details>
      )}

      {/* CONFIRM DIALOG */}
      {confirmDialog && (
        <div className={styles.modalBackdrop}>
          <div className={styles.modalCard} style={{ maxWidth: '400px', height: 'auto' }}>
            <div className={styles.modalHeader}>
              <h3 style={{ margin: 0, color: 'var(--color-error)' }}>{confirmDialog.title}</h3>
            </div>
            <div className={styles.modalBody}>
              <p>{confirmDialog.message}</p>
            </div>
            <div className={styles.modalFooter}>
              <button className={`${styles.btn} ${styles.btnSecondary}`} onClick={() => setConfirmDialog(null)}>Cancel</button>
              <button className={`${styles.btn} ${styles.btnDanger}`} onClick={() => { confirmDialog.onConfirm(); setConfirmDialog(null); }}>Confirm</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}