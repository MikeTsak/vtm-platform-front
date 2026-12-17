// Το Ηλύσιο του Κίωνα Φραγκαή: the snow game's weekend house (back/services/snowElysium.js,
// /api/snow/ely). Full screen like the casino and the Κάλαντα. The player lets creatures in,
// wing by wing; the server settles their work and the damage they do. Everything shown here
// is the server's, the roster's preview included (GET /snow/ely?wing=i runs the server's own admit and
// rates for everyone outside): the only maths on this side is the ticking between polls.
// Art: sprite-stacked sheets baked by front/scripts/elysium_sprites.py into /voxels/.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import api, { formatApiError } from '../core/api';
import { fmtSnow } from './snowArt';
import { sfx } from './snowSynth';
import SnowElysiumHouse from './SnowElysiumHouse';
import css from '../styles/SnowElysium.module.css';

const ART = '/voxels/';
const KINDS = [
  { id: 'all', name: 'Όλοι' },
  { id: 'greek', name: 'Όλυμπος' },
  { id: 'vampire', name: 'Βρικόλακες' },
  { id: 'xmas', name: 'Χριστούγεννα' },
  { id: 'folk', name: 'Λαογραφία' },
  { id: 'beast', name: 'Θηρία & Μάγοι' },
];
const WING_ICON = { forge: 'hardware', yard: 'ac_unit', cellar: 'wine_bar', hall: 'account_balance', tower: 'fort' };
const POLL_MS = 60e3;

function loadFont() {
  if (document.getElementById('snow-carol-font')) return;
  const l = document.createElement('link');
  l.id = 'snow-carol-font';
  l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=GFS+Didot&family=Commissioner:wght@400;600;800&display=swap';
  document.head.appendChild(l);
}

let manifestP = null;
const loadManifest = () => (manifestP ||= fetch(`${ART}manifest.json`).then((r) => r.json()).catch(() => null));

// A resident from the shared thumbnail atlas (one image for all of them), feet on the parent's anchor.
function Thumb({ id, man, k = 1 }) {
  const m = man?.creatures?.[id];
  if (!m) return null;
  const { cols, h, ay } = man.thumb;
  return (
    <span
      className={css.sprite}
      style={{
        width: man.fw * k, height: h * k, marginLeft: -m.ax * k, marginTop: -ay * k,
        backgroundImage: `url(${ART}thumbs.png)`, backgroundSize: `${man.fw * cols * k}px auto`,
        backgroundPosition: `${-(m.i % cols) * man.fw * k}px ${-Math.floor(m.i / cols) * h * k}px`,
      }}
      aria-hidden="true"
    />
  );
}

// A resident turning slowly in place (its own sheet, standing pose, all directions).
function Turn({ id, man, k = 2 }) {
  const m = man?.creatures?.[id];
  if (!m) return null;
  return (
    <span
      className={`${css.sprite} ${css.turn}`}
      style={{
        width: man.fw * k, height: m.fh * k, marginLeft: -m.ax * k, marginTop: -m.ay * k,
        backgroundImage: `url(${ART}${id}.png)`, backgroundSize: `${man.fw * man.dirs * k}px ${m.fh * man.poses.length * k}px`,
        '--strip': `${-man.fw * man.dirs * k}px`,
      }}
      aria-hidden="true"
    />
  );
}

// ---- the pair rules, read from the catalog the server sends (names only: no maths here) ------
const matches = (x, c) => (x[0] === '#' ? !!c.tags?.includes(x.slice(1)) : x === c.id);
const pairHit = (r, p, q) => (matches(r.a, p) && matches(r.b, q)) || (matches(r.a, q) && matches(r.b, p));
const ruleOf = (list, p, q) => list.find((r) => pairHit(r, p, q)) || null;
const STILL_ICON = { stone: 'block', pig: 'savings', eaten: 'restaurant', needs: 'hourglass_empty', near: 'swap_vert', night: 'dark_mode' };

// who (by name) a rule list says this creature can't stand / works well with
function partners(cat, list, c) {
  return list.flatMap((r) => {
    const other = matches(r.a, c) ? r.b : matches(r.b, c) ? r.a : null;
    if (!other) return [];
    const names = other[0] === '#' ? cat.creatures.filter((o) => o.id !== c.id && matches(other, o)).map((o) => o.name) : [cat.byId[other]?.name];
    return names.filter(Boolean).map((name) => ({ name, why: r.why }));
  });
}

const when = (ms) => new Date(ms).toLocaleString('el-GR', { weekday: 'long', hour: '2-digit', minute: '2-digit' });
const perHour = (n) => `${fmtSnow(Math.round(n))}/ώρα`;

export default function SnowElysium({ setGs, run, sound, onLeave }) {
  const [data, setData] = useState(null);
  const [at, setAt] = useState(Date.now());
  const [now, setNow] = useState(Date.now());
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [man, setMan] = useState(null);
  const [sheet, setSheet] = useState(null); // { slot: wingIndex } | { res: id }
  const [kind, setKind] = useState('all');

  const load = useCallback((wing) => api.get('/snow/ely', { params: Number.isInteger(wing) ? { wing } : {} })
    .then(({ data: d }) => { setData(d); setAt(Date.now()); setErr(''); })
    .catch((e) => setErr(formatApiError(e, 'Το Ηλύσιο είναι κλειστό τώρα.'))), []);
  useEffect(() => { loadFont(); loadManifest().then(setMan); load(); }, [load]);
  const slot = sheet && 'slot' in sheet ? sheet.slot : null;
  useEffect(() => { // the roster's preview comes with the poll while it is open
    if (slot != null) load(slot);
    const t = setInterval(() => load(slot ?? undefined), POLL_MS);
    return () => clearInterval(t);
  }, [load, slot]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      if (sheet) setSheet(null);
      else onLeave();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [sheet, onLeave]);

  const cat = useMemo(() => (data ? { ...data, byId: Object.fromEntries(data.creatures.map((c) => [c.id, c])) } : null), [data]);
  const house = data?.house;

  const act = (body, okSound = 'chime') => {
    if (busy) return;
    setBusy(true);
    setErr('');
    run(async () => {
      try {
        const { data: d } = await api.post('/snow/ely', body);
        setGs(d);
        setData((old) => ({ ...old, ...d.ely, preview: null, balance: d.balance }));
        setAt(Date.now());
        setSheet(null);
        sfx(okSound, sound);
      } catch (e) {
        setErr(formatApiError(e, 'Δεν έγινε.'));
        if (e?.response?.data?.balance != null) setGs(e.response.data);
      }
      setBusy(false);
    });
  };

  // the strike: before / on / over, and what it does to the house right now
  const st = data?.strike;
  const phase = !st ? null : now < st.from_ms ? 'before' : now < st.until_ms ? 'on' : 'after';
  const open = data?.open && now < (data.close_ms ?? Infinity);
  const hrs = open ? Math.max(0, now - at) / 3600e3 : 0; // the server's rates already carry the strike's pay and party
  const liveDamage = (w) => Math.min(100, w.damage + w.chaos * hrs);
  const liveEarned = house ? house.earned + house.income * hrs : 0;

  const balance = data?.balance ?? 0;
  const liveHouse = useMemo(() => (house ? { ...house, wings: house.wings.map((w) => ({ ...w, damage: liveDamage(w) })) } : null), [house, now]); // eslint-disable-line react-hooks/exhaustive-deps
  const housed = house ? house.wings.flatMap((w) => w.ids) : [];

  return createPortal(
    <div className={css.night} lang="el" role="dialog" aria-modal="true" aria-label="Το Ηλύσιο του Κίωνα Φραγκαή">
      <div className={css.snow} aria-hidden="true">{Array.from({ length: 24 }, (_, i) => <i key={i} style={{ '--x': `${(i * 41) % 100}%`, '--d': `${7 + (i % 6)}s`, '--delay': `${-(i * 0.9)}s` }} />)}</div>
      <header className={css.top}>
        <button type="button" className={css.back} onClick={sheet ? () => setSheet(null) : onLeave}>
          <span className="material-symbols-outlined">arrow_back</span>
          <span>{sheet ? 'Πίσω' : 'Στο χιόνι'}</span>
        </button>
        <h1 className={css.title}>Το Ηλύσιο <small>του Κίωνα Φραγκαή</small></h1>
        <span className={css.purse}><span className="material-symbols-outlined">ac_unit</span>{fmtSnow(Math.floor(balance))}</span>
      </header>
      {err && <p className={css.err} role="alert">{err}</p>}

      {st && phase !== 'after' && (
        <p className={`${css.strike} ${phase === 'on' ? css.strikeOn : ''}`}>
          <span className="material-symbols-outlined">campaign</span>
          {phase === 'before'
            ? <>Απεργία {when(st.from_ms)} έως {when(st.until_ms)}: οι ένοικοι θα δουλεύουν στο {Math.round(st.pay * 100)}% και, με όλη την πόλη μέσα να γιορτάζει, θα σπάνε ×{data.rules.party}.</>
            : <>ΑΠΕΡΓΙΑ ως {when(st.until_ms)}. Δουλεύουν στο {Math.round(st.pay * 100)}% και σπάνε ×{data.rules.party}. Επισκευές τώρα, αλλιώς πάρτι μέχρι το πρωί.</>}
        </p>
      )}

      {!data && !err && <p className={css.hint}>Ανοίγουν οι πόρτες...</p>}
      {cat && !house && open && <Founding cat={cat} man={man} balance={balance} busy={busy} onFound={(tier) => act({ action: 'found', tier }, 'jingle')} />}
      {cat && !open && !house && <p className={css.hint}>Το Ηλύσιο έκλεισε.</p>}

      {cat && house && (
        <>
          <section className={css.ledger} aria-label="Λογαριασμός">
            <div><span>Βγάζουν</span><b>{perHour(house.income)}</b></div>
            <div><span>Καθάρισαν</span><b>{fmtSnow(Math.floor(liveEarned))}</b></div>
            <div><span>Πλήρωσες</span><b>{fmtSnow(house.spent)}</b></div>
            <div><span>Καθαρό</span><b className={liveEarned - house.spent >= 0 ? css.up : css.down}>{fmtSnow(Math.floor(liveEarned - house.spent))}</b></div>
          </section>
          {!open && <p className={css.hint}>Το Ηλύσιο έκλεισε. Οι ένοικοι γύρισαν σπίτια τους. Αυτό που καθάρισαν μένει στο χιόνι σου.</p>}
          {data.union && <p className={css.small}><span className="material-symbols-outlined">handshake</span> Μέλος του σωματείου: είσοδος {Math.round(data.rules.union * 100)}% φθηνότερη.</p>}
          <div className={css.houseWrap}>
            <SnowElysiumHouse
              house={liveHouse} man={man} byId={cat.byId} party={phase === 'on'} closed={!open}
              onPick={(id) => setSheet({ res: id })}
              onRoom={(id) => { const i = house.wings.findIndex((w) => w.id === id); if (open && i >= 0 && house.wings[i].free > 0) setSheet({ slot: i }); }}
              label={`Το Ηλύσιο: ${housed.length} ένοικοι. Τα δωμάτια και οι ένοικοι είναι και στη λίστα από κάτω.`}
            />
          </div>
          <p className={css.small}>Πάτα έναν ένοικο για την καρτέλα του, ή ένα δωμάτιο με ελεύθερο κρεβάτι για να βάλεις κάποιον μέσα.</p>
          <div className={css.wings}>
            {liveHouse.wings.map((w, i) => {
              const d = w.damage;
              const name = (id) => cat.byId[id]?.name || id;
              return (
                <article key={w.id} className={`${css.wing} ${css[w.id]}`}>
                  <header className={css.wingHead}>
                    <span className="material-symbols-outlined">{WING_ICON[w.id]}</span>
                    <h2>{w.name}</h2>
                    <b>{perHour(w.work * (1 - d / 100))}</b>
                  </header>
                  <div className={css.residents}>
                    {w.ids.map((id) => (
                      <button key={id} type="button" className={css.resident} onClick={() => setSheet({ res: id })}>
                        <span className={css.mini}><Thumb id={id} man={man} /></span>{name(id)}
                      </button>
                    ))}
                    {open && Array.from({ length: Math.max(0, w.free) }, (_, j) => (
                      <button key={`e${j}`} type="button" className={css.freeBed} onClick={() => setSheet({ slot: i })} aria-label={`Ελεύθερο κρεβάτι: ${w.name}`}>
                        <span className="material-symbols-outlined">add</span>
                      </button>
                    ))}
                  </div>
                  <div className={css.meter} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(d)} aria-label="Ζημιές">
                    <i style={{ width: `${d}%` }} />
                    <span>{d >= 100 ? 'Κατεστραμμένο: δεν δουλεύει' : `Ζημιές ${Math.round(d)}%`}{w.chaos > 0 && d < 100 ? ` · +${w.chaos.toFixed(1)}/ώρα` : ''}</span>
                  </div>
                  {(w.beefs.length > 0 || w.friends.length > 0 || w.still?.length > 0) && (
                    <ul className={css.relations}>
                      {w.still?.map((s) => (
                        <li key={`s${s.id}`} className={css.stoneTxt}>
                          <span className="material-symbols-outlined">{STILL_ICON[s.why] || 'block'}</span>{s.text}
                        </li>
                      ))}
                      {w.beefs.map((b) => <li key={`b${b.a}${b.b}`} className={css.beef}><span className="material-symbols-outlined">bolt</span>{b.why}</li>)}
                      {w.friends.map((f) => <li key={`f${f.a}${f.b}`} className={css.friend}><span className="material-symbols-outlined">favorite</span>{f.why}</li>)}
                    </ul>
                  )}
                  {open && w.repair > 0 && d >= 1 && (
                    <button type="button" className={css.repair} disabled={busy || w.repair > balance} onClick={() => act({ action: 'repair', wing: i }, 'jingle')}>
                      <span className="material-symbols-outlined">construction</span> Επισκευή: {fmtSnow(w.repair)}
                    </button>
                  )}
                </article>
              );
            })}
          </div>
          <Rules cat={cat} />
        </>
      )}

      {sheet && cat && house && (
        <div className={css.scrim} onClick={() => setSheet(null)}>
          <section className={css.sheet} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            {'slot' in sheet
              ? <Roster cat={cat} man={man} house={house} wing={sheet.slot} housed={housed} balance={balance} kind={kind} setKind={setKind}
                  busy={busy} preview={data.preview?.wing === sheet.slot ? data.preview.by : null} onAdmit={(id) => act({ action: 'admit', id, wing: sheet.slot })} />
              : <Resident cat={cat} man={man} house={house} id={sheet.res} busy={busy} open={open}
                  onMove={(wing) => act({ action: 'move', id: sheet.res, wing }, 'knock')} onEvict={() => act({ action: 'evict', id: sheet.res }, 'knock')} />}
            <button type="button" className={css.close} onClick={() => setSheet(null)}>Κλείσε</button>
          </section>
        </div>
      )}
    </div>,
    document.body,
  );
}

function Founding({ cat, man, balance, busy, onFound }) {
  const [tier, setTier] = useState(1);
  return (
    <section className={css.found}>
      <div className={css.crowd} aria-hidden="true">
        <div className={css.parade}>{[...cat.creatures, ...cat.creatures].map((c, i) => <span key={i} className={css.crowdOne} style={{ '--i': i }}><Thumb id={c.id} man={man} /></span>)}</div>
      </div>
      <p className={css.lead}>
        Βρυκόλακες, θεοί του Ολύμπου, Καλικάντζαροι και ο Άγιος Βασίλης ήρθαν στην Αθήνα για να μαζέψουν χιόνι, Παρασκευή ως Κυριακή.
        Χρειάζονται κρεβάτι. Εσύ αποφασίζεις ποιος μπαίνει, πού μένει και με ποιον.
      </p>
      <ul className={css.how}>
        <li><span className="material-symbols-outlined">block</span>Κάποιοι δεν μένουν ποτέ μαζί: βρικόλακας και λυκάνθρωπος, ο Ήλιος και ό,τι δαγκώνει.</li>
        <li><span className="material-symbols-outlined">bolt</span>Κάποιοι μαλώνουν: μένουν, αλλά η πτέρυγα σπάει γρηγορότερα.</li>
        <li><span className="material-symbols-outlined">favorite</span>Οι φίλοι δουλεύουν καλύτερα μαζί, και κάθε πλάσμα έχει μια πτέρυγα που αγαπά.</li>
        <li><span className="material-symbols-outlined">lock</span>Κάποιοι δεν φεύγουν ποτέ, ούτε αλλάζουν δωμάτιο.</li>
        <li><span className="material-symbols-outlined">person</span>Κάποιοι θέλουν δωμάτιο μόνοι τους: η Μέδουσα δουλεύει για τρεις, αλλά όποιος μένει μαζί της γίνεται άγαλμα.</li>
        <li><span className="material-symbols-outlined">group</span>Άλλοι δουλεύουν μόνο αν στο δωμάτιο είναι κάποιος συγκεκριμένος: η Ηχώ δεν κάνει τίποτα χωρίς τον Νάρκισσο.</li>
        <li><span className="material-symbols-outlined">auto_awesome</span>Και καθένας έχει το δικό του χάρισμα: η Κίρκη κάνει τους συγκατοίκους γουρούνια, ο Μίδας χρυσάφι, ο Κρόνος καταπίνει, η Μόρα ξυπνάει μόνο στο πάρτι, και το Γαλάζιο Ρόδο ανθίζει μόνο όταν Evander και Halanor μένουν μαζί.</li>
        <li><span className="material-symbols-outlined">construction</span>Η ζημιά κόβει τη δουλειά. Η επισκευή θέλει χιόνι.</li>
      </ul>
      <h2 className={css.label}>Πόσο μεγάλο Ηλύσιο;</h2>
      <p className={css.small}>Όλα (είσοδος, δουλειά, επισκευές) είναι κομμάτι του κεφαλαίου του σπιτιού. Μεγαλύτερο σπίτι: μεγαλύτερο ρίσκο, μεγαλύτερο κέρδος. Το μέγεθος δεν αλλάζει μετά.</p>
      <div className={css.tiers} role="radiogroup" aria-label="Μέγεθος">
        {cat.tiers.map((t) => {
          const S = Math.floor(balance * t.share);
          const ok = S >= cat.min_s;
          return (
            <button key={t.id} type="button" role="radio" aria-checked={tier === t.id} disabled={!ok}
              className={tier === t.id ? css.tierOn : css.tier} onClick={() => setTier(t.id)}>
              <b>{t.name}</b>
              <span>{Math.round(t.share * 100)}% του χιονιού σου</span>
              <span>Κεφάλαιο {fmtSnow(S)}</span>
            </button>
          );
        })}
      </div>
      <button type="button" className={css.go} disabled={busy || Math.floor(balance * cat.tiers[tier].share) < cat.min_s} onClick={() => onFound(tier)}>
        Άνοιξε τις πόρτες
      </button>
    </section>
  );
}

function Roster({ cat, man, house, wing, housed, balance, kind, setKind, busy, preview, onAdmit }) {
  const w = house.wings[wing];
  const list = cat.creatures.filter((c) => !housed.includes(c.id) && (kind === 'all' || c.kind === kind));
  return (
    <>
      <h2 className={css.sheetTitle}>Ποιος μπαίνει στο {w.name.replace(/^(Το|Η|Ο) /, '')};</h2>
      <div className={css.kinds} role="radiogroup" aria-label="Είδος">
        {KINDS.map((k) => <button key={k.id} type="button" role="radio" aria-checked={kind === k.id} className={kind === k.id ? css.chipOn : css.chip} onClick={() => setKind(k.id)}>{k.name}</button>)}
      </div>
      {!preview && <p className={css.small}>Ρωτάμε τους ενοίκους...</p>}
      <ul className={css.roster}>
        {list.map((c) => {
          const p = preview?.[c.id];
          const fee = house.fees[c.id];
          const mates = w.ids.map((o) => cat.byId[o]);
          const friends = mates.filter((o) => ruleOf(cat.friend, c, o));
          const beefs = mates.filter((o) => ruleOf(cat.soft, c, o));
          const why = !p ? 'loading' : p.why || (fee > balance ? 'Δεν φτάνει το χιόνι.' : '');
          return (
            <li key={c.id} className={why && why !== 'loading' ? css.no : ''}>
              <span className={css.thumb}><Thumb id={c.id} man={man} /></span>
              <div className={css.who}>
                <b>{c.name}</b>
                <span className={css.small}>
                  {c.likes === w.id && <span className={css.likes}>Του αρέσει εδώ. </span>}
                  {friends.length > 0 && <span className={css.friendTxt}>Φίλοι εδώ: {friends.map((o) => o.name).join(', ')}. </span>}
                  {beefs.length > 0 && <span className={css.beefTxt}>Καβγάς εδώ: {beefs.map((o) => o.name).join(', ')}. </span>}
                  {c.say.filter((x) => x.icon !== 'home').map((x) => <span key={x.text}>{x.text} </span>)}
                </span>
                {why === 'loading' ? null : why ? <span className={css.whyNot}>{why}</span> : (
                  <span className={css.preview}>
                    {p.work >= 0 ? '+' : ''}{perHour(p.work)} · ζημιά {p.chaos >= 0 ? '+' : ''}{p.chaos.toFixed(1)}/ώρα
                  </span>
                )}
              </div>
              <button type="button" className={css.admit} disabled={!!why || busy} onClick={() => onAdmit(c.id)}>
                <span>Μέσα</span><b>{fmtSnow(fee)}</b>
              </button>
            </li>
          );
        })}
        {list.length === 0 && <li className={css.small}>Δεν έμεινε κανείς απέξω σε αυτή την ομάδα.</li>}
      </ul>
    </>
  );
}

function Resident({ cat, man, house, id, busy, open, onMove, onEvict }) {
  const c = cat.byId[id];
  const at = house.wings.findIndex((w) => w.ids.includes(id));
  const likes = cat.wings.find((w) => w.id === c.likes);
  const hates = partners(cat, cat.hard, c);
  const feuds = partners(cat, cat.soft, c);
  const pals = partners(cat, cat.friend, c);
  return (
    <>
      <div className={css.portrait}><Turn id={id} man={man} k={3} /></div>
      <h2 className={css.sheetTitle}>{c.name}</h2>
      <p className={css.lore}>{c.lore}</p>
      <dl className={css.facts}>
        <dt>Δουλειά</dt><dd>{perHour((cat.rules.pay * c.work * house.S) / 1000)}</dd>
        <dt>Ζημιά</dt><dd>{(cat.rules.damage * c.chaos).toFixed(1)}/ώρα</dd>
        {likes && <><dt>Αγαπά</dt><dd>{likes.name} (×{cat.rules.like})</dd></>}
      </dl>
      {c.say.map((x) => <p key={x.text} className={css.bound}><span className="material-symbols-outlined">{x.icon}</span>{x.text}</p>)}
      {hates.length > 0 && <Rel icon="block" cls={css.hardTxt} title="Ποτέ στο ίδιο σπίτι με" list={hates} />}
      {feuds.length > 0 && <Rel icon="bolt" cls={css.beefTxt} title="Μαλώνει με" list={feuds} />}
      {pals.length > 0 && <Rel icon="favorite" cls={css.friendTxt} title="Δουλεύει καλά με" list={pals} />}
      {open && !c.bound && (
        <>
          <h3 className={css.label}>Άλλαξε δωμάτιο</h3>
          <div className={css.moves}>
            {house.wings.map((w, i) => {
              const no = i === at || w.free < (c.beds || 1) || (c.only && !c.only.includes(w.id));
              return <button key={w.id} type="button" className={css.chip} disabled={no || busy} onClick={() => onMove(i)}>{w.name}</button>;
            })}
          </div>
          <button type="button" className={css.evict} disabled={busy} onClick={onEvict}>
            <span className="material-symbols-outlined">door_open</span> Στον δρόμο (η είσοδος δεν επιστρέφεται)
          </button>
        </>
      )}
    </>
  );
}

function Rel({ icon, cls, title, list }) {
  return (
    <details className={css.rel}>
      <summary className={cls}><span className="material-symbols-outlined">{icon}</span>{title}: {[...new Set(list.map((x) => x.name))].join(', ')}</summary>
      <ul>{list.map((x, i) => <li key={i}><b>{x.name}:</b> {x.why}</li>)}</ul>
    </details>
  );
}

function Rules({ cat }) {
  return (
    <details className={css.rules}>
      <summary>Ποιος δεν χωνεύει ποιον</summary>
      <h3><span className="material-symbols-outlined">block</span> Ποτέ στο ίδιο σπίτι</h3>
      <ul>{cat.hard.map((r, i) => <li key={i}>{r.why}</li>)}</ul>
      <h3><span className="material-symbols-outlined">bolt</span> Καβγάδες στην ίδια πτέρυγα</h3>
      <ul>{cat.soft.map((r, i) => <li key={i}>{r.why}</li>)}</ul>
      <h3><span className="material-symbols-outlined">favorite</span> Φιλίες</h3>
      <ul>{cat.friend.map((r, i) => <li key={i}>{r.why}</li>)}</ul>
    </details>
  );
}
