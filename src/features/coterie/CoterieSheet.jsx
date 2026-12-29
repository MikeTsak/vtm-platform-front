// src/features/coterie/CoterieSheet.jsx
//
// The read view of a single coterie: what it is, what its Domain actually
// does at the table, what it owns, and the XP economy that advances it.
//
// The mechanics block is the point of this screen. Before it, a coterie's
// Chasse/Lien/Portillon were three numbers with no stated effect anywhere in
// the app, so the Domain, the whole reason to have a coterie, was invisible.
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import styles from '../../styles/Coteries.module.css';
import Avatar from '../../components/Avatar';
import { formatAthensDateTime } from '../../utils/dateFormatter';
import { Card, Dots, DotPicker, Empty, Modal, Muted, Stat, StatusNotice, Tabs } from './ui';
import {
  CHASSE_SIZE_TABLE,
  CONTRIBUTABLE_BACKGROUNDS,
  COTERIE_BACKGROUNDS,
  COTERIE_FLAWS,
  COTERIE_MERITS,
  DOMAIN_TRAITS,
  DOMAIN_TRAIT_INFO,
  MAX_DOTS,
  NO_DOMAIN_NOTE,
  XP_PER_DOT,
  checkTypeCompliance,
  divisionDifficulty,
  lienBonusDice,
  portillonPenaltyDice,
  xpForDots,
  CHASSE_MERIT_KEYS,
} from '../../data/coterieRules';
import { getDivisionChasse } from '../domains/data/chasseMerits';
import FaGlyph from '../../ui/FaGlyph';

const CATALOGS = {
  domain: null,
  background: Object.fromEntries(Object.entries(COTERIE_BACKGROUNDS).filter(([, d]) => !d.isFlawSide)),
  // Chasse merits are landmarks of a real city, fixed by the Domain: the
  // server refuses to sell them, so the dialog does not offer them.
  merit: Object.fromEntries(Object.entries(COTERIE_MERITS).filter(([k]) => !CHASSE_MERIT_KEYS.has(k))),
};

/* ------------------------------------------------------------------ *
 * Purchase dialog: hybrid funding (coterie bank + personal character XP)
 * ------------------------------------------------------------------ */

function PurchaseDialog({ coterie, personalXp, onClose, onConfirm, busy }) {
  const [kind, setKind] = useState('domain');
  const [key, setKey] = useState('lien');
  const [toDots, setToDots] = useState(1);
  const [fromPersonal, setFromPersonal] = useState(0);

  const catalog = CATALOGS[kind];

  const currentDots = useMemo(() => {
    if (kind === 'domain') return Number(coterie.traits[key]) || 0;
    const list = kind === 'background' ? coterie.backgrounds : coterie.merits;
    const found = (list || []).find((x) => x.key === key);
    return found ? Number(found.dots) || 0 : 0;
  }, [kind, key, coterie]);

  const def = catalog ? catalog[key] : null;
  const min = def && def.min != null ? def.min : 1;
  const max = def && def.max != null ? def.max : MAX_DOTS;

  // A purchase only ever buys upward; V5 gives no refund for dropping a dot,
  // so the floor is always one above what the coterie already holds.
  const lowestBuyable = Math.max(currentDots + 1, kind === 'domain' ? 1 : min);
  const effectiveTo = Math.min(Math.max(toDots, lowestBuyable), kind === 'domain' ? MAX_DOTS : max);
  const cost = xpForDots(currentDots, effectiveTo);

  const bank = Number(coterie.coterie_xp) || 0;
  const personalCap = Math.min(cost, Math.max(0, Number(personalXp) || 0));
  const personal = Math.min(Math.max(0, fromPersonal), personalCap);
  const fromBank = cost - personal;

  const canAfford = fromBank <= bank;
  const alreadyMaxed = currentDots >= (kind === 'domain' ? MAX_DOTS : max);

  const pick = (nextKind) => {
    setKind(nextKind);
    setKey(nextKind === 'domain' ? 'lien' : Object.keys(CATALOGS[nextKind])[0]);
    setToDots(1);
    setFromPersonal(0);
  };

  const options = kind === 'domain'
    ? DOMAIN_TRAITS.filter((t) => t !== 'chasse').map((t) => [t, { name: DOMAIN_TRAIT_INFO[t].name }])
    : Object.entries(catalog).sort((a, b) => a[1].name.localeCompare(b[1].name));

  const bankPct = cost > 0 ? (fromBank / cost) * 100 : 0;
  const personalPct = cost > 0 ? (personal / cost) * 100 : 0;

  return (
    <Modal
      title="Spend coterie XP"
      subtitle={`${XP_PER_DOT} XP per new dot: the V5 Advantage rate.`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={styles.buttonSecondary} onClick={onClose}>Cancel</button>
          <button
            type="button"
            className={styles.buttonPrimary}
            disabled={busy || alreadyMaxed || !canAfford || cost <= 0}
            onClick={() => {
              const name = kind === 'domain' ? DOMAIN_TRAIT_INFO[key].name : def?.name || key;
              const split = personal > 0 ? ` (${fromBank} from the bank, ${personal} from your own sheet)` : ' from the coterie bank';
              if (!window.confirm(`Buy ${name} ${currentDots} → ${effectiveTo} for ${cost} XP${split}? Purchases cannot be refunded.`)) return;
              onConfirm({
                target: { kind, key },
                to_dots: effectiveTo,
                from_bank: fromBank,
                from_personal: personal,
              });
            }}
          >
            {busy ? 'Working…' : `Buy for ${cost} XP`}
          </button>
        </>
      }
    >
      <Tabs
        value={kind}
        onChange={pick}
        tabs={[
          { value: 'domain', label: 'Domain' },
          { value: 'background', label: 'Backgrounds' },
          { value: 'merit', label: 'Merits' }
        ]}
      />

      <div className={styles.dialogTraitList}>
        {options.map(([k, d]) => {
          let curr = 0;
          if (kind === 'domain') curr = Number(coterie.traits[k]) || 0;
          else {
            const list = kind === 'background' ? coterie.backgrounds : coterie.merits;
            const found = (list || []).find((x) => x.key === k);
            curr = found ? Number(found.dots) || 0 : 0;
          }
          
          return (
            <div
              key={k}
              className={styles.dialogTraitItem}
              aria-selected={key === k}
              onClick={() => { setKey(k); setToDots(Math.max(curr + 1, min)); setFromPersonal(0); }}
            >
              <span className={styles.dialogTraitName}>{d.name}</span>
              <span className={styles.dialogTraitCurrent}>
                {curr > 0 ? `Currently ${curr}` : 'Not owned'}
              </span>
            </div>
          );
        })}
      </div>

      <div className={styles.purchaseSummary} style={{ marginTop: '1rem', marginBottom: '0.5rem' }}>
        <DotPicker
          label="Raise to"
          value={effectiveTo}
          min={lowestBuyable}
          max={kind === 'domain' ? MAX_DOTS : max}
          onChange={(val) => setToDots(val)}
          disabled={alreadyMaxed}
        />
      </div>

      {alreadyMaxed && (
        <Muted tone="warn">This is already at its maximum rating.</Muted>
      )}

      {def && def.desc && <Muted className={styles.tightNote}>{def.desc}</Muted>}

      {!alreadyMaxed && (
        <>
          <div className={styles.costRow} style={{ marginTop: '1.5rem' }}>
            <span>Total Cost</span>
            <b>{cost} XP</b>
          </div>

          <div className={styles.fundingTrack}>
            <div className={styles.fundingFill} style={{ width: `${bankPct}%` }} />
            <div className={styles.fundingPersonalFill} style={{ width: `${personalPct}%` }} />
          </div>

          <div className={styles.fundingSplit}>
            <div className={styles.fundingPart} data-over={!canAfford ? 'true' : undefined}>
              <span className={styles.fundingLabel}>Bank XP used</span>
              <b style={{ color: 'var(--success-color, #2ea043)' }}>{fromBank}</b>
              <span className={styles.fundingCap}>of {bank} available</span>
            </div>
            <div className={styles.fundingPart}>
              <span className={styles.fundingLabel}>Personal XP used</span>
              <b style={{ color: 'var(--danger-color, #f85149)' }}>{personal}</b>
              <span className={styles.fundingCap}>of {Math.max(0, Number(personalXp) || 0)} available</span>
            </div>
          </div>

          <label className={styles.field} style={{ marginTop: '1rem' }}>
            <span className={styles.fieldLabel}>
              Adjust personal contribution
            </span>
            <input
              type="range"
              min={0}
              max={personalCap}
              value={personal}
              onChange={(e) => setFromPersonal(Number(e.target.value))}
              className={styles.range}
              disabled={personalCap === 0}
            />
            <span className={styles.fieldHint}>
              {personalCap === 0
                ? 'You have no personal XP to contribute.'
                : 'Drag to pay part of the cost from your own sheet.'}
            </span>
          </label>

          {!canAfford && (
            <Muted tone="error">
              The bank is {fromBank - bank} XP short. Contribute more personal XP, or ask a Storyteller for an award.
            </Muted>
          )}
        </>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 * Contribute dialog: hand a personal Background over to the coterie
 * ------------------------------------------------------------------ */

function contributableEntries(character) {
  const sheet = character?.sheet || {};
  const pool = [
    ...(Array.isArray(sheet.backgrounds) ? sheet.backgrounds : []),
    ...(Array.isArray(sheet.advantages?.merits) ? sheet.advantages.merits : []),
  ];
  return pool.filter((e) => e && CONTRIBUTABLE_BACKGROUNDS[e.id] && Number(e.dots) > 0);
}

function ContributeDialog({ coterie, entries, onClose, onConfirm, busy }) {
  // A background can be held several times (three Havens), so the entry itself is picked.
  const [picked, setPicked] = useState(0);
  const entry = entries[picked];
  const key = entry ? CONTRIBUTABLE_BACKGROUNDS[entry.id] : null;
  const held = (coterie.backgrounds || []).find((b) => b.key === key);
  const heldDots = held ? Number(held.dots) || 0 : 0;
  const given = entry ? Number(entry.dots) || 0 : 0;
  const max = (COTERIE_BACKGROUNDS[key] || {}).max || MAX_DOTS;
  const overflow = heldDots + given > max;

  return (
    <Modal
      title="Contribute a background"
      subtitle="Free: the dots leave your sheet and become the coterie's."
      onClose={onClose}
      footer={
        <>
          <button type="button" className={styles.buttonSecondary} onClick={onClose}>Cancel</button>
          <button
            type="button"
            className={styles.buttonPrimary}
            disabled={busy || !entry || overflow}
            onClick={() => {
              if (!window.confirm(`Give your ${COTERIE_BACKGROUNDS[key]?.name || entry.name} ${given} to ${coterie.name}? It leaves your sheet for good.`)) return;
              onConfirm(entry);
            }}
          >
            {busy ? 'Working…' : 'Contribute'}
          </button>
        </>
      }
    >
      <div className={styles.dialogTraitList}>
        {entries.map((e, i) => {
          const k = CONTRIBUTABLE_BACKGROUNDS[e.id];
          return (
            <div
              key={`${e.id}-${e.instance || 0}-${i}`}
              className={styles.dialogTraitItem}
              aria-selected={picked === i}
              onClick={() => setPicked(i)}
            >
              <span className={styles.dialogTraitName}>{COTERIE_BACKGROUNDS[k]?.name || e.name}</span>
              <span className={styles.dialogTraitCurrent}>Yours: {Number(e.dots) || 0}</span>
            </div>
          );
        })}
      </div>

      {entry && (
        <div style={{ marginTop: '1rem' }}>
          <Muted tone={overflow ? 'error' : 'warn'}>
            {overflow
              ? `The coterie holds ${heldDots}; adding your ${given} would pass the maximum of ${max}.`
              : `The coterie goes from ${heldDots} to ${heldDots + given}, and it is removed from your sheet. This cannot be undone.`}
          </Muted>
        </div>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 * Retainers background: who has a sheet, and where they are managed
 * ------------------------------------------------------------------ */

// Ghoul upkeep state from GET /api/coteries/:id (back/services/ghoulFeeding.js).
const GHOUL_FEEDING_LABEL = { fed: 'fed', hungry: 'needs feeding', starved: 'starved, powers lost' };

function RetainerSheetsNote({ dots, retainers, isMember }) {
  const free = (Number(dots) || 0) - retainers.reduce((n, r) => n + (Number(r.tier) || 0), 0);
  const unfed = retainers.filter((r) => r.feeding && r.feeding !== 'fed');
  return (
    <Muted className={styles.tightNote}>
      {retainers.length > 0 && (
        <>Sheets: {retainers.map((r) => `${r.name} (Tier ${r.tier}${r.domitor_character_id ? `, ghoul${r.feeding ? `, ${GHOUL_FEEDING_LABEL[r.feeding]}` : ''}` : ''})`).join(', ')}. </>
      )}
      {unfed.length > 0 && (
        <>
          <strong>{unfed.map((r) => r.name).join(', ')} need{unfed.length === 1 ? 's' : ''} feeding this cycle.</strong>{' '}
          Any member can feed a coterie ghoul{isMember ? <> on the <Link to="/feeding">Feeding page</Link></> : ''}; if nobody does,
          a random member pays the Rouse Check before the event.{' '}
        </>
      )}
      {free > 0 && `${free} dot${free > 1 ? 's' : ''} without a sheet yet. `}
      {free < 0 && `Sheets use ${-free} more dot(s) than the rating: a Storyteller should review. `}
      Every member sees these sheets. Any member builds, rebuilds or releases a mortal retainer for
      free; a ghoul is managed only by its domitor.{' '}
      {isMember && <Link to="/retainers">Manage on the Retainers page</Link>}
    </Muted>
  );
}

/* ------------------------------------------------------------------ *
 * Sheet
 * ------------------------------------------------------------------ */

export default function CoterieSheet({
  coterie,
  members = [],
  xpLog = [],
  events = [],
  retainers = [],
  domainLabel,
  isAdmin,
  canEdit,
  personalXp,
  myCharacter,
  isMember,
  onEdit,
  onLeave,
  onDelete,
  onAward,
  onPurchase,
  onContribute,
  onDeposit,
  busy,
}) {
  const [showPurchase, setShowPurchase] = useState(false);
  const [showContribute, setShowContribute] = useState(false);
  const contributable = useMemo(() => contributableEntries(myCharacter), [myCharacter]);
  const [awardAmount, setAwardAmount] = useState(3);
  const [depositAmount, setDepositAmount] = useState(3);

  const t = coterie.traits || { chasse: 0, lien: 0, portillon: 0 };
  const hasDomain = coterie.domain_id != null;
  const difficulty = divisionDifficulty(coterie.domain_id);
  const lien = lienBonusDice(t.lien);
  const portillon = portillonPenaltyDice(t.portillon);

  const domainChasse = useMemo(() => {
    if (coterie.domain_id == null) return [];
    return getDivisionChasse(coterie.domain_id);
  }, [coterie.domain_id]);

  const customMerits = useMemo(() => {
    return (coterie.merits || []).filter((m) => !CHASSE_MERIT_KEYS.has(m.key));
  }, [coterie.merits]);

  const compliance = useMemo(
    () => checkTypeCompliance({
      required: coterie.required,
      traits: t,
      backgrounds: coterie.backgrounds || [],
    }),
    [coterie.required, t, coterie.backgrounds]
  );

  const budget = coterie.budget || { pool: { total: 0 }, spend: { total: 0 }, remaining: 0 };

  return (
    <div className={styles.sheet}>
      <Card
        title={coterie.name}
        subtitle={[coterie.type || 'Custom coterie', hasDomain ? domainLabel : 'No Domain']
          .filter(Boolean).join(' · ')}
        actions={
          <div className={styles.cardActionRow}>
            {canEdit && (
              <button type="button" className={styles.buttonSecondary} onClick={onEdit}>Edit</button>
            )}
            {isMember && onLeave && (
              <button
                type="button"
                className={styles.dangerButton}
                onClick={onLeave}
                disabled={busy}
              >
                Leave coterie
              </button>
            )}
            {isAdmin && (
              <button type="button" className={styles.dangerButton} onClick={onDelete}>Delete</button>
            )}
          </div>
        }
      >
        {coterie.concept && <p className={styles.concept}>{coterie.concept}</p>}
        <StatusNotice coterie={coterie} />
        {coterie.rules_override && (
          <Muted tone="warn">
            A Storyteller has flagged this coterie as an approved exception to the point rules.
          </Muted>
        )}
        {Array.isArray(events) && events.length > 0 && (
          <div className={styles.coterieEventsBox}>
            <div className={styles.coterieEventsHeader}>
              <i className="fa-solid fa-clock-rotate-left" />
              <span>Recent Activity</span>
            </div>
            <ul className={styles.coterieEventsList}>
              {events.map((ev) => (
                <li key={ev.id} className={styles.coterieEventItem}>
                  <span className={styles.coterieEventText}>
                    {ev.note || (ev.kind === 'member_left' ? `${ev.target_name || 'Character'} left the coterie` : ev.target_name || 'Event')}
                  </span>
                  <span className={styles.coterieEventTime}>
                    {formatAthensDateTime(ev.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      {/* ---- What the Domain actually does ---- */}
      <Card
        title="Domain"
        subtitle={hasDomain ? domainLabel : 'This coterie holds no Domain'}
      >
        {!hasDomain ? (
          <Muted>{NO_DOMAIN_NOTE}</Muted>
        ) : (
          <>
            <div className={styles.statRow}>
              <Stat
                label="Hunting Difficulty"
                value={difficulty == null ? 'None' : `${difficulty}/7`}
                hint={difficulty == null ? 'Unknown division: the Storyteller sets it' : 'set by the division'}
                tone={difficulty != null && difficulty <= 3 ? 'good' : undefined}
              />
              <Stat
                label="Lien bonus"
                value={lien > 0 ? `+${lien}` : 'None'}
                unit={lien > 0 ? 'dice' : undefined}
                hint="interacting, finding, investigating locally"
              />
              <Stat
                label="Portillon"
                value={portillon > 0 ? `−${portillon}` : 'None'}
                unit={portillon > 0 ? 'dice' : undefined}
                hint="to a foe entering or surveilling"
              />
            </div>

            <ul className={styles.traitList}>
              {DOMAIN_TRAITS.map((k) => {
                const info = DOMAIN_TRAIT_INFO[k];
                return (
                  <li key={k} className={styles.traitRow}>
                    <div className={styles.traitHead}>
                      <span className={styles.traitName}>{info.name}</span>
                      <Dots value={t[k]} label={info.name} />
                    </div>
                    <Muted className={styles.tightNote}>{info.rule}</Muted>
                    {k === 'chasse' && (
                      <Muted className={styles.tightNote}>
                        <b>Fixed by the division.</b> Chasse is never bought, contributed or removed.
                      </Muted>
                    )}
                    {k === 'chasse' && t.chasse > 0 && (
                      <Muted className={styles.tightNote}>
                        <b>Roughly this size:</b> {CHASSE_SIZE_TABLE[t.chasse]}
                      </Muted>
                    )}
                    {t[k] > 0 && info.caveat && (
                      <Muted className={styles.caveat}>{info.caveat}</Muted>
                    )}
                  </li>
                );
              })}
            </ul>

            {domainChasse.length > 0 && (
              <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid var(--border-color)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem', flexWrap: 'wrap', gap: '4px' }}>
                  <span style={{ fontSize: '0.82rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>
                    Domain Chasse Merits
                  </span>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    Fixed territory features: 0 XP cost
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  {domainChasse.map((m) => (
                    <div
                      key={m.key}
                      style={{
                        display: 'flex',
                        gap: '10px',
                        padding: '10px',
                        borderRadius: '10px',
                        background: `color-mix(in srgb, ${m.color} 8%, var(--bg-color))`,
                        border: `1px solid color-mix(in srgb, ${m.color} 30%, var(--border-color))`,
                      }}
                    >
                      <span
                        style={{
                          flexShrink: 0,
                          width: '30px',
                          height: '30px',
                          borderRadius: '8px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          background: `color-mix(in srgb, ${m.color} 20%, transparent)`,
                          color: m.color,
                        }}
                      >
                        <FaGlyph icon={m.icon} size={15} />
                      </span>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-color)' }}>{m.name}</span>
                          <Dots value={m.dots} />
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 10px', fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                          <span style={{ color: `color-mix(in srgb, ${m.color} 70%, var(--text-color))`, fontWeight: 600 }}>
                            {m.resonances.join(', ')} resonance
                          </span>
                          {m.favours?.length > 0 && (
                            <span style={{ color: 'var(--text-muted)' }}>
                              favours {m.favours.join(', ')}
                            </span>
                          )}
                        </div>
                        {m.note && (
                          <p style={{ margin: '3px 0 0', fontSize: '0.76rem', fontStyle: 'italic', lineHeight: 1.4, color: 'var(--text-color)' }}>
                            {m.note}
                          </p>
                        )}
                        <p style={{ margin: '2px 0 0', fontSize: '0.72rem', lineHeight: 1.45, color: 'var(--text-muted)' }}>
                          {m.description}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      {/* ---- Holdings ---- */}
      <div className={styles.twoUp}>
        <Card
          title="Coterie Backgrounds"
          subtitle="Held in common: nobody takes them when they leave"
          actions={isMember && contributable.length > 0 ? (
            <button
              type="button"
              className={styles.buttonSecondary}
              onClick={() => setShowContribute(true)}
              disabled={busy}
            >
              Contribute yours
            </button>
          ) : null}
        >
          {(coterie.backgrounds || []).length === 0 ? (
            <Empty>None.</Empty>
          ) : (
            <ul className={styles.holdingList}>
              {coterie.backgrounds.map((b) => {
                const def = COTERIE_BACKGROUNDS[b.key];
                return (
                  <li key={b.key} className={styles.holdingItem}>
                    <div className={styles.holdingHead}>
                      <span className={styles.holdingName}>{def ? def.name : b.name}</span>
                      <Dots value={b.dots} />
                    </div>
                    {b.note && <Muted className={styles.tightNote}>{b.note}</Muted>}
                    {def && def.desc && <Muted className={styles.caveat}>{def.desc}</Muted>}
                    {b.key === 'retainers' && (
                      <RetainerSheetsNote dots={b.dots} retainers={retainers} isMember={isMember} />
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card title="Coterie Merits">
          {customMerits.length === 0 ? (
            <Empty>None.</Empty>
          ) : (
            <ul className={styles.holdingList}>
              {customMerits.map((m) => {
                const def = COTERIE_MERITS[m.key];
                return (
                  <li key={m.key} className={styles.holdingItem}>
                    <div className={styles.holdingHead}>
                      <span className={styles.holdingName}>
                        {def ? def.name : m.name}
                        {m.note && <span className={styles.chip}>{m.note}</span>}
                      </span>
                      <Dots value={m.dots} />
                    </div>
                    {def && def.desc && <Muted className={styles.caveat}>{def.desc}</Muted>}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Coterie Flaws" subtitle="These granted the pool its extra dots">
        {(coterie.flaws || []).length === 0 ? (
          <Empty>None.</Empty>
        ) : (
          <ul className={styles.holdingList}>
            {coterie.flaws.map((f) => {
              const def = COTERIE_FLAWS[f.key];
              return (
                <li key={f.key} className={styles.holdingItem}>
                  <div className={styles.holdingHead}>
                    <span className={styles.holdingName}>{def ? def.name : f.name}</span>
                    <Dots value={f.dots} />
                  </div>
                  {def && def.desc && <Muted className={styles.caveat}>{def.desc}</Muted>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {/* ---- Roster ---- */}
      <Card title="Members" subtitle={`${members.length} Kindred`}>
        <ul className={styles.roster}>
          {members.map((m) => (
            <li key={m.user_id} className={styles.rosterItem}>
              <div className={styles.rosterAvatar}>
                <Avatar userId={m.user_id} size="100%" style={{ width: '100%', height: '100%' }} />
              </div>
              <div>
                <div className={styles.rosterName}>{m.character_name || m.display_name}</div>
                {m.clan && <div className={styles.rosterClan}>{m.clan}</div>}
              </div>
            </li>
          ))}
        </ul>
      </Card>

      {/* ---- Creation budget + type compliance ---- */}
      <Card title="Creation pool" subtitle="What the coterie was built with">
        <div className={styles.statRow}>
          <Stat label="Pool" value={budget.pool.total} hint={`${budget.pool.base} from members · ${budget.pool.bonus} contributed · ${budget.pool.advancement || 0} added after creation · ${budget.pool.fromFlaws} from Flaws`} />
          <Stat label="Spent" value={budget.spend.total} hint={`${budget.spend.domain} Domain · ${budget.spend.backgrounds} Backgrounds · ${budget.spend.merits} Merits`} />
          <Stat
            label="Remaining"
            value={budget.remaining}
            tone={budget.remaining < 0 ? 'bad' : budget.remaining > 0 ? 'warn' : 'good'}
            hint={budget.remaining > 0 ? 'unspent dots' : budget.remaining < 0 ? 'overspent' : 'fully allocated'}
          />
        </div>

        {coterie.type && !compliance.compliant && (
          <div className={styles.complianceBox}>
            <Muted tone="warn">
              <b>Drifted from the {coterie.type} type.</b> That is allowed, a troupe may trade a type’s
              listed dots for something else, but for reference it is short:
            </Muted>
            <ul className={styles.issueListWarn}>
              {compliance.unmet.map((u, i) => (
                <li key={i}>{u.label}: has {u.have}, the type lists {u.needed}</li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      {/* ---- XP ---- */}
      <Card
        title="Coterie XP"
        subtitle="Raise Domain traits, Backgrounds and Merits after creation"
        actions={<span className={styles.bankPill}>{coterie.coterie_xp} XP</span>}
      >
        <Muted className={styles.tightNote}>
          Advancement costs {XP_PER_DOT} XP per new dot. Spend from the coterie bank, top it up from your
          own character’s XP, or split the cost between the two. Any member can deposit personal XP
          into the bank; deposits are one-way.
        </Muted>

        <div className={styles.cardActionRow}>
          {canEdit && (
            <button
              type="button"
              className={styles.buttonPrimary}
              onClick={() => setShowPurchase(true)}
              disabled={busy}
            >
              Spend XP
            </button>
          )}
          {isMember && (
            <div className={styles.awardRow}>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                className={styles.inputSmall}
                value={depositAmount}
                onChange={(e) => setDepositAmount(Math.trunc(Number(e.target.value || 0)))}
                aria-label="Personal XP to deposit"
              />
              <button
                type="button"
                className={styles.buttonSecondary}
                disabled={busy || depositAmount < 1 || depositAmount > (Number(personalXp) || 0)}
                title={`You have ${Number(personalXp) || 0} personal XP. Deposits are one-way.`}
                onClick={() => {
                  if (window.confirm(`Move ${depositAmount} XP from your character into the coterie bank? Deposits cannot be taken back.`)) {
                    onDeposit(depositAmount);
                  }
                }}
              >
                Deposit to bank
              </button>
            </div>
          )}
          {isAdmin && (
            <div className={styles.awardRow}>
              <input
                type="number"
                inputMode="numeric"
                className={styles.inputSmall}
                value={awardAmount}
                onChange={(e) => setAwardAmount(Number(e.target.value || 0))}
                aria-label="XP to award"
              />
              <button
                type="button"
                className={styles.buttonSecondary}
                disabled={busy || !awardAmount}
                onClick={() => onAward(awardAmount)}
              >
                Award
              </button>
              <button
                type="button"
                className={styles.buttonSecondary}
                disabled={busy || !awardAmount}
                onClick={() => onAward(-Math.abs(awardAmount))}
              >
                Deduct
              </button>
            </div>
          )}
        </div>

        {xpLog.length > 0 && (
          <details className={styles.ledger}>
            <summary className={styles.summaryLink}>Ledger ({xpLog.length})</summary>
            <ul className={styles.ledgerList}>
              {xpLog.map((row) => {
                // No XP moves on these: membership, dormancy, dissolution, contributions taken back.
                if (row.kind === 'member_left' || row.kind === 'status' || row.kind === 'revoked') {
                  const icon = row.kind === 'member_left' ? 'fa-user-minus' : row.kind === 'revoked' ? 'fa-rotate-left' : 'fa-hourglass-half';
                  return (
                    <li key={row.id} className={styles.ledgerRow}>
                      <span className={styles.ledgerAmount} data-sign="event">
                        <i className={`fa-solid ${icon}`} />
                      </span>
                      <span className={styles.ledgerBody}>
                        <span className={styles.ledgerTitle}>
                          {row.note || `${row.target_name || 'Character'} left the coterie`}
                        </span>
                        <span className={styles.ledgerMeta}>
                          {formatAthensDateTime(row.created_at)}
                        </span>
                      </span>
                    </li>
                  );
                }
                const total = row.kind === 'deposit'
                  ? Number(row.bank_delta) || 0
                  : (Number(row.bank_delta) || 0) + (Number(row.personal_delta) || 0);
                return (
                  <li key={row.id} className={styles.ledgerRow}>
                    <span className={styles.ledgerAmount} data-sign={total >= 0 ? 'plus' : 'minus'}>
                      {total >= 0 ? '+' : ''}{total}
                    </span>
                    <span className={styles.ledgerBody}>
                      <span className={styles.ledgerTitle}>
                        {row.kind === 'spend'
                          ? `${row.target_name} ${row.from_dots} → ${row.to_dots}`
                          : row.kind === 'contribute'
                            ? `${row.target_name} contributed ${row.from_dots} → ${row.to_dots}`
                            : row.kind === 'deposit' ? 'Member deposit'
                              : row.kind === 'award' ? 'Storyteller award' : 'Adjustment'}
                      </span>
                      {row.kind === 'spend' && Number(row.personal_delta) !== 0 && (
                        <span className={styles.ledgerMeta}>
                          {Math.abs(row.bank_delta)} from bank · {Math.abs(row.personal_delta)} personal
                        </span>
                      )}
                      {row.note && <span className={styles.ledgerMeta}>{row.note}</span>}
                      <span className={styles.ledgerMeta}>
                        {formatAthensDateTime(row.created_at)}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </details>
        )}
      </Card>

      {showContribute && (
        <ContributeDialog
          coterie={coterie}
          entries={contributable}
          busy={busy}
          onClose={() => setShowContribute(false)}
          onConfirm={async (entry) => {
            const ok = await onContribute(entry);
            if (ok) setShowContribute(false);
          }}
        />
      )}

      {showPurchase && (
        <PurchaseDialog
          coterie={coterie}
          personalXp={personalXp}
          busy={busy}
          onClose={() => setShowPurchase(false)}
          onConfirm={async (payload) => {
            const ok = await onPurchase(payload);
            if (ok) setShowPurchase(false);
          }}
        />
      )}
    </div>
  );
}
