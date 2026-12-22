// src/components/SnowCarols.jsx
//
// Κάλαντα: the snow game's rhythm game, open only on the carol days (Admin >
// Snow / the admin Calendar). Takes over the whole screen like Mike's Casino,
// with its own look: an Athens Christmas night under the lit Acropolis.
//
// Redesigned 12-22 as a παρέα (back/services/snowCarols.js, routes/snow.js
// /api/snow/carols): walk the neighbourhoods, knock on any door (every active
// player character and public NPC), pick a song (the Greek κάλαντα first) and
// a part (melody, τρίγωνο, bass, second voice), then sing alone or open a
// παρέα that others join and play whenever they like, hearing what was
// already played. The host listens to the whole performance and answers
// (Η πόρτα μου); NPC doors, and hosts who don't answer in time, answer by
// themselves. Tiles fall Piano-Tiles style: taps, holds (keep pressed),
// doubles and τρίγωνο rolls (tap fast). Practice opens every song, part and
// speed and pays nothing. The server builds every chart and judges the
// report; this screen only plays it. Lanes: tap, or keys D F J K.
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import api, { formatApiError } from '../core/api';
import { fmtSnow } from './snowArt';
import { playVoice, playPerformance, sfx } from './snowSynth';
import { symlogo } from '../data/clans';
import { getDivisionName } from '../constants/divisionNames';
import css from '../styles/SnowCarols.module.css';

const API = import.meta.env.VITE_API_URL || '/api';
const SPEED_KEY = 'att_carol_speed';
const PART_KEY = 'att_carol_part';
const KEYS = { d: 0, f: 1, j: 2, k: 3, arrowleft: 0, arrowdown: 1, arrowup: 2, arrowright: 3 };
const EARLY_MS = 400; // a tile can be tapped this long before it reaches the line...
const LATE_MS = 250;  // ...and this long after; later than that it is missed
const FALL_MS = 2000; // a tile takes this long (at the normal speed) to fall to the line
const LEAD_MS = 2200; // services/snowCarols.js LEAD_MS: the first tile reaches the line then
const HOLD_OK = 0.7;  // a hold counts once kept down this share of its length
const GRADE_WORD = { S: 'Τέλεια!', A: 'Μπράβο!', B: 'Καλά', C: 'Μέτρια', F: 'Φάλτσα...' };
const PART_HINT = {
  melody: 'Ο σκοπός. Κρατάς πατημένα τα μακριά παράθυρα.',
  triangle: 'Ο ρυθμός. Στα χρυσά παράθυρα χτυπάς γρήγορα, τρίλια.',
  bass: 'Ο χτύπος από κάτω. Σταθερά, χαμηλά.',
  second: 'Η δεύτερη φωνή, πιο αργά. Πολλά κρατήματα.',
};
const PART_CLASS = { melody: 'pMelody', triangle: 'pTriangle', bass: 'pBass', second: 'pSecond' };
const ANSWER_LABEL = { open: 'Άνοιξε και κέρασε', encore: 'Ξανά! Και κέρασμα', shut: 'Κράτα την πόρτα κλειστή' };
const ANSWER_ICON = { open: 'door_open', encore: 'celebration', shut: 'door_front' };
const readNum = (key) => { try { const v = localStorage.getItem(key); return v == null ? null : Number(v); } catch { return null; } };
const readStr = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const save = (key, v) => { try { localStorage.setItem(key, String(v)); } catch { /* private mode */ } };
const buzz = () => { try { navigator.vibrate?.(35); } catch { /* no vibration (iPhone) */ } };
const clock = (ms) => new Date(ms).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Athens' });
const minsLeft = (ms) => Math.max(0, Math.ceil((ms - Date.now()) / 60000));
// painted Athenian doors and plastered walls: every house keeps its colours (from its key)
const DOOR_PAINT = ['#1f4d3a', '#1d3f73', '#6b1f2a', '#3d2350', '#155e63', '#5a3b22', '#2f4a1c', '#7a3b12'];
const WALLS = ['#f3e3c3', '#e9c9a1', '#f6efe2', '#d9e4ea', '#efd3c2', '#e8dcb5'];
const hashOf = (key) => { let h = 0; for (const c of String(key)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };
const paintOf = (key) => DOOR_PAINT[hashOf(key) % DOOR_PAINT.length];
const wallOf = (key) => WALLS[(hashOf(key) >> 3) % WALLS.length];

// The neighbourhoods of the walk: the Domains divisions grouped (constants/divisionNames.js).
// A door with no division lives in the alleys of the centre.
const AREAS = [
  { id: 'center', name: 'Κέντρο', divs: [3, 8, 9, 11, 18, 25, 33, 34, 39, 40, 47, 5, 1, 7, 16] },
  { id: 'south', name: 'Νότια', divs: [6, 10, 12, 13, 14, 15, 22, 28, 46, 4, 38, 41] },
  { id: 'north', name: 'Βόρεια', divs: [17, 26, 27, 29, 30, 37, 89, 59, 61, 62, 63, 64, 75, 67, 42, 85, 2, 35, 36, 31, 23] },
  { id: 'west', name: 'Δυτικά', divs: [19, 20, 21, 44, 45, 56, 57, 84, 48, 49, 50, 51, 52, 53, 54, 55] },
  { id: 'port', name: 'Πειραιάς', divs: [43, 32, 83, 88, 58] },
  { id: 'east', name: 'Μεσόγεια', divs: [24, 60, 65, 66, 68, 69, 70, 71, 72, 73, 74, 76, 77, 78, 79, 80, 81, 82, 86, 87] },
  { id: 'alleys', name: 'Στα στενά', divs: [] },
];
const AREA_OF = new Map(AREAS.flatMap((a) => a.divs.map((d) => [d, a.id])));
const areaOf = (h) => (h.divisions?.length ? AREA_OF.get(h.divisions[0]) || 'center' : 'alleys');

// GFS Didot + Commissioner: both carry Greek (never a generic cursive, see snowArt loadFont)
function loadCarolFont() {
  if (document.getElementById('snow-carol-font')) return;
  const l = document.createElement('link');
  l.id = 'snow-carol-font';
  l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=GFS+Didot&family=Commissioner:wght@400;600;800&display=swap';
  document.head.appendChild(l);
}

function Portrait({ host, className }) {
  const [broken, setBroken] = useState(false);
  const sym = symlogo(host.clan);
  return (
    <span className={`${css.portrait} ${className || ''}`}>
      {!broken && host.avatar
        ? <img src={`${API}/${host.avatar}/avatar?size=thumb&raw=1`} alt="" loading="lazy" draggable="false" onError={() => setBroken(true)} />
        : sym ? <img className={css.sym} src={sym} alt="" draggable="false" /> : <b>{String(host.name || '?')[0]}</b>}
    </span>
  );
}

// The καραβάκι: its bulbs light up, from both ends of the rigging, as the season's lit doors add up.
function Boat({ lit, total, className }) {
  const N = 14;
  const half = N / 2;
  const on = total ? Math.round(N * Math.min(1, lit / total)) : 0;
  return (
    <svg className={`${css.boat} ${className || ''}`} viewBox="0 0 120 84" aria-hidden="true">
      <path className={css.wave} d="M0 78 q10 -5 20 0 t20 0 t20 0 t20 0 t20 0 t20 0" />
      <path className={css.hull} d="M8 56 L112 56 L98 72 L22 72 Z" />
      <path className={css.stripe} d="M12 60 L108 60" />
      <path className={css.mast} d="M60 6 L60 56" />
      <path className={css.sail} d="M63 14 L63 50 L98 50 Z" />
      <path className={css.rig} d="M60 8 L12 54 M60 8 L108 54" />
      {Array.from({ length: N }, (_, i) => {
        const left = i < half;
        const f = ((left ? i : i - half) + 1) / (half + 1);
        const rank = left ? i * 2 : (i - half) * 2 + 1;
        return <circle key={i} cx={left ? 60 - 48 * f : 60 + 48 * f} cy={8 + 46 * f} r="3.2" className={rank < on ? css.bulbOn : css.bulb} style={{ '--i': i }} />;
      })}
    </svg>
  );
}

// The city's tree at Σύνταγμα: three rings of lights, one per tier of songs sung tonight.
function Tree({ goal }) {
  const tiers = goal?.tiers || [];
  const rings = [
    [[50, 24], [44, 30], [56, 30]],
    [[40, 44], [50, 42], [60, 44], [35, 50], [65, 50]],
    [[30, 62], [42, 64], [50, 60], [58, 64], [70, 62], [25, 70], [75, 70]],
  ];
  return (
    <svg className={css.tree} viewBox="0 0 100 92" aria-hidden="true">
      <path className={css.treeBody} d="M50 6 L68 34 L60 34 L76 56 L66 56 L84 78 L16 78 L34 56 L24 56 L40 34 L32 34 Z" />
      <rect className={css.trunk} x="45" y="78" width="10" height="10" />
      <path className={tiers.length && tiers[tiers.length - 1].reached ? css.starOn : css.star} d="M50 0 L52.4 5 L58 5.4 L53.7 9 L55 14.4 L50 11.5 L45 14.4 L46.3 9 L42 5.4 L47.6 5 Z" />
      {rings.map((ring, r) => ring.map(([x, y], i) => (
        <circle key={`${r}-${i}`} cx={x} cy={y} r="2.8" className={tiers[r]?.reached ? css.bulbOn : css.bulb} style={{ '--i': i + r * 3 }} />
      )))}
    </svg>
  );
}

// the lit Acropolis behind the street
const Skyline = () => (
  <svg className={css.skyline} viewBox="0 0 400 90" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <path className={css.hill} d="M0 90 L0 72 Q60 60 110 64 Q150 42 200 40 Q250 42 290 62 Q340 58 400 68 L400 90 Z" />
    <g className={css.temple}>
      <path d="M163 15 L200 5 L237 15 Z" />
      <rect x="164" y="15" width="72" height="4" />
      {Array.from({ length: 8 }, (_, i) => <rect key={i} x={167 + i * 9} y="20" width="4.5" height="14" />)}
      <rect x="162" y="34" width="76" height="5" />
    </g>
  </svg>
);

const placeOf = (h) => {
  if (!h.divisions?.length) return 'Αθήνα';
  const first = getDivisionName(h.divisions[0]);
  return h.divisions.length > 1 ? `${first} +${h.divisions.length - 1}` : first;
};
const partName = (parts, id) => parts?.find((p) => p.id === id)?.name || id;
const partIcon = (parts, id) => parts?.find((p) => p.id === id)?.icon || 'music_note';

function PartPicker({ parts, value, onChange, free }) {
  return (
    <div className={css.parts} role="radiogroup" aria-label="Μέρος">
      {parts.map((p) => {
        const ok = !free || free.includes(p.id);
        return (
          <button key={p.id} type="button" role="radio" aria-checked={value === p.id} disabled={!ok}
            className={`${css.partBtn} ${css[PART_CLASS[p.id]]} ${value === p.id ? css.partOn : ''}`} onClick={() => onChange(p.id)}>
            <span className="material-symbols-outlined">{p.icon}</span>
            <b>{p.name}</b>
            <small>{ok ? PART_HINT[p.id] : 'Το πήρε κάποιος άλλος.'}</small>
          </button>
        );
      })}
    </div>
  );
}

function SongPicker({ songs, own, asked, value, onChange }) {
  const greek = songs.filter((s) => s.greek);
  const rest = songs.filter((s) => !s.greek);
  const chip = (s, isOwn) => (
    <button key={s.id} type="button" role="radio" aria-checked={value === s.id}
      className={`${value === s.id ? css.chipOn : css.chip} ${isOwn ? css.ownSong : ''}`} onClick={() => onChange(s.id)}>
      {isOwn && <span className="material-symbols-outlined">music_note</span>}
      <span>{s.title}{isOwn ? <small> μοναδικό, μόνο εδώ</small> : s.id === asked && <small> το ζητάει</small>}</span>
    </button>
  );
  return (
    <div className={css.songs} role="radiogroup" aria-label="Τραγούδι">
      {own && chip(own, true)}
      <p className={css.songGroup}>Ελληνικά κάλαντα</p>
      {greek.map((s) => chip(s, false))}
      <p className={css.songGroup}>Από αλλού</p>
      {rest.map((s) => chip(s, false))}
    </div>
  );
}

function SpeedPicker({ speeds, value, onChange, all, stage }) {
  return (
    <div className={css.chips} role="radiogroup" aria-label="Ταχύτητα">
      {speeds.map((x) => {
        const open = all || x.open;
        return (
          <button key={x.id} type="button" role="radio" aria-checked={value === x.id} disabled={!open}
            className={value === x.id ? css.chipOn : css.chip} onClick={() => onChange(x.id)}
            title={open ? (!all && x.id < stage ? 'Πιο αργά: μικρότερο κέρασμα' : '') : 'Ξεκλειδώνει με καλύτερο εργαλείο'}>
            {!open && <span className="material-symbols-outlined">lock</span>}{x.name}
          </button>
        );
      })}
    </div>
  );
}

// The parts of a performance: who plays what, done or still playing, free.
function PartsRow({ group, parts, onJoin, busy }) {
  return (
    <ul className={css.partsRow}>
      {group.parts.map((p) => (
        <li key={p.part} className={`${css[PART_CLASS[p.part]]} ${p.done ? css.partDone : p.name ? css.partBusy : css.partFree}`}>
          <span className="material-symbols-outlined">{partIcon(parts, p.part)}</span>
          <span className={css.partText}>
            <small>{partName(parts, p.part)}</small>
            {p.name ? <b>{p.name}{p.me ? ' (εσύ)' : ''}</b> : onJoin
              ? <button type="button" className={css.joinBtn} disabled={busy} onClick={() => onJoin(group, p.part)}>Πάρ' το</button>
              : <b className={css.dim}>ελεύθερο</b>}
          </span>
          {p.done && p.grade && <em className={css.partGrade}>{p.grade}</em>}
        </li>
      ))}
    </ul>
  );
}

const STATUS_TEXT = (g) => {
  if (g.status === 'open') return g.solo ? 'Τραγουδάς...' : `Μαζεύεται ακόμα ${minsLeft(g.closes_ms)}′`;
  if (g.status === 'sent') return g.auto_ms ? `Περιμένει απάντηση (μόνη της στις ${clock(g.auto_ms)})` : 'Περιμένει απάντηση';
  if (g.status === 'answered') return g.answer === 'shut' ? 'Η πόρτα έμεινε κλειστή' : g.answer === 'encore' ? 'Ζήτησαν κι άλλα!' : 'Η πόρτα άνοιξε';
  return '';
};

export default function SnowCarols({ gs, setGs, run, sound, onToggleSound, onLeave }) {
  const [street, setStreet] = useState(null);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState('walk');      // walk | parea | door | practice
  const [area, setArea] = useState(null);
  const [query, setQuery] = useState('');
  const [door, setDoor] = useState(null);     // the host whose doorstep you stand on
  const [song, setSong] = useState(null);
  const [part, setPart] = useState(() => readStr(PART_KEY) || 'melody');
  const [speed, setSpeed] = useState(() => readNum(SPEED_KEY));
  const [play, setPlay] = useState(null);     // { run, host, title, part, practice } while the tiles fall
  const [result, setResult] = useState(null); // the finished song: { ...server result, group, treats, goal, host, title }
  const [news, setNews] = useState(null);     // treats collected / the tree lit: { treats, goal }
  const [listen, setListen] = useState(null); // a performance to hear: { id, data }
  const [joining, setJoining] = useState(null); // { group, part } picking a speed before joining
  const [busy, setBusy] = useState(false);
  const streetRef = useRef(null);

  const load = useCallback(() => api.get('/snow/carols')
    .then(({ data }) => { setStreet(data); setErr(''); return data; })
    .catch((e) => { setErr(formatApiError(e, 'Τα κάλαντα δεν είναι ανοιχτά τώρα.')); return null; }), []);

  // treats of doors that answered, and the city's tree: collected into your own save
  const collect = useCallback(() => run(async () => {
    try {
      const { data } = await api.post('/snow/carols', { action: 'collect' });
      setGs(data);
      const paid = (data.treats || []).filter((t) => t.line);
      if (paid.length || data.goal) { setNews({ treats: paid, goal: data.goal }); sfx('jingle', sound); }
    } catch { /* the next look collects them */ }
    load();
  }), [run, setGs, sound, load]);

  useEffect(() => {
    loadCarolFont();
    load().then((d) => {
      if (!d) return;
      const owed = d.mine.some((g) => g.status === 'answered' && !g.claimed);
      const tree = d.goal.sang && d.goal.tiers.some((t) => t.reached && !t.got);
      if (owed || tree) collect();
    });
  }, [load, collect]);
  // the street changes while you look (παρέες open, doors answer): a fresh look every 20 s
  useEffect(() => {
    if (play) return undefined;
    const t = setInterval(() => { if (!document.hidden) load(); }, 20000);
    return () => clearInterval(t);
  }, [play, load]);

  const stage = street?.stage ?? 0;
  const speedNow = Math.min(speed ?? stage, stage);
  const pickSpeed = (id) => { setSpeed(id); save(SPEED_KEY, id); };
  const pickPart = (id) => { setPart(id); save(PART_KEY, id); };

  // Esc: out of the song, off the doorstep, back to the snow (capture: before the game window closes itself)
  const finishRef = useRef(null);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      if (play) finishRef.current?.();
      else if (listen) setListen(null);
      else if (joining) setJoining(null);
      else if (news) setNews(null);
      else if (result) setResult(null);
      else if (door) setDoor(null);
      else onLeave();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [play, listen, joining, news, result, door, onLeave]);

  const songsAt = (host) => (street ? (host?.own ? [host.own, ...street.songs] : street.songs) : []);
  const titleOf = (host, id) => songsAt(host).find((s) => s.id === id)?.title || '';
  const knock = (host) => { setDoor(host); setSong(host.song); setResult(null); sfx('knock', sound); };

  const post = (body, then, failText) => {
    if (busy) return;
    setBusy(true);
    setErr('');
    run(async () => {
      try {
        const { data } = await api.post('/snow/carols', body);
        setGs(data);
        await then(data);
      } catch (e) {
        setErr(formatApiError(e, failText));
        if (e?.response?.data?.balance != null) setGs(e.response.data);
        load();
      }
      setBusy(false);
    });
  };

  // knock and sing: alone, a new παρέα, joining one, or practice
  const start = (body, host, title, partId, practice = false) => post(
    { action: 'start', ...body, part: partId },
    (data) => {
      sfx('knock', sound);
      setPlay({ run: data.run, host, title, part: partId, practice, body });
      setDoor(null); setResult(null); setJoining(null);
    },
    'Η πόρτα δεν άνοιξε.'
  );

  const finish = useCallback((report) => {
    const p = play;
    if (!p) return;
    setPlay(null);
    run(async () => {
      try {
        const { data } = await api.post('/snow/carols', { action: 'finish', run: p.run.id, hit: report.hit, encore: report.encore });
        setGs(data);
        setResult({ ...data.result, group: data.group || null, treats: (data.treats || []).filter((t) => t.line), goal: data.goal || null, host: p.host, title: p.title, practice: !!data.result.practice, again: p });
        sfx(data.result.grade === 'F' ? 'miss' : 'jingle', sound);
      } catch (e) {
        setErr(formatApiError(e, 'Κάτι πήγε στραβά με το τραγούδι.'));
      }
      load();
    });
  }, [play, run, setGs, sound, load]);

  const sendGroup = (g) => post({ action: 'send', group: g.id }, (data) => {
    if (result?.group?.id === g.id) setResult((r) => ({ ...r, group: data.group }));
    const paid = (data.treats || []).filter((t) => t.line);
    if (paid.length) setNews({ treats: paid });
    load();
  }, 'Δεν στάλθηκε.');
  const answer = (g, a, line) => post({ action: 'answer', group: g.id, answer: a, line }, (data) => {
    sfx(a === 'shut' ? 'knock' : 'jingle', sound);
    setNews({ answered: data.answered, host_paid: data.host_paid });
    load();
  }, 'Η απάντηση δεν έφτασε.');
  const openListen = (g) => run(async () => {
    try {
      const { data } = await api.get(`/snow/carols/group/${g.id}`);
      setListen({ id: g.id, data });
    } catch (e) { setErr(formatApiError(e, 'Δεν βρέθηκε η ηχογράφηση.')); }
  });

  const all = street?.hosts || [];
  const areas = useMemo(() => AREAS.map((a) => {
    const doors = all.filter((h) => areaOf(h) === a.id);
    return { ...a, doors, lit: doors.filter((h) => h.lit > 0).length, parea: doors.filter((h) => h.parea).length };
  }).filter((a) => a.doors.length), [all]);
  const areaNow = area && areas.some((a) => a.id === area) ? area : areas[0]?.id;
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) return all.filter((h) => `${h.name} ${h.clan || ''} ${placeOf(h)} ${(h.divisions || []).map(getDivisionName).join(' ')}`.toLowerCase().includes(q));
    return areas.find((a) => a.id === areaNow)?.doors || [];
  }, [all, areas, areaNow, query]);
  const walk = (dir) => streetRef.current?.scrollBy({ left: dir * (streetRef.current.clientWidth * 0.8), behavior: 'smooth' });
  const capPct = street ? Math.min(100, Math.round((100 * street.paid_s) / street.cap_s)) : 0;
  const ornTotal = Math.max(all.length, street?.orn_count || 0);
  const waiting = (street?.inbox || []).filter((g) => g.status === 'sent').length;
  const goalNext = street?.goal?.tiers.find((t) => !t.reached);

  const backAction = play ? () => finishRef.current?.() : listen ? () => setListen(null) : joining ? () => setJoining(null)
    : result ? () => setResult(null) : door ? () => setDoor(null) : onLeave;
  const onStreet = !play && !result && !door && !joining && street;

  return createPortal(
    <div className={`${css.night} ${play ? css.playing : ''}`} lang="el" role="dialog" aria-modal="true" aria-label="Κάλαντα">
      <div className={css.sky} aria-hidden="true">{Array.from({ length: 28 }, (_, i) => <i key={i} style={{ '--x': `${(i * 37) % 100}%`, '--d': `${6 + (i % 7)}s`, '--delay': `${-(i * 0.7)}s` }} />)}</div>
      {!play && <Skyline />}
      <header className={css.top}>
        <button type="button" className={css.back} onClick={backAction}>
          <span className="material-symbols-outlined">arrow_back</span>
          <span>{play ? 'Σταμάτα' : result || door || joining || listen ? 'Στον δρόμο' : 'Πίσω στο χιόνι'}</span>
        </button>
        <h1 className={css.title}>Κάλαντα</h1>
        <button type="button" className={`${css.back} ${css.soundBtn}`} aria-pressed={!!sound} onClick={onToggleSound} aria-label={sound ? 'Κλείσε τον ήχο' : 'Άνοιξε τον ήχο'}>
          <span className="material-symbols-outlined">{sound ? 'volume_up' : 'volume_off'}</span>
        </button>
      </header>
      {err && <p className={css.err} role="alert">{err}</p>}
      {!sound && (play || door || listen) && <p className={css.hint}>Ο ήχος είναι κλειστός: τα κάλαντα θέλουν ήχο. Πάτα το ηχείο πάνω δεξιά.</p>}

      {play && <Tiles key={play.run.id} play={play} parts={street?.parts} sound={sound} finishRef={finishRef} onDone={finish} />}

      {!play && result && (
        <Result result={result} parts={street?.parts} busy={busy} ornTotal={ornTotal}
          onAgain={() => (result.practice
            ? start(result.again.body, result.host, result.title, result.part, true)
            : knock(street?.hosts.find((h) => h.key === result.host.key) || result.host))}
          onSend={sendGroup} onListen={openListen} onStreet={() => setResult(null)} />
      )}

      {!play && !result && joining && street && (
        <section className={`${css.card} ${css.doorstep}`}>
          <span className={css.arch} style={{ '--door': paintOf(joining.group.host.key) }}><Portrait host={joining.group.host} className={css.bigPortrait} /></span>
          <h2 className={css.doorName}>Στην παρέα για {joining.group.host.name}</h2>
          <p className={css.small}>{joining.group.song.title}</p>
          <PartsRow group={joining.group} parts={street.parts} />
          <h3 className={css.label}>Το μέρος σου</h3>
          <PartPicker parts={street.parts} value={joining.part} onChange={(id) => setJoining((j) => ({ ...j, part: id }))}
            free={joining.group.parts.filter((p) => !p.name).map((p) => p.part)} />
          <h3 className={css.label}>Ταχύτητα</h3>
          <SpeedPicker speeds={street.speeds} value={speedNow} onChange={pickSpeed} stage={stage} />
          <p className={css.small}>Θα ακούς ό,τι έχουν ήδη παίξει οι άλλοι.</p>
          <div className={css.thumbBar}>
            <button type="button" className={css.go} disabled={busy}
              onClick={() => start({ group: joining.group.id, speed: speedNow }, joining.group.host, joining.group.song.title, joining.part)}>
              <span className="material-symbols-outlined">groups</span> Μπαίνω
            </button>
          </div>
        </section>
      )}

      {!play && !result && !joining && door && street && (
        <section className={`${css.card} ${css.doorstep}`}>
          <span className={css.arch} style={{ '--door': paintOf(door.key) }}><Portrait host={door} className={css.bigPortrait} /></span>
          <h2 className={css.doorName}>{door.name}</h2>
          <p className={css.small}>{[door.clan || (door.npc ? 'NPC' : ''), placeOf(door)].filter(Boolean).join(' · ')}</p>
          {door.voice && (
            <p className={css.voice}><span className="material-symbols-outlined">workspace_premium</span>
              Η φωνή της πόρτας: <b>{door.voice.me ? 'εσύ' : door.voice.name}</b>, {door.voice.score} πόντοι. Ξεπέρασέ το!</p>
          )}
          {door.paid && <p className={css.small}>Σε κέρασε ήδη απόψε: ξανά εδώ πληρώνει λιγότερο.</p>}
          {!door.npc && <p className={css.small}>Παίκτης: θα ακούσει τα κάλαντα και θα απαντήσει (ή η πόρτα απαντάει μόνη της αργότερα).</p>}
          {door.parea && (() => {
            const g = street.open.find((x) => x.id === door.parea);
            return g ? (
              <div className={css.pareaHere}>
                <p><span className="material-symbols-outlined">groups</span> Μια παρέα μαζεύεται εδώ: <b>{g.song.title}</b>, για {minsLeft(g.closes_ms)}′ ακόμα.</p>
                <PartsRow group={g} parts={street.parts} busy={busy} onJoin={(grp, p) => setJoining({ group: grp, part: p })} />
              </div>
            ) : null;
          })()}
          <h3 className={css.label}>Ποιο τραγούδι;</h3>
          <SongPicker songs={street.songs} own={door.own} asked={door.song} value={song} onChange={setSong} />
          <h3 className={css.label}>Ποιο μέρος;</h3>
          <PartPicker parts={street.parts} value={part} onChange={pickPart} />
          <h3 className={css.label}>Ταχύτητα</h3>
          <SpeedPicker speeds={street.speeds} value={speedNow} onChange={pickSpeed} stage={stage} />
          {speedNow < stage && <p className={css.small}>Πιο αργά από ό,τι μπορείς: μικρότερο κέρασμα.</p>}
          <div className={css.thumbBar}>
            <button type="button" className={css.go} onClick={() => start({ host: door.key, song, speed: speedNow, mode: 'solo' }, door, titleOf(door, song), part)} disabled={busy || !song}>
              <span className="material-symbols-outlined">notifications_active</span> Να τα πω;
            </button>
            <button type="button" className={css.goAlt} onClick={() => start({ host: door.key, song, speed: speedNow, mode: 'parea' }, door, titleOf(door, song), part)} disabled={busy || !song}
              title="Παίζεις το μέρος σου και άλλοι 30 λεπτά να έρθουν να παίξουν τα υπόλοιπα">
              <span className="material-symbols-outlined">groups</span> Άνοιξε παρέα
            </button>
            <button type="button" className={css.ghost} onClick={() => start({ practice: true, host: door.key, song, speed: speedNow }, door, titleOf(door, song), part, true)} disabled={busy || !song}>
              Εξάσκηση πρώτα
            </button>
          </div>
        </section>
      )}

      {onStreet && (
        <div className={css.street}>
          <section className={`${css.card} ${css.panel}`}>
            <div className={css.strip}>
              <Tree goal={street.goal} />
              <div>
                <p className={css.stripTitle}>Το δέντρο του Συντάγματος</p>
                <p className={css.small}><b>{street.goal.count}</b> κάλαντα απόψε σε όλη την πόλη
                  {goalNext ? <>. Στα {goalNext.at} ανάβει κι άλλο: +{goalNext.min}′ παραγωγής σε όσους τραγούδησαν.</> : <>. Άναψε ολόκληρο!</>}</p>
                {!street.goal.sang && <p className={css.small}>Πες ένα τραγούδι (C ή καλύτερα) για να πάρεις μερίδιο.</p>}
              </div>
            </div>
            <div className={css.strip}>
              <Boat lit={street.orn_count} total={ornTotal} />
              <div>
                <p className={css.stripTitle}>Το καραβάκι σου: {street.orn_count}/{ornTotal}</p>
                <div className={css.meter} role="img" aria-label={`Κεράσματα της νύχτας: ${capPct}%`}><i style={{ width: `${capPct}%` }} /></div>
                <p className={css.small}>Κεράσματα της νύχτας {capPct}%{capPct >= 100 ? ': τελείωσαν, το σκορ μετράει ακόμα' : ''}</p>
              </div>
            </div>
          </section>

          <nav className={css.tabs} role="tablist" aria-label="Κάλαντα">
            {[
              ['walk', 'Γειτονιά', 'holiday_village'],
              ['parea', 'Παρέες', 'groups', (street.open.length + street.mine.filter((g) => g.status === 'open' && g.leader).length) || null],
              ['door', 'Η πόρτα μου', 'door_front', waiting || null],
              ['practice', 'Εξάσκηση', 'school'],
            ].map(([id, label, icon, badge]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? css.tabOn : css.tab} onClick={() => setTab(id)}>
                <span className="material-symbols-outlined">{icon}</span><span>{label}</span>{badge ? <em>{badge}</em> : null}
              </button>
            ))}
          </nav>

          {tab === 'walk' && (
            <section className={css.walk}>
              <div className={css.filters} role="radiogroup" aria-label="Γειτονιά">
                {areas.map((a) => (
                  <button key={a.id} type="button" role="radio" aria-checked={!query && areaNow === a.id}
                    className={!query && areaNow === a.id ? css.chipOn : css.chip} onClick={() => { setArea(a.id); setQuery(''); streetRef.current?.scrollTo({ left: 0 }); }}>
                    {a.name} <small>{a.doors.length}</small>{a.parea > 0 && <span className="material-symbols-outlined" title="Παρέα μαζεύεται">groups</span>}
                  </button>
                ))}
              </div>
              <input className={css.search} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ψάξε πόρτα (όνομα, περιοχή)" aria-label="Ψάξε πόρτα" />
              <div className={css.streetWrap}>
                <button type="button" className={css.walkBtn} onClick={() => walk(-1)} aria-label="Πίσω στον δρόμο"><span className="material-symbols-outlined">chevron_left</span></button>
                <ul className={css.houses} ref={streetRef}>
                  {shown.map((h) => (
                    <li key={h.key}>
                      <button type="button" className={`${css.house} ${h.paid ? css.paid : ''}`} style={{ '--door': paintOf(h.key), '--wall': wallOf(h.key) }} onClick={() => knock(h)}>
                        <span className={css.roof} aria-hidden="true" />
                        <span className={css.windows} aria-hidden="true">
                          <i className={h.lit > 0 ? css.winOn : ''} /><i className={h.lit > 1 || h.orn ? css.winOn : ''} />
                        </span>
                        <span className={`${css.fan} ${h.orn ? css.lit : ''}`}><Portrait host={h} /></span>
                        <span className={css.houseDoor} aria-hidden="true" />
                        <b>{h.name}</b>
                        <small>{placeOf(h)}</small>
                        <span className={css.tags}>
                          {h.parea && <span className={css.tagParea}><span className="material-symbols-outlined">groups</span>παρέα</span>}
                          {h.voice && <span className={css.tagVoice} title={`Η φωνή της πόρτας: ${h.voice.name}`}><span className="material-symbols-outlined">workspace_premium</span>{h.voice.me ? 'εσύ' : h.voice.score}</span>}
                          {h.own && <span className={css.tagOwn}><span className="material-symbols-outlined">music_note</span></span>}
                        </span>
                        {h.paid && <span className={`material-symbols-outlined ${css.check}`} title="Σε κέρασε απόψε">check_circle</span>}
                      </button>
                    </li>
                  ))}
                  {!shown.length && <li className={css.none}>Καμία πόρτα δεν ταιριάζει.</li>}
                </ul>
                <button type="button" className={css.walkBtn} onClick={() => walk(1)} aria-label="Πιο κάτω στον δρόμο"><span className="material-symbols-outlined">chevron_right</span></button>
              </div>
              <p className={css.legend}>
                <span><i className={css.winOn} /> τραγούδησαν απόψε</span>
                <span><span className="material-symbols-outlined">workspace_premium</span> η φωνή της πόρτας</span>
                <span><span className="material-symbols-outlined">groups</span> παρέα μαζεύεται</span>
              </p>
              <section className={`${css.card} ${css.boardPanel}`}>
                <h3 className={css.label}>Οι καλύτεροι απόψε</h3>
                {street.board.length ? (
                  <ol className={css.board}>
                    {street.board.map((b) => <li key={b.rank} className={b.me ? css.me : ''}><span>{b.rank}. {b.name}</span><b>{b.best}</b></li>)}
                  </ol>
                ) : <p className={css.small}>Κανείς ακόμα: η γειτονιά περιμένει τα πρώτα κάλαντα.</p>}
              </section>
            </section>
          )}

          {tab === 'parea' && (
            <section className={css.list}>
              <h3 className={css.labelLight}>Παρέες που μαζεύονται</h3>
              {street.open.length ? street.open.map((g) => (
                <article key={g.id} className={`${css.card} ${css.groupCard}`}>
                  <header className={css.groupHead}>
                    <Portrait host={g.host} />
                    <span><b>{g.host.name}</b><small>{g.song.title} · {street.speeds[g.speed]?.name}</small></span>
                    <em className={css.statusChip}>{minsLeft(g.closes_ms)}′</em>
                  </header>
                  <PartsRow group={g} parts={street.parts} busy={busy} onJoin={(grp, p) => setJoining({ group: grp, part: p })} />
                </article>
              )) : <p className={css.hintLeft}>Καμία παρέα αυτή τη στιγμή. Άνοιξε εσύ μία σε μια πόρτα: οι άλλοι θα τη δουν εδώ.</p>}
              <h3 className={css.labelLight}>Οι παρέες σου</h3>
              {street.mine.length ? street.mine.slice().reverse().map((g) => (
                <GroupCard key={g.id} g={g} parts={street.parts} busy={busy} onSend={sendGroup} onListen={openListen} />
              )) : <p className={css.hintLeft}>Δεν έχεις πει κάλαντα ακόμα απόψε.</p>}
            </section>
          )}

          {tab === 'door' && (
            <section className={css.list}>
              <h3 className={css.labelLight}>Στην πόρτα σου</h3>
              {street.inbox.length ? street.inbox.slice().reverse().map((g) => (
                <InboxCard key={g.id} g={g} parts={street.parts} lines={street.host_lines} busy={busy} onAnswer={answer} onListen={openListen} />
              )) : <p className={css.hintLeft}>Κανείς δεν σου τα είπε ακόμα. Όταν έρθει παρέα, θα την ακούσεις εδώ και θα αποφασίσεις αν θα ανοίξεις.</p>}
            </section>
          )}

          {tab === 'practice' && (
            <Practice street={street} part={part} onPart={pickPart} busy={busy}
              onStart={(songId, sp) => start({ practice: true, song: songId, speed: sp }, { key: '', name: 'Εξάσκηση', clan: null }, street.songs.find((s) => s.id === songId)?.title || '', part, true)} />
          )}
        </div>
      )}

      {news && <News news={news} onClose={() => setNews(null)} />}
      {listen && <Listen data={listen.data} parts={street?.parts} sound={sound} onClose={() => setListen(null)} />}
      {!street && !err && <p className={css.hint}>Φορτώνει η γειτονιά...</p>}
      {gs && onStreet && <p className={css.balance}>{fmtSnow(gs.balance)} χιόνι</p>}
    </div>,
    document.body
  );
}

function GroupCard({ g, parts, busy, onSend, onListen }) {
  return (
    <article className={`${css.card} ${css.groupCard}`}>
      <header className={css.groupHead}>
        <Portrait host={g.host} />
        <span><b>{g.host.name}</b><small>{g.song.title}{g.solo ? ' · μόνο εσύ' : ''}</small></span>
        <em className={`${css.statusChip} ${css[`st_${g.status}`]}`}>{STATUS_TEXT(g)}</em>
      </header>
      {!g.solo && <PartsRow group={g} parts={parts} />}
      {g.status === 'answered' && (
        <p className={css.say}>«{g.line}»{g.treat && <> <span className={css.treatSmall}>Κέρασμα: {g.treat}{g.my_treat > 0 && <> · +{fmtSnow(g.my_treat)}</>}</span></>}</p>
      )}
      <div className={css.cardBtns}>
        {g.status === 'open' && g.leader && !g.solo && g.parts.some((p) => p.done) && (
          <button type="button" className={css.goSmall} disabled={busy} onClick={() => onSend(g)}>
            <span className="material-symbols-outlined">send</span> Στείλ' τα τώρα
          </button>
        )}
        {(g.status === 'sent' || g.status === 'answered') && (
          <button type="button" className={css.ghostSmall} onClick={() => onListen(g)}><span className="material-symbols-outlined">headphones</span> Άκου</button>
        )}
      </div>
    </article>
  );
}

function InboxCard({ g, parts, lines, busy, onAnswer, onListen }) {
  const [pick, setPick] = useState(null);
  const [line, setLine] = useState(0);
  const singers = g.parts.filter((p) => p.done);
  return (
    <article className={`${css.card} ${css.groupCard}`}>
      <header className={css.groupHead}>
        <span className={css.inboxIcon}><span className="material-symbols-outlined">{g.solo ? 'person' : 'groups'}</span></span>
        <span><b>{singers.map((p) => p.name).join(', ') || 'Μια παρέα'}</b><small>{g.song.title} · {clock(g.sent_ms)}</small></span>
        <em className={`${css.statusChip} ${css[`st_${g.status}`]}`}>{g.status === 'answered' ? (g.by === 'auto' ? 'Απάντησε μόνη της' : 'Απάντησες') : `Ως τις ${clock(g.auto_ms)}`}</em>
      </header>
      <PartsRow group={g} parts={parts} />
      <div className={css.cardBtns}>
        <button type="button" className={css.goSmall} onClick={() => onListen(g)}><span className="material-symbols-outlined">headphones</span> Άκου τα</button>
      </div>
      {g.status === 'answered' && <p className={css.say}>«{g.line}»</p>}
      {g.status === 'sent' && (
        <div className={css.answerBox}>
          <p className={css.small}>Τι κάνεις; Όσο πιο πολλές φωνές, τόσο μεγαλύτερο το κέρασμα που τους δίνει η πόρτα σου (από το σπίτι, όχι από το χιόνι σου).</p>
          <div className={css.answers}>
            {Object.keys(ANSWER_LABEL).map((a) => (
              <button key={a} type="button" className={pick === a ? css.chipOn : css.chip} onClick={() => { setPick(a); setLine(0); }}>
                <span className="material-symbols-outlined">{ANSWER_ICON[a]}</span>{ANSWER_LABEL[a]}
              </button>
            ))}
          </div>
          {pick && (
            <>
              <div className={css.lines} role="radiogroup" aria-label="Τι λες">
                {lines[pick].map((l, i) => (
                  <button key={l} type="button" role="radio" aria-checked={line === i} className={line === i ? css.lineOn : css.lineBtn} onClick={() => setLine(i)}>«{l}»</button>
                ))}
              </div>
              <button type="button" className={css.go} disabled={busy} onClick={() => onAnswer(g, pick, line)}>Απάντησε</button>
            </>
          )}
        </div>
      )}
    </article>
  );
}

function Practice({ street, part, onPart, busy, onStart }) {
  const [songId, setSongId] = useState(street.songs.find((s) => s.greek)?.id || street.songs[0]?.id);
  const [sp, setSp] = useState(1);
  return (
    <section className={`${css.card} ${css.doorstep} ${css.practice}`}>
      <h2 className={css.doorName}>Εξάσκηση</h2>
      <p className={css.small}>Όλα τα τραγούδια, όλα τα μέρη, όλες οι ταχύτητες. Δεν πληρώνει και δεν μετράει στους πίνακες.</p>
      <h3 className={css.label}>Τραγούδι</h3>
      <SongPicker songs={street.songs} value={songId} onChange={setSongId} />
      <h3 className={css.label}>Μέρος</h3>
      <PartPicker parts={street.parts} value={part} onChange={onPart} />
      <h3 className={css.label}>Ταχύτητα</h3>
      <SpeedPicker speeds={street.speeds} value={sp} onChange={setSp} all />
      <div className={css.thumbBar}>
        <button type="button" className={css.go} disabled={busy || !songId} onClick={() => onStart(songId, sp)}>
          <span className="material-symbols-outlined">school</span> Ξεκίνα
        </button>
      </div>
    </section>
  );
}

// The song's end: the grade, the pay, and the παρέα it belongs to (or the door opening, for an NPC).
function Result({ result, parts, busy, ornTotal, onAgain, onSend, onListen, onStreet }) {
  const g = result.group;
  const opened = g?.status === 'answered';
  return (
    <section className={css.result} aria-live="polite">
      <div className={`${css.doorFrame} ${opened && g.answer !== 'shut' ? css.open : ''}`} style={{ '--door': paintOf(result.host.key || 'practice') }}>
        <div className={css.doorInside}><Portrait host={result.host} className={css.bigPortrait} /></div>
        <div className={`${css.leaf} ${css.leafL}`} aria-hidden="true" />
        <div className={`${css.leaf} ${css.leafR}`} aria-hidden="true" />
      </div>
      <div className={css.card}>
        <p className={css.grade}><b>{result.grade}</b> {GRADE_WORD[result.grade]}</p>
        <p className={css.stats}>
          {partName(parts, result.part)} · {result.hits}/{result.tiles} νότες{result.encore > 0 && <> &middot; Ξανά: +{result.encore}</>} &middot; Σκορ <b>{result.score}</b>
          {result.perfect && <> &middot; <b>Χωρίς λάθος!</b></>}
        </p>
        {result.practice ? <p className={css.small}>Εξάσκηση: δεν πληρώνει, δεν μετράει.</p> : (
          <>
            {result.reward > 0 && <p className={css.treat}>Για το τραγούδι: <b>+{fmtSnow(result.reward)} χιόνι</b></p>}
            {result.repeat && result.reward > 0 && <p className={css.small}>Ξανά εδώ απόψε: μικρότερη πληρωμή. Οι άλλες πόρτες πληρώνουν ολόκληρη.</p>}
            {result.capped && <p className={css.small}>Τα κεράσματα της νύχτας τελείωσαν. Το σκορ μετράει ακόμα.</p>}
            {result.voice_new && <p className={css.voice}><span className="material-symbols-outlined">workspace_premium</span> Είσαι τώρα η φωνή αυτής της πόρτας!</p>}
            {result.lost && <p className={css.small}>Άργησες: το μέρος σου το πήρε κάποιος άλλος. Το τραγούδι πληρώθηκε κανονικά.</p>}
            {opened && (
              <div className={css.answerShow}>
                <p className={css.say}>«{g.line}»</p>
                {result.treats.map((t) => <p key={t.group} className={css.treat}>{t.treat ? <>Κέρασμα: {t.treat}. </> : null}{t.amount > 0 ? <b>+{fmtSnow(t.amount)} χιόνι</b> : 'Τίποτα αυτή τη φορά.'}</p>)}
              </div>
            )}
            {g && !opened && (
              <div className={css.answerShow}>
                <p className={css.small}><b>{STATUS_TEXT(g)}</b></p>
                {!g.solo && <PartsRow group={g} parts={parts} />}
                {g.status === 'open' && !g.solo && <p className={css.small}>Οι άλλοι βλέπουν την παρέα στις «Παρέες» για {minsLeft(g.closes_ms)}′ ακόμα. Μετά στέλνεται μόνη της.</p>}
                {g.status === 'sent' && <p className={css.small}>Μόλις απαντήσει, θα δεις τι είπε και θα πάρεις το κέρασμα.</p>}
              </div>
            )}
            {result.orn_new && (
              <div className={css.keepsake}>
                <Boat lit={result.orn_count} total={ornTotal} className={css.boatSmall} />
                <p>Νέο φωτάκι στο καραβάκι σου! <b>{result.orn_count}</b> πόρτες φέτος.</p>
              </div>
            )}
            {result.goal && <p className={css.treat}>Το δέντρο άναψε κι άλλο: <b>+{fmtSnow(result.goal.amount)} χιόνι</b></p>}
            <p className={css.small}>Καλύτερο απόψε: {result.best}</p>
          </>
        )}
        <div className={css.thumbBar}>
          {g && g.status === 'open' && g.leader && !g.solo && (
            <button type="button" className={css.goAlt} disabled={busy} onClick={() => onSend(g)}><span className="material-symbols-outlined">send</span> Στείλ' τα τώρα</button>
          )}
          {g && (g.status === 'sent' || g.status === 'answered') && (
            <button type="button" className={css.goAlt} onClick={() => onListen(g)}><span className="material-symbols-outlined">headphones</span> Άκου</button>
          )}
          <button type="button" className={css.go} onClick={onAgain} disabled={busy}>{result.practice ? 'Ξανά εξάσκηση' : 'Ξανά σε αυτή την πόρτα'}</button>
          <button type="button" className={css.ghost} onClick={onStreet}>Στον δρόμο</button>
        </div>
      </div>
    </section>
  );
}

// Treats collected, the tree lit, an answer sent.
function News({ news, onClose }) {
  return (
    <div className={css.overlay} role="dialog" aria-modal="true" aria-label="Νέα">
      <section className={`${css.card} ${css.newsCard}`}>
        {news.answered && (
          <>
            <h2 className={css.doorName}>{news.answered.answer === 'shut' ? 'Η πόρτα έμεινε κλειστή' : 'Άνοιξες την πόρτα'}</h2>
            <p className={css.say}>«{news.answered.line}»</p>
            {news.host_paid > 0 && <p className={css.treat}>Ευχαριστούν που απάντησες: <b>+{fmtSnow(news.host_paid)} χιόνι</b></p>}
          </>
        )}
        {news.treats?.map((t) => (
          <div key={t.group} className={css.newsItem}>
            <p className={css.stripTitle}>{t.answer === 'shut' ? `${t.host}: η πόρτα έμεινε κλειστή` : `${t.host}: η πόρτα άνοιξε!`}</p>
            <p className={css.say}>«{t.line}»</p>
            {t.amount > 0 && <p className={css.treat}>{t.treat ? `Κέρασμα: ${t.treat}. ` : ''}<b>+{fmtSnow(t.amount)} χιόνι</b></p>}
          </div>
        ))}
        {news.goal && <p className={css.treat}>Το δέντρο του Συντάγματος άναψε κι άλλο: <b>+{fmtSnow(news.goal.amount)} χιόνι</b></p>}
        <button type="button" className={css.go} onClick={onClose}>Ωραία</button>
      </section>
    </div>
  );
}

// A performance: every part's hit notes laid on the song's beats, played together.
function Listen({ data, parts, sound, onClose }) {
  const [pos, setPos] = useState(-1);
  const stopRef = useRef(null);
  const beat = 60 / data.bpm;
  const total = data.beats * beat;
  const notes = useMemo(() => data.parts.flatMap((p) => p.notes.flatMap(([b, d, pitch, roll]) => {
    if (!roll) return [{ part: p.part, at: b * beat, len: d * beat, p: pitch }];
    const n = Math.max(3, Math.round((d * beat) / 0.12));
    return Array.from({ length: n }, (_, i) => ({ part: p.part, at: b * beat + (i * d * beat) / n, len: 0.1, p: 0 }));
  })), [data, beat]);
  const stop = () => { stopRef.current?.(); stopRef.current = null; setPos(-1); };
  useEffect(() => () => stopRef.current?.(), []);
  useEffect(() => {
    if (pos < 0) return undefined;
    const t0 = performance.now() - pos * 1000;
    let raf = 0;
    const tick = () => {
      const x = (performance.now() - t0) / 1000;
      if (x > total + 1.5) { stop(); return; }
      setPos(x);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [pos >= 0]); // eslint-disable-line react-hooks/exhaustive-deps
  const startPlay = () => { stop(); stopRef.current = playPerformance(notes, true); setPos(0); };
  const lyric = pos >= 0 && data.lyrics ? [...data.lyrics].reverse().find(([b]) => b * beat <= pos + 0.3)?.[1] : null;
  const g = data.group;
  return (
    <div className={css.overlay} role="dialog" aria-modal="true" aria-label="Ηχογράφηση">
      <section className={`${css.card} ${css.newsCard}`}>
        <h2 className={css.doorName}>{g.song.title}</h2>
        <p className={css.small}>Στην πόρτα: {g.host.name}</p>
        <ul className={css.listenParts}>
          {data.parts.map((p) => {
            const active = pos >= 0 && notes.some((n) => n.part === p.part && n.at <= pos && pos < n.at + 0.14);
            return (
              <li key={p.part} className={`${css[PART_CLASS[p.part]]} ${active ? css.ping : ''}`}>
                <span className="material-symbols-outlined">{partIcon(parts, p.part)}</span>
                <span><small>{partName(parts, p.part)}</small><b>{p.name}</b></span>
                <em className={css.partGrade}>{p.grade}</em>
              </li>
            );
          })}
        </ul>
        <div className={css.meter}><i style={{ width: `${pos < 0 ? 0 : Math.min(100, (100 * pos) / total)}%` }} /></div>
        <p className={css.lyric}>{lyric || '\u00a0'}</p>
        {!sound && <p className={css.small}>Ο ήχος είναι κλειστός στο παιχνίδι, αλλά εδώ ακούγεται: θες να τα ακούσεις, άλλωστε.</p>}
        <div className={css.cardBtns}>
          {pos < 0
            ? <button type="button" className={css.go} onClick={startPlay}><span className="material-symbols-outlined">play_arrow</span> Παίξε</button>
            : <button type="button" className={css.go} onClick={stop}><span className="material-symbols-outlined">stop</span> Σταμάτα</button>}
          <button type="button" className={css.ghost} onClick={() => { stop(); onClose(); }}>Κλείσε</button>
        </div>
      </section>
    </div>
  );
}

// The falling tiles. Everything that changes 60 times a second lives in refs
// (the track's transform is set directly); React re-renders only when a tile
// is hit, held, rolled or missed, or the visible window moves on. Times on performance.now().
function Tiles({ play, parts, sound, finishRef, onDone }) {
  const { tiles, song_tiles: songTiles, bpm, tempo } = play.run;
  const boxRef = useRef(null);
  const trackRef = useRef(null);
  const [h, setH] = useState(600);
  const [, render] = useReducer((x) => x + 1, 0);
  const beatMs = 60000 / (bpm * tempo);
  const st = useRef(null);
  if (!st.current) {
    // the others' parts, to play along with (their hit notes on this chart's clock)
    const acc = (play.run.accomp || []).flatMap((a) => a.notes.flatMap(([b, d, p, roll]) => {
      if (!roll) return [{ part: a.part, t: LEAD_MS + b * beatMs, len: (d * beatMs) / 1000, p }];
      const n = Math.max(3, Math.round((d * beatMs) / 120));
      return Array.from({ length: n }, (_, i) => ({ part: a.part, t: LEAD_MS + b * beatMs + (i * d * beatMs) / n, len: 0.1, p: 0 }));
    })).sort((x, y) => x.t - y.t);
    st.current = {
      t0: performance.now(), res: new Uint8Array(tiles.length), next: 0, songDone: 0, songHits: 0, encoreHits: 0, hitList: [],
      decided: false, encore: false, combo: 0, over: false, lo: 0, hi: 0, loop: 0, press: [0, 0, 0, 0], wrong: -1,
      holding: [-1, -1, -1, -1], rolls: new Map(), acc, accAt: 0, lyric: -1,
      lyrics: (play.run.lyrics || []).map(([b, line]) => [LEAD_MS + b * beatMs, line]),
    };
  }
  const v = (h * 0.8) / (FALL_MS / (tempo || 1)); // px per ms
  const lineY = h * 0.84;

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setH(el.clientHeight || 600));
    ro.observe(el);
    setH(el.clientHeight || 600);
    return () => ro.disconnect();
  }, []);

  const end = useCallback(() => {
    const s = st.current;
    if (s.over) return;
    s.over = true;
    onDone({ hit: s.hitList, encore: s.encoreHits });
  }, [onDone]);
  useEffect(() => { finishRef.current = end; return () => { finishRef.current = null; }; }, [end, finishRef]);

  const sing = (x) => {
    if (play.part === 'triangle' || !x.p) playVoice('triangle', 0, 0.3, sound);
    else {
      playVoice(play.part, x.p, x.len / 1000, sound);
      if (play.part === 'melody') sfx('triangle', sound); // the caroller's triangle on every melody note (user 12-16)
    }
  };
  const resolve = (i, ok) => {
    const s = st.current;
    if (s.res[i]) return;
    s.res[i] = ok ? 1 : 2;
    const x = tiles[i];
    if (ok) {
      s.combo += 1;
      if (x.k === 0) { s.songHits += 1; s.hitList.push(i); } else s.encoreHits += 1;
    } else {
      s.combo = 0;
      sfx('miss', sound);
      buzz();
    }
    if (x.k === 0) s.songDone += 1;
    if (!s.decided && s.songDone >= songTiles) {
      s.decided = true;
      s.encore = s.songHits / songTiles >= 0.75; // B or better: the host shouts "Ξανά!"
      if (!s.encore) setTimeout(end, 700);
    }
    if (!ok && x.k > 0) end(); // the encore ends at the first miss
  };

  // the frame loop: move the track, finish holds, miss what fell past the line, play along, move the window
  useEffect(() => {
    let raf = 0;
    const step = () => {
      const s = st.current;
      if (s.over) return;
      const e = performance.now() - s.t0;
      if (trackRef.current) trackRef.current.style.transform = `translate3d(0, ${lineY + e * v}px, 0)`;
      let changed = false;
      // a hold kept down to its end counts by itself
      for (let lane = 0; lane < 4; lane += 1) {
        const i = s.holding[lane];
        if (i >= 0 && e >= tiles[i].t + tiles[i].len) { s.holding[lane] = -1; resolve(i, true); changed = true; }
      }
      // every tile that has started: missed once its time is past
      for (let i = s.next; i < tiles.length && tiles[i].t <= e; i += 1) {
        if (s.res[i]) continue;
        const x = tiles[i];
        if (x.k > 0 && !s.encore) break; // past the song without an encore: we're ending
        const held = s.holding.includes(i);
        const late = x.kind === 'roll' ? e > x.t + x.len + LATE_MS : !held && e > x.t + LATE_MS;
        if (late) { resolve(i, false); changed = true; if (s.over) return; }
      }
      while (s.next < tiles.length && s.res[s.next]) s.next += 1;
      if (s.encore && s.next >= tiles.length) { end(); return; }
      // the others' parts, under yours
      while (s.accAt < s.acc.length && s.acc[s.accAt].t <= e) {
        const n = s.acc[s.accAt];
        playVoice(n.part, n.p, n.len, sound, 0, 0.55);
        s.accAt += 1;
      }
      // the words of the stanza
      let ly = -1;
      for (let i = 0; i < s.lyrics.length; i += 1) if (s.lyrics[i][0] - 350 <= e) ly = i;
      if (s.decided) ly = -1;
      if (ly !== s.lyric) { s.lyric = ly; changed = true; }
      const lo = s.next;
      let hi = lo;
      const until = e + (lineY + 60) / v;
      while (hi < tiles.length && tiles[hi].t < until) hi += 1;
      const loop = tiles[Math.min(lo, tiles.length - 1)].k;
      if (lo !== s.lo || hi !== s.hi || loop !== s.loop) { s.lo = lo; s.hi = hi; s.loop = loop; changed = true; }
      if (changed) render();
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v, lineY]);

  const press = useCallback((lane) => {
    const s = st.current;
    if (s.over) return;
    const e = performance.now() - s.t0;
    let hit = -1;
    for (let i = s.next; i < tiles.length && tiles[i].t <= e + EARLY_MS; i += 1) {
      const x = tiles[i];
      if (s.res[i] || x.lane !== lane || (x.k > 0 && !s.encore) || s.holding.includes(i)) continue;
      const open = x.kind === 'roll' ? e <= x.t + x.len + LATE_MS : x.t >= e - LATE_MS;
      if (open) { hit = i; break; }
    }
    s.press[lane] += 1; // re-mounts the lane's press glow: :active is unreliable on iPhones
    if (hit >= 0) {
      const x = tiles[hit];
      if (x.kind === 'hold') { s.holding[lane] = hit; sing(x); }
      else if (x.kind === 'roll') {
        const n = (s.rolls.get(hit) || 0) + 1;
        s.rolls.set(hit, n);
        playVoice('triangle', 0, 0.2, sound);
        if (n >= (x.need || 3)) resolve(hit, true);
      } else { sing(x); resolve(hit, true); }
    } else {
      sfx('miss', sound);
      buzz();
      s.combo = 0;
      s.wrong = lane;
      if (s.encore) { end(); return; } // a wrong tap in the encore is a miss too
    }
    render();
  }, [tiles, sound, end]); // eslint-disable-line react-hooks/exhaustive-deps

  const release = useCallback((lane) => {
    const s = st.current;
    const i = s.holding[lane];
    if (s.over || i < 0) return;
    s.holding[lane] = -1;
    const x = tiles[i];
    const e = performance.now() - s.t0;
    resolve(i, e >= x.t + x.len * HOLD_OK - 60); // let go too soon: a miss
    render();
  }, [tiles]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const down = (e) => {
      const lane = KEYS[e.key.toLowerCase()];
      if (lane == null || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      press(lane);
    };
    const up = (e) => {
      const lane = KEYS[e.key.toLowerCase()];
      if (lane == null) return;
      release(lane);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, [press, release]);

  const s = st.current;
  const shown = [];
  for (let i = Math.max(0, s.lo - 8); i < s.hi; i += 1) shown.push(i); // a few already-played tiles stay to fade out
  const e0 = performance.now() - s.t0;
  const partCls = css[PART_CLASS[play.part]] || '';
  return (
    <section className={`${css.play} ${partCls}`}>
      <div className={css.playTop}>
        <Portrait host={play.host} />
        <span className={css.playText}>
          <b>{play.practice ? 'Εξάσκηση' : play.host.name}</b>
          <small><span className="material-symbols-outlined">{partIcon(parts, play.part)}</span> {partName(parts, play.part)} · {play.title}</small>
        </span>
        <span className={css.score}>{s.songHits + s.encoreHits}</span>
      </div>
      <p className={css.lyric}>{s.lyric >= 0 ? s.lyrics[s.lyric][1] : '\u00a0'}</p>
      <div className={css.lanes} ref={boxRef}>
        {[0, 1, 2, 3].map((lane) => (
          <button key={lane} type="button" className={`${css.lane} ${s.wrong === lane ? css.wrongLane : ''}`} aria-label={`Λωρίδα ${lane + 1}`}
            onPointerDown={(ev) => { ev.preventDefault(); try { ev.currentTarget.setPointerCapture(ev.pointerId); } catch { /* old browsers */ } press(lane); }}
            onPointerUp={() => release(lane)} onPointerCancel={() => release(lane)} onLostPointerCapture={() => release(lane)}
            onContextMenu={(ev) => ev.preventDefault()}
            onAnimationEnd={(ev) => { if (ev.target === ev.currentTarget && s.wrong === lane) { s.wrong = -1; render(); } }}>
            {s.press[lane] > 0 && <span key={s.press[lane]} className={css.press} aria-hidden="true" />}
            {s.holding[lane] >= 0 && <span className={css.holdGlow} aria-hidden="true" />}
            <span className={css.key} aria-hidden="true">{'DFJK'[lane]}</span>
          </button>
        ))}
        <div className={css.track} ref={trackRef} aria-hidden="true">
          {shown.map((i) => {
            const x = tiles[i];
            const long = x.kind === 'hold' || x.kind === 'roll';
            const tall = long ? Math.max(64, x.len * v - 6) : Math.max(64, Math.min(88, x.len * v - 6)); // a thumb's worth
            const top = long ? -(x.t + x.len) * v + 3 : -x.t * v - tall;
            const rolled = x.kind === 'roll' ? s.rolls.get(i) || 0 : 0;
            return (
              <i key={i} className={`${css.tile} ${long ? css[x.kind] : ''} ${x.dbl ? css.dbl : ''} ${s.res[i] === 1 ? css.hit : s.res[i] === 2 ? css.miss : ''} ${s.holding.includes(i) ? css.held : ''}`}
                style={{ left: `${x.lane * 25}%`, top: `${top}px`, height: `${tall}px` }}>
                {x.kind === 'roll' && !s.res[i] && <b className={css.rollCount}>{Math.max(0, (x.need || 3) - rolled)}</b>}
              </i>
            );
          })}
        </div>
        <div className={css.hitLine} style={{ top: `${lineY}px` }} aria-hidden="true" />
        {s.combo >= 5 && <div className={css.combo} aria-hidden="true">{s.combo}</div>}
        {s.encore && <div className={css.encore} key={s.loop}>Ξανά!{s.loop > 1 && ` x${s.loop}`}</div>}
        {e0 < 1800 && <div className={css.ready}>{play.run.accomp?.length ? 'Η παρέα ξεκινάει...' : 'Έτοιμοι...'}</div>}
      </div>
    </section>
  );
}
