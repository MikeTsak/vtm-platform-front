// The Haven: the snow game's weekend shelter (back/services/snowElysium.js, /api/snow/ely).
// Full screen like the casino and the Κάλαντα. A cut-away vault: a lift down the left, three slots a floor out from it:
// ΔΕΗ, ΕΥΔΑΠ, the taverna, the refinery, the snow machines and the V5 Haven merits. Residents are
// bought with snow, dragged from room to room (long-press on a phone; their card has a list too),
// rooms are tapped to collect, incidents tapped to put out. Everything shown is the server's; the
// only maths here is the stock ticking up between polls.
// Art: sprite-stacked sheets baked by front/scripts/elysium_sprites.py into /voxels/.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import api, { formatApiError } from '../core/api';
import { fmtSnow } from './snowArt';
import { sfx } from './snowSynth';
import { useAmbience } from './snowAmbience';
import { visitDay } from './snowElysiumDay';
import { bubbleFor } from './snowElysiumTalk';
import { nextMove } from './snowHavenHint';
import { Starter, Coach, WelcomeBack, useIntro, useCheers, bestRooms, Guide, point } from './snowHavenGuide';
import { RoomProps, Earth, Skyline, Block, Kiosk, KioskCat, StreetLife, IncidentFx, Signature, sigOf, EraProp, StreetSnow, athensHour, eraOf, skyOf, useAthensHour } from './snowHavenArt';
import css from '../styles/SnowElysium.module.css';

const ART = '/voxels/';
const POLL_MS = 30e3;
const KINDS = [
  { id: 'all', name: 'Όλοι' },
  { id: 'greek', name: 'Όλυμπος' },
  { id: 'vampire', name: 'Βρικόλακες' },
  { id: 'xmas', name: 'Χριστούγεννα' },
  { id: 'folk', name: 'Λαογραφία' },
  { id: 'beast', name: 'Θηρία & Μάγοι' },
];
const ICON = {
  hatch: 'snowing', dorm: 'bed', power: 'bolt', water: 'water_drop', food: 'restaurant', fuel: 'oil_barrel', machine: 'ac_unit', blood: 'bloodtype',
  storage: 'inventory_2', nuclear: 'emergency_heat', magic: 'auto_awesome', security: 'security', watchmen: 'local_police',
  library: 'menu_book', machineshop: 'construction', armory: 'swords', location: 'location_on', luxury: 'diamond', postern: 'door_open',
  cell: 'lock', lab: 'science', surgery: 'medical_services', business: 'storefront', warding: 'shield_moon', shrine: 'self_improvement',
  holy: 'church', furcus: 'landslide',
};
const RES_ICON = { power: 'bolt', water: 'water_drop', food: 'restaurant', fuel: 'oil_barrel', blood: 'bloodtype', snow: 'ac_unit' };
const FLAW_ICON = { creepy: 'visibility', haunted: 'skull', compromised: 'report', shared: 'group' };
const STAT_SHORT = { phys: 'Physical', soc: 'Social', men: 'Mental' }; // V5 order, in English
const STAT_ICON = { phys: 'fitness_center', soc: 'forum', men: 'psychology' };
// mood 0-100 as a face (the engine works it in: x0.85 at 0 up to x1.15 at 100, and less trouble)
const moodOf = (h) => (h >= 75 ? 'sentiment_very_satisfied' : h >= 50 ? 'sentiment_satisfied' : h >= 25 ? 'sentiment_neutral' : 'sentiment_dissatisfied');
const moodCls = (h) => (h >= 60 ? css.moodHi : h < 35 ? css.moodLo : '');
const avgMood = (house, ids) => (ids.length ? Math.round(ids.reduce((s, id) => s + (house.who[id]?.happy ?? 50), 0) / ids.length) : null);
const hhmm = (ms) => new Date(ms).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' });
// how long until a room's store is full: 14′, 2.5ώ, or full
const fillIn = (r) => (r.stuck ? 'Γεμάτη αποθήκη' : r.live >= r.cap * 0.98 ? 'Γεμάτο' : r.rate > 0 ? ((r.cap - r.live) / r.rate < 1 ? mins(((r.cap - r.live) / r.rate) * 3600e3) : `${((r.cap - r.live) / r.rate).toFixed(1)}ώ`) : '');
const NEWS_ICON = { inc: 'local_fire_department', ok: 'check_circle', leave: 'logout', up: 'trending_up' };
const fxText = (fx) => Object.entries(fx).map(([k, v]) => FX_TEXT[k]?.(v)).filter(Boolean).join(', ');
const FX_TEXT = {
  risk: (v) => `Περιστατικά ${v > 0 ? '+' : ''}${Math.round(v * 100)}%`, guard: (v) => `Φρουροί: ${v.toFixed(1)}/λεπτό σε κάθε περιστατικό`,
  build: (v) => `Χτίσιμο -${Math.round(Math.min(0.5, v) * 100)}%`, tap: (v) => `Πάτημα σε περιστατικό +${Math.round(v * 100)}%`,
  out: (v) => `Παραγωγή +${Math.round(v * 100)}%`, happy: (v) => `Κέφι ${v > 0 ? '+' : ''}${Math.round(v)}`,
  rush: (v) => `Rush ${Math.round(v * 100)}% ρίσκο`, gate: (v) => `Πύλη ${Math.round(v * 100)}% πιο συχνά`,
  snow: (v) => `Χιονομηχανές +${Math.round(v * 100)}%`, blood: (v) => `Αίμα +${Math.round(v * 100)}%`,
  ward: (v) => `Warding -${Math.round(v * 100)}%`, magic: (v) => `Μαγικό Εργαστήριο +${Math.round(v * 100)}%`,
  holy: () => 'Holy Ground: μία φορά τη μέρα', haunt: (v) => `Haunted +${Math.round(v * 100)}%`,
  raid: (v) => `Έφοδοι ${Math.round(v * 100)}%/ώρα`, rent: (v) => `Ενοίκιο ${Math.round(v * 100)}% του χιονιού`,
};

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

// A resident from the shared thumbnail atlas, feet on the parent's anchor.
// face: just the head and shoulders, for a round icon (ht: where the figure starts in its thumb)
function Thumb({ id, man, k = 1, face = false }) {
  const m = man?.creatures?.[id];
  if (!m) return null;
  const { cols, h, ay } = man.thumb;
  return (
    <span
      className={css.sprite}
      style={{
        width: man.fw * k, height: h * k, marginLeft: -m.ax * k, marginTop: face ? -((m.ht ?? 26) - 2) * k : -ay * k,
        backgroundImage: `url(${ART}thumbs.${man.ext || 'png'}?v=${man.v ?? 0})`, backgroundSize: `${man.fw * cols * k}px auto`,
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
        backgroundImage: `url(${ART}${id}.${man.ext || 'png'}?v=${man.v ?? 0})`, backgroundSize: `${man.fw * man.dirs * k}px ${m.fh * man.poses.length * k}px`,
        '--strip': `${-man.fw * man.dirs * k}px`,
      }}
      aria-hidden="true"
    />
  );
}

// ---- weather: the snow over the whole screen. Calm at night, light by day, heavier in the small
// hours, gusts as the strike comes, a blizzard while it lasts (looks only) ----
const WEATHER = {
  light: { n: 10, d: 9, wind: 10 }, calm: { n: 18, d: 7, wind: 18 }, heavy: { n: 28, d: 6, wind: 26 },
  gusts: { n: 24, d: 5, wind: 90 }, storm: { n: 44, d: 3.2, wind: 170 },
};
function Weather({ kind }) {
  const w = WEATHER[kind] || WEATHER.calm;
  return (
    <div className={`${css.snow} ${kind === 'storm' || kind === 'gusts' ? css.windy : ''}`} style={{ '--wind': `${w.wind}px` }} aria-hidden="true">
      {Array.from({ length: w.n }, (_, i) => <i key={i} style={{ '--x': `${(i * 41) % 100}%`, '--d': `${w.d + (i % 6) * (w.d / 7)}s`, '--delay': `${-(i * 0.9)}s` }} className={i % 5 === 0 ? css.big : undefined} />)}
    </div>
  );
}

// A resident's sheet: one row per pose frame, named in manifest.poses (idle, walk ×2, work ×2,
// dance ×2, talk ×2, tinker ×2, rest, fight ×2); columns: 8 directions, front first. The mode
// says which rows CSS steps through. Working rooms pick the motion by the attribute they want:
// Physical hammers (work), Mental fiddles with the machine (tinker), Social talks to the customer.
const POSE_OF = { idle: 'idle', still: 'idle', walk: 'walk', work: 'work', tinker: 'tinker', serve: 'talk', talk: 'talk', dance: 'dance', rest: 'rest', fight: 'fight' };
const FACING = new Set(['walk', 'fight', 'talk']); // these turn to face left or right
const SIDE_ON = new Set(['work', 'tinker', 'serve', 'fight']); // at a station: the three-quarter view
function Actor({ id, man, mode, dir, k = 1 }) {
  const m = man?.creatures?.[id];
  if (!m) return null;
  const row = (n) => `${-n * m.fh * k}px`;
  const col = (n) => `${-n * man.fw * k}px`;
  const name = POSE_OF[mode] || 'idle';
  const from = Math.max(0, man.poses.indexOf(name));
  const to = Math.max(from, man.poses.lastIndexOf(name)) + 1;
  return (
    <span
      className={`${css.sprite} ${css.actor} ${css[`a_${mode}`] || ''}`}
      style={{
        width: man.fw * k, height: m.fh * k, marginLeft: -m.ax * k, marginTop: -m.ay * k,
        backgroundImage: `url(${ART}${id}.${man.ext || 'png'}?v=${man.v ?? 0})`, backgroundSize: `${man.fw * man.dirs * k}px ${m.fh * man.poses.length * k}px`,
        backgroundPosition: `${col(dir && FACING.has(mode) ? (dir === 'l' ? 6 : 2) : SIDE_ON.has(mode) ? 1 : 0)} ${row(from)}`,
        '--from': row(from), '--to': row(to),
        '--front': col(0), '--spin': col(8),
        '--delay': `${-((id.charCodeAt(0) * 7 + id.length * 13) % 40) / 10}s`,
      }}
      aria-hidden="true"
    />
  );
}

// residents in the rooms: double size where there is room for it (pixel art keeps whole steps)
const BIG = typeof window !== 'undefined' && window.matchMedia?.('(min-width: 700px)').matches ? 2 : 1;

const Dots = ({ n, max = 5 }) => (
  <span className={css.dots} aria-label={`${n} από ${max}`}>{'●'.repeat(n)}<span>{'○'.repeat(Math.max(0, max - n))}</span></span>
);
const Rank = ({ r }) => <b className={`${css.rank} ${css[`rank${r}`]}`} title={`Tier ${r}`}>{r}</b>;
const Icon = ({ name }) => <span className="material-symbols-outlined" aria-hidden="true">{name}</span>;

// the pair rules, read from the catalog the server sends
const matches = (x, c) => (x[0] === '#' ? !!c.tags?.includes(x.slice(1)) : x === c.id);
const pairHit = (r, p, q) => (matches(r.a, p) && matches(r.b, q)) || (matches(r.a, q) && matches(r.b, p));
const ruleOf = (list, p, q) => list.find((r) => pairHit(r, p, q)) || null;
function partners(cat, list, c) {
  return list.flatMap((r) => {
    const other = matches(r.a, c) ? r.b : matches(r.b, c) ? r.a : null;
    if (!other) return [];
    const names = other[0] === '#' ? cat.creatures.filter((o) => o.id !== c.id && matches(other, o)).map((o) => o.name) : [cat.byId[other]?.name];
    return names.filter(Boolean).map((name) => ({ name, why: r.why }));
  });
}

const when = (ms) => new Date(ms).toLocaleString('el-GR', { weekday: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Athens' });
const mins = (ms) => `${Math.max(0, Math.ceil(ms / 60e3))}′`;
const amount = (makes, v) => (makes === 'snow' ? fmtSnow(Math.floor(v)) : Math.floor(v).toLocaleString('el-GR'));
const freeSeat = (room) => room.ids.length < room.seats;
const canWork = (c, room) => room.type === 'dorm' || (c && c.rooms.includes(room.type));

export default function SnowElysium({ setGs, run, sound, onLeave }) {
  const [data, setData] = useState(null);
  const [at, setAt] = useState(Date.now());
  const [now, setNow] = useState(Date.now());
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [man, setMan] = useState(null);
  const sky = skyOf(useAthensHour()); // Athens' clock, not the phone's
  const [hintOn, setHintOn] = useState(false); // «Τι να κάνω τώρα;», recomputed live while open
  // once the header (and its snow count) scrolls away, the pinned supplies bar shows the snow too
  const topRef = useRef(null);
  const [topOff, setTopOff] = useState(false);
  useEffect(() => {
    const el = topRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([e]) => setTopOff(!e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const [sheet, setSheet] = useState(null); // { hire } | { build, slot? } | { haven } | { room } | { res }
  const [placing, setPlacing] = useState(null); // a room type waiting for a free slot
  const [bubble, setBubble] = useState(null); // { id, text }
  const taps = useRef({}); // incident taps not yet sent, by room

  const load = useCallback(() => api.get('/snow/ely')
    .then(({ data: d }) => { setData(d); setAt(Date.now()); setErr(''); })
    .catch((e) => setErr(formatApiError(e, 'Το Haven είναι κλειστό τώρα.'))), []);
  useEffect(() => { loadFont(); loadManifest().then(setMan); load(); const t = setInterval(load, POLL_MS); return () => clearInterval(t); }, [load]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);

  useEffect(() => setErr(''), [sheet]); // an old refusal must not greet the next sheet
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      if (sheet) setSheet(null);
      else if (placing) setPlacing(null);
      else onLeave();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [sheet, placing, onLeave]);

  const cat = useMemo(() => (data ? { ...data, byId: Object.fromEntries(data.creatures.map((c) => [c.id, c])) } : null), [data]);
  const house = data?.house;
  const balance = data?.balance ?? 0;

  const post = (body, okSound) => run(async () => {
    try {
      const { data: d } = await api.post('/snow/ely', body);
      setGs(d);
      setData((old) => ({ ...old, ...d.ely, balance: d.balance }));
      setAt(Date.now());
      if (okSound) sfx(okSound, sound);
      return d.result || {};
    } catch (e) {
      setErr(formatApiError(e, 'Δεν έγινε.'));
      if (e?.response?.data?.balance != null) setGs(e.response.data);
      return null;
    }
  });
  // a sheet's button: one at a time, closes the sheet on success
  const act = async (body, okSound = 'chime', keep = false) => {
    if (busy) return null;
    setBusy(true);
    setErr('');
    const r = await post(body, okSound);
    setBusy(false);
    if (r && !keep) setSheet(null);
    return r;
  };

  // incident taps go out in batches (the server counts at most six a second)
  useEffect(() => {
    const t = setInterval(() => {
      for (const [room, n] of Object.entries(taps.current)) {
        if (!n) continue;
        taps.current[room] = 0;
        post({ action: 'fight', room, taps: n }).then((r) => { if (r?.done) sfx('jingle', sound); });
      }
    }, 700);
    return () => clearInterval(t);
  }, [sound]); // eslint-disable-line react-hooks/exhaustive-deps

  // now and then one resident says something
  const live = useRef({});
  useEffect(() => {
    const t = setInterval(() => {
      const { house: h, cat: k, party } = live.current;
      const ids = h ? Object.keys(h.who) : [];
      if (!ids.length || document.hidden) return;
      const id = ids[Math.floor(Math.random() * ids.length)];
      const room = h.rooms.find((r) => r.id === h.who[id].r);
      const c = k?.byId[id];
      setBubble({ id, text: bubbleFor(c, { room: room?.type || null, liked: c?.likes === room?.type, party, incident: !!room?.inc, with: h.who[id].r ? ids.filter((o) => o !== id && h.who[o].r === h.who[id].r) : [] }), until: Date.now() + 3200 });
    }, 4200);
    return () => clearInterval(t);
  }, []);

  const st = data?.strike;
  const phase = !st ? null : now < st.from_ms ? 'before' : now < st.until_ms ? 'on' : 'after';
  const open = !!data?.open && now < (data.close_ms ?? Infinity);
  const hrs = open ? Math.max(0, now - at) / 3600e3 : 0;
  const power = powerOf(house, hrs);
  const intro = useIntro(!!(cat && house && open));
  useAmbience(!!sound && !!house && !sheet, house ? house.rooms.map((r) => `${r.id}:${r.type}`).join() : ''); // room sounds for what is on screen
  live.current = { house, cat, party: phase === 'on' };

  // the rooms with their stock ticking up between polls (the server's rate, capped at what they hold)
  const rooms = useMemo(() => (house ? house.rooms.map((r) => ({
    ...r, live: r.makes && !r.inc ? Math.min(r.cap, r.stock + r.rate * hrs) : r.stock,
    hp: r.inc ? Math.max(0, r.inc.hp - (r.localTaps || 0)) : 0,
    // the house store for what it makes is full: tapping it would take nothing, so there is nothing to collect
    stuck: !!r.makes && r.makes !== 'snow' && house.res[r.makes] >= house.cap - 0.1,
  })) : []), [house, hrs]);

  // a floating "+N" where the tap was (or over the bar), and a buzz on a phone
  const [floats, setFloats] = useState([]);
  const fly = (icon, text, snow, x, y) => {
    const f = { key: `${Date.now()}${Math.random()}`, x, y, icon, text, snow };
    setFloats((l) => [...l.slice(-8), f]);
    setTimeout(() => setFloats((l) => l.filter((o) => o !== f)), 1100);
  };
  // and a few of what was made flying from the room into its store up top; dust where something is built
  const [bits, setBits] = useState([]);
  const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const burst = (list) => {
    if (calm() || !list.length) return;
    setBits((l) => [...l.slice(-40), ...list]);
    setTimeout(() => setBits((l) => l.filter((o) => !list.includes(o))), 1200);
  };
  const toStore = (makes, x, y) => {
    // the snow count sits in the header and (scrolled) in the pinned bar: fly to the one in view
    const t = [...document.querySelectorAll(`[data-res="${makes}"]`)].map((e) => e.getBoundingClientRect()).find((b) => b.height && b.bottom > 0);
    if (!t) return;
    burst(Array.from({ length: 5 }, (_, i) => ({ key: `${Date.now()}${Math.random()}`, kind: 'fly', icon: RES_ICON[makes], x: x + (i - 2) * 9, y,
      dx: t.left + t.width / 2 - x - (i - 2) * 9, dy: t.top + t.height / 2 - y, delay: i * 60 })));
  };
  const dust = (el) => {
    const b = el?.getBoundingClientRect();
    if (!b) return;
    burst(Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      return { key: `${Date.now()}${Math.random()}`, kind: 'dust', x: b.left + b.width / 2, y: b.top + b.height * 0.7, dx: Math.cos(a) * (30 + (i % 3) * 14), dy: Math.sin(a) * 18 - 10, delay: (i % 4) * 30 };
    }));
  };
  const float = (r, x, y) => { fly(RES_ICON[r.makes], `+${amount(r.makes, r.live)}`, r.makes === 'snow', x, y); toStore(r.makes, x, y); };
  // the kiosk on the street: once a day, a little snow
  const kiosk = async (e) => {
    const b = e.currentTarget.getBoundingClientRect();
    const r = await act({ action: 'kiosk' }, 'jingle', true);
    if (r?.snow) fly('ac_unit', `+${fmtSnow(r.snow)}`, true, b.left + b.width / 2, b.top + 10);
  };
  const collect = (r, e) => {
    sfx('chime', sound);
    navigator.vibrate?.(12);
    const b = e?.currentTarget?.getBoundingClientRect?.();
    float(r, b ? b.left + b.width / 2 : window.innerWidth / 2, b ? b.top : window.innerHeight / 2);
    post({ action: 'collect', room: r.id });
  };
  const collectAll = () => {
    sfx('jingle', sound);
    navigator.vibrate?.([10, 40, 10]);
    let i = 0;
    for (const r of rooms) {
      if (!(r.makes && !r.stuck && r.live >= Math.max(0.5, r.cap * 0.05))) continue;
      const el = document.querySelector(`[data-room="${r.id}"]`)?.getBoundingClientRect();
      setTimeout(() => float(r, el ? el.left + el.width / 2 : window.innerWidth / 2, el ? el.top + 30 : window.innerHeight / 2), i * 90);
      i += 1;
      post({ action: 'collect', room: r.id });
    }
  };
  const tapIncident = (r) => {
    taps.current[r.id] = (taps.current[r.id] || 0) + 1;
    setData((d) => ({ ...d, house: { ...d.house, rooms: d.house.rooms.map((x) => (x.id === r.id ? { ...x, localTaps: (x.localTaps || 0) + 0.5 * (1 + (d.house.fx?.tap || 0)) } : x)) } }));
    sfx('thunk', sound);
  };
  const move = (id, room) => post({ action: 'assign', id, room: room && room.type !== 'dorm' ? room.id : null }, 'knock');
  const build = (type, slot) => {
    setPlacing(null);
    const el = document.querySelector(`[data-slot="${slot[0]}-${slot[1]}"]`);
    act({ action: 'build', type, f: slot[0], x: slot[1] }, 'jingle').then((r) => { if (r) dust(el); });
  };

  const weather = phase === 'on' ? 'storm' : phase === 'before' && st && st.from_ms - now < 3 * 3600e3 ? 'gusts' : sky === 'day' ? 'light' : sky === 'late' ? 'heavy' : 'calm';
  const snowRate = rooms.filter((r) => r.makes === 'snow').reduce((s, r) => s + r.rate, 0);
  const cheer = useCheers(house, cat);
  const hint = hintOn && cat && house ? nextMove(cat, house, rooms, balance) : null;
  const ready = rooms.filter((r) => r.makes && !r.stuck && r.live >= Math.max(0.5, r.cap * 0.05)).length;

  return createPortal(
    <div className={css.night} lang="el" role="dialog" aria-modal="true" aria-label="Το Haven σου">
      <Weather kind={weather} />
      <header className={css.top} ref={topRef}>
        <button type="button" className={css.back} onClick={sheet ? () => setSheet(null) : onLeave}>
          <Icon name="arrow_back" /><span>{sheet ? 'Πίσω' : 'Στο χιόνι'}</span>
        </button>
        <h1 className={css.title}>Haven {house && <Dots n={house.haven.lvl} max={3} />}</h1>
        {cat && <button type="button" className={css.help} onClick={() => setSheet({ guide: true })} aria-label="Πώς παίζεται"><Icon name="help" /></button>}
        {cat && house && open && <button type="button" className={css.help} onClick={() => setHintOn((v) => !v)} aria-label="Τι να κάνω τώρα;" aria-expanded={hintOn}><Icon name="tips_and_updates" /></button>}
        <span className={css.purse} data-res="snow">
          <Icon name="ac_unit" /><span>{fmtSnow(Math.floor(balance))}{snowRate > 0 && <small className={css.up}>+{fmtSnow(Math.floor(snowRate))}/ώρα</small>}</span>
        </span>
      </header>
      {cat && house && <Supplies house={house} hrs={hrs} snow={topOff ? balance : null} />}
      {err && <p className={css.err} role="alert" onClick={() => setErr('')}>{err}</p>}

      {st && phase !== 'after' && (
        <p className={`${css.strike} ${phase === 'on' ? css.strikeOn : ''}`}>
          <Icon name="campaign" />
          {phase === 'before'
            ? <>Απεργία {when(st.from_ms)} έως {when(st.until_ms)}: οι ένοικοι θα δουλεύουν στο {Math.round(st.pay * 100)}% και θα γιορτάζουν, με ×{data.rules.party} περιστατικά.</>
            : <>ΑΠΕΡΓΙΑ ως {when(st.until_ms)}. Δουλεύουν στο {Math.round(st.pay * 100)}%, περιστατικά ×{data.rules.party}.</>}
        </p>
      )}

      {!data && !err && <p className={css.hint}>Ανοίγουν οι πόρτες...</p>}
      {cat && !house && open && <Founding cat={cat} man={man} balance={balance} busy={busy} onFound={() => act({ action: 'found' }, 'jingle')} />}
      {cat && !open && !house && <p className={css.hint}>Το Haven έκλεισε.</p>}

      {cat && house && (
        <>
          {!open && <p className={css.hint}>Το Haven έκλεισε. Ό,τι μάζεψες μένει στο χιόνι σου.</p>}

          {open && (
            <nav className={css.dock} aria-label="Ενέργειες">
              <button type="button" className={css.dockBtn} data-guide="hire" onClick={() => setSheet({ hire: true })}><Icon name="person_add" /><span>Ένοικοι</span></button>
              <button type="button" className={css.dockBtn} data-guide="build" onClick={() => setSheet({ build: true })}><Icon name="add_home" /><span>Χτίσε</span></button>
              <button type="button" className={`${css.dockBtn} ${css.dockMain}`} data-guide="collect" disabled={!ready} onClick={collectAll} aria-label={`Μάζεψε όλα (${ready})`}>
                <Icon name="back_hand" />{ready > 0 && <b>{ready}</b>}
              </button>
              <button type="button" className={css.dockBtn} data-guide="haven" onClick={() => setSheet({ haven: true })}><Icon name="castle" /><span>Haven</span></button>
              <button type="button" className={css.dockBtn} data-guide="stats" onClick={() => setSheet({ stats: true })}><Icon name="monitoring" /><span>Stats</span></button>
            </nav>
          )}
          {bits.map((b) => (
            <span key={b.key} className={b.kind === 'fly' ? css.bitFly : css.bitDust} style={{ left: b.x, top: b.y, '--dx': `${b.dx}px`, '--dy': `${b.dy}px`, animationDelay: `${b.delay}ms` }} aria-hidden="true">
              {b.icon && <Icon name={b.icon} />}
            </span>
          ))}
          {floats.map((f) => (
            <span key={f.key} className={`${css.float} ${f.snow ? css.floatSnow : ''}`} style={{ left: f.x, top: f.y }} aria-hidden="true"><Icon name={f.icon} />{f.text}</span>
          ))}
          {open && <Gate cat={cat} man={man} house={house} now={now} balance={balance} busy={busy}
            onAdmit={(id) => act({ action: 'admit', id, gate: true }, 'jingle')} onNo={() => act({ action: 'dismiss' }, 'knock')} />}
          {placing && (
            <p className={css.placing}>
              <Icon name="touch_app" />Διάλεξε θέση για {cat.types[placing].name} ({fmtSnow(house.prices[placing].build)})
              <button type="button" onClick={() => setPlacing(null)}>Άκυρο</button>
            </p>
          )}

          {open && <Starter cat={cat} house={house} />}
          <House
            cat={cat} man={man} house={house} rooms={rooms} open={open} placing={placing} bubble={bubble && now < bubble.until ? bubble : null}
            party={phase === 'on'} sky={sky} storm={phase === 'on'} power={power} weather={weather} snowRate={snowRate} strike={st} phase={phase} close={data.close_ms ?? st?.until_ms}
            onCollect={collect} onTap={tapIncident} onMove={move} onKiosk={kiosk} busy={busy}
            onRoom={(r) => setSheet({ room: r.id })} onRes={(id) => setSheet({ res: id })}
            onSlot={(slot) => (placing ? build(placing, slot) : setSheet({ build: true, slot }))}
            onSay={(id, text) => setBubble({ id, text, until: Date.now() + 3200 })}
          />
          {open && <Goals house={house} busy={busy} onClaim={(i) => act({ action: 'claim', goal: i }, 'jingle')} />}
          <News house={house} />
          {open && !sheet && !intro && (hint
            ? (
              <aside className={css.coach} role="status">
                <Icon name={hint.icon} />
                <div><b>Τι να κάνω τώρα;</b><p>{hint.text}</p></div>
                <div className={css.coachBtns}>
                  {hint.at && <button type="button" onClick={() => point(hint.at, css.spot, hint.room)}>Δείξε μου</button>}
                  <button type="button" onClick={() => setHintOn(false)}>Εντάξει</button>
                </div>
              </aside>
            )
            : <Coach house={house} />)}
          {open && <WelcomeBack house={house} ready={ready} onCollectAll={collectAll} hold={intro} />}
          {cheer && <p className={css.cheer} role="status"><Icon name={cheer.icon} />{cheer.text}</p>}
          <Rules cat={cat} />
        </>
      )}

      {sheet && cat && house && (
        <div className={css.scrim} onClick={() => setSheet(null)}>
          <section className={css.sheet} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            {err && <p className={css.err} role="alert" onClick={() => setErr('')}>{err}</p>}
            {sheet.stats && <Stats cat={cat} man={man} house={house} />}
            {sheet.guide && <Guide cat={cat} />}
            {sheet.hire && <Hire cat={cat} man={man} house={house} balance={balance} busy={busy} onAdmit={(id) => act({ action: 'admit', id }, 'jingle', true)} />}
            {sheet.build && <Build cat={cat} house={house} balance={balance} busy={busy} slot={sheet.slot}
              onUnlock={(type) => act({ action: 'unlock', type }, 'jingle', true)}
              onBuild={(type) => (sheet.slot ? build(type, sheet.slot) : (setPlacing(type), setSheet(null)))} />}
            {sheet.haven && <HavenSheet cat={cat} house={house} balance={balance} busy={busy}
              onRaise={() => act({ action: 'haven' }, 'jingle', true)} onFlaw={(flaw, take) => act({ action: 'flaw', flaw, take }, take ? 'jingle' : 'chime', true)} />}
            {sheet.room && <RoomSheet cat={cat} man={man} house={house} room={rooms.find((r) => r.id === sheet.room)} balance={balance} busy={busy} open={open}
              onCollect={(r) => { collect(r); setSheet(null); }} onRes={(id) => setSheet({ res: id })}
              onPut={(id) => move(id, rooms.find((r) => r.id === sheet.room))}
              onDo={(action) => {
                const el = document.querySelector(`[data-room="${sheet.room}"]`);
                act({ action, room: sheet.room }, action === 'demolish' ? 'knock' : 'jingle').then((r) => { if (r && (action === 'upgrade' || action === 'merge')) dust(el); });
              }} />}
            {sheet.res && house.who[sheet.res] && <Resident cat={cat} man={man} house={house} id={sheet.res} busy={busy} open={open}
              onMove={(room) => { move(sheet.res, room); setSheet(null); }} onEvict={() => act({ action: 'evict', id: sheet.res }, 'knock')} />}
            <button type="button" className={css.close} onClick={() => setSheet(null)}>Κλείσε</button>
          </section>
        </div>
      )}
    </div>,
    document.body,
  );
}

// When the store of power is empty and more is drawn than made, the engine slows every room by the
// same share: what is made over what is drawn. 1 = enough power.
function powerOf(house, hrs) {
  if (!house) return 1;
  const draw = house.rooms.reduce((s, r) => s + (r.draw || 0), 0);
  const live = house.res.power + house.flow.power * hrs;
  if (draw <= 0 || live > 0.5 || house.flow.power >= 0) return 1;
  return Math.max(0, Math.min(1, (draw + house.flow.power) / draw));
}

// ---- supplies: what's in store, what comes and goes an hour, how long it lasts ----
function Supplies({ house, hrs, snow = null }) {
  const short = house.short > 0.5;
  const power = powerOf(house, hrs);
  return (
    <section className={css.supplies} data-guide="hud" aria-label="Αποθήκες">
      {snow != null && (() => {
        const [num, name] = fmtSnow(Math.floor(snow)).split(' ');
        return <div data-res="snow" className={css.supply} title="Το χιόνι σου"><Icon name="ac_unit" /><b>{num}</b><small>{name || 'χιόνι'}</small></div>;
      })()}
      {Object.entries(house.res).map(([k, v]) => {
        const flow = house.flow[k];
        if ((k === 'fuel' || k === 'blood') && v < 0.5 && Math.abs(flow) < 0.01 && !house.rooms.some((r) => r.makes === k)) return null; // shown once the house uses it
        const live = Math.max(0, Math.min(house.cap, v + flow * hrs));
        const left = flow < 0 ? live / -flow : Infinity;
        const warn = flow < 0 && left < 3;
        return (
          <div key={k} data-res={k} className={`${css.supply} ${warn ? css.warn : ''}`} title={warn ? `Τελειώνει σε ${left.toFixed(1)} ώρες` : ''}>
            <Icon name={RES_ICON[k]} />
            <b>{Math.floor(live)}</b>
            <i style={{ width: `${Math.min(100, (live / house.cap) * 100)}%` }} />
            <small className={flow >= 0 ? css.up : css.down}>{flow >= 0 ? '+' : ''}{flow.toFixed(1)}/ώ</small>
          </div>
        );
      })}
      {Object.keys(house.who).length > 0 && (() => {
        const m = avgMood(house, Object.keys(house.who));
        return <div className={`${css.supply} ${moodCls(m)}`} title="Μέσο κέφι: όσο πιο ψηλά, τόσο πιο πολλή δουλειά και λιγότερα περιστατικά"><Icon name={moodOf(m)} /><b>{m}%</b><small>κέφι</small></div>;
      })()}
      {power < 0.97 && (
        <p className={css.shortage} role="alert">
          <Icon name="power_off" />Δεν φτάνει το ρεύμα: όλα τα δωμάτια δουλεύουν στο {Math.round(power * 100)}%. Βάλε κόσμο στη ΔΕΗ ή χτίσε κι άλλη.
        </p>
      )}
      {short && (
        <p className={css.shortage} role="alert">
          <Icon name="warning" />Λείπουν φαγητό ή νερό: σε {Math.max(0, house.leave_h - house.short).toFixed(1)} ώρες ο πιο δυστυχισμένος φεύγει.
        </p>
      )}
    </section>
  );
}

// ---- life in the rooms: everyone has a spot (% of the room's width) and wanders off it now and
// then (resting ones more than working ones); a pair with a beef walks up and squares off; friends
// (and, in the dorm, any two at rest) walk over for a chat. Looks only: the server already decided
// who works, how well, who can't stand whom and who gets on.
const WANDER = { work: 0.03, rest: 0.08 }; // chance a half-second
const SIG_CHANCE = 0.006; // per half-second tick: about once every minute and a half
const CHAT = { friends: 0.02, dorm: 0.015 }; // chance a half-second a pair starts talking
function useRoam(cat, rooms, inDorm, party, onSay) {
  const [, setTick] = useState(0);
  const spots = useRef({}); // id -> { room, x, dir, dur, walk: till (ms), fight: till (ms) }
  const visits = useRef({}); // id -> { to: room id, until (ms) }: off-shift residents calling on another room
  const live = useRef(null);
  live.current = { cat, rooms, inDorm, party, onSay };
  useEffect(() => {
    const t = setInterval(() => {
      if (document.hidden) return;
      const { cat: ct, rooms: rs, inDorm: d, party: p, onSay: say } = live.current;
      const now = Date.now();
      const old = spots.current;
      const next = {};
      const v = visitDay(ct, rs, d, p, visits.current, old, now, athensHour(now));
      for (const r of rs) {
        const ids = (r.type === 'dorm' ? d[r.id] || [] : r.ids).filter((id) => !v[id]).concat(Object.keys(v).filter((id) => v[id].to === r.id));
        const pace = 85 * Math.max(1, r.w); // ms per % of the width: wide rooms take longer to cross
        const go = (s, to, dir = to > s.x ? 'r' : 'l') => {
          const dur = Math.round(Math.abs(to - s.x) * pace);
          return { ...s, x: to, dir, dur, walk: now + dur };
        };
        ids.forEach((id, i) => {
          let s = old[id]?.room === r.id ? old[id] : { room: r.id, x: ((i + 0.5) / ids.length) * 76 + 12, dir: i % 2 ? 'l' : 'r', dur: 0, walk: 0, fight: 0, chat: 0 };
          if (v[id] && old[id]?.room !== r.id) s = go({ ...s, x: 4 }, 20 + Math.random() * 60); // a visitor walks in from the lift
          const resting = r.type === 'dorm' || !!v[id] || !(r.work?.[id] > 0);
          if (!p && !r.inc && now > s.walk && now > s.fight && now > s.chat && Math.random() < (resting ? WANDER.rest : WANDER.work)) {
            s = go(s, Math.max(10, Math.min(90, resting ? 10 + Math.random() * 80 : s.x + (Math.random() - 0.5) * 28)));
          } else if (!p && !r.inc && now > s.walk + 400 && now > s.fight && now > s.chat && now > (s.sig || 0) + 20000 && Math.random() < SIG_CHANCE) {
            s = { ...s, sig: now + 2000 }; // its signature move (drawn only for residents that have one)
          }
          next[id] = s;
        });
        // two walk up to each other, face to face, then square off (a beef) or talk (friends)
        const meet = (a, b, what, ms) => {
          const A = next[a];
          const B = next[b];
          if (!A || !B || p || r.inc || [A, B].some((o) => now < o.walk || now < o.fight || now < o.chat)) return false;
          const m = Math.max(18, Math.min(82, (A.x + B.x) / 2));
          const [lo, hi] = A.x <= B.x ? [a, b] : [b, a];
          next[lo] = go(next[lo], m - 7);
          next[hi] = go(next[hi], m + 7);
          next[lo] = { ...next[lo], dir: 'r', [what]: next[lo].walk + ms };
          next[hi] = { ...next[hi], dir: 'l', [what]: next[hi].walk + ms };
          return true;
        };
        for (const b of r.beefs || []) if (Math.random() < 0.025 && meet(b.a, b.b, 'fight', 2400)) say(b.a, b.why);
        for (const b of r.friends || []) if (Math.random() < CHAT.friends && meet(b.a, b.b, 'chat', 3200)) say(b.a, b.why);
        if (r.type === 'dorm' && ids.length > 1 && Math.random() < CHAT.dorm) {
          const a = ids[Math.floor(Math.random() * ids.length)];
          const b = ids.filter((o) => o !== a)[Math.floor(Math.random() * (ids.length - 1))];
          meet(a, b, 'chat', 3200);
        }
      }
      spots.current = next;
      setTick((n) => (n + 1) % 1e6);
    }, 500);
    return () => clearInterval(t);
  }, []);
  return [spots.current, visits.current];
}

// ---- the house: a lift down the left, three slots a floor, rooms, residents you can drag ----
function House({ cat, man, house, rooms, open, placing, bubble, party, sky, storm, weather, snowRate = 0, strike, phase, close, power = 1, busy, onCollect, onTap, onMove, onRoom, onRes, onSlot, onSay, onKiosk }) {
  const [drag, setDrag] = useState(null); // { id, x, y, over }
  const press = useRef(null);
  const floors = house.haven.floors;
  const top = Math.min(floors - 1, Math.max(0, ...rooms.map((r) => r.f)) + 1);
  const idle = Object.keys(house.who).filter((id) => !house.who[id].r);
  // the resting residents fill the dorms in order
  const inDorm = {};
  let k = 0;
  for (const r of rooms.filter((x) => x.type === 'dorm').sort((a, b) => a.f - b.f || a.x - b.x)) {
    inDorm[r.id] = idle.slice(k, k + r.beds);
    k += r.beds;
  }
  const overflow = idle.slice(k);
  const [spots, visits] = useRoam(cat, rooms, inDorm, party, onSay);
  const cols = house.cols || 3;
  // the engine's rule: a free slot, under a floor that stands, at the lift or beside a room
  const buildable = (f, x) => open && !rooms.some((r) => r.f === f && x >= r.x && x < r.x + r.w)
    && (f === 0 || rooms.some((r) => r.f === f - 1)) && (x === 0 || rooms.some((r) => r.f === f && r.x + r.w === x));

  const dropOk = (id, room) => {
    const c = cat.byId[id];
    if (!room || !c) return false;
    if (house.who[id]?.r === room.id) return false;
    if (room.type === 'dorm') return !!house.who[id]?.r;
    return canWork(c, room) && freeSeat(room);
  };

  // pointer: a tap opens the card; a drag (mouse: move a little; touch: hold still, then move) moves
  useEffect(() => {
    const roomAt = (x, y) => {
      const el = document.elementFromPoint(x, y)?.closest('[data-room]');
      return el ? rooms.find((r) => r.id === el.dataset.room) : null;
    };
    const onMoveP = (e) => {
      const p = press.current;
      if (!p) return;
      const far = Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8;
      if (!p.drag) {
        if (!far) return;
        if (p.touch) { clearTimeout(p.timer); press.current = null; return; } // a scroll, not a drag
        p.drag = true;
      }
      const over = roomAt(e.clientX, e.clientY);
      setDrag({ id: p.id, x: e.clientX, y: e.clientY, over: over?.id || null, ok: dropOk(p.id, over) });
    };
    const onUp = (e) => {
      const p = press.current;
      press.current = null;
      if (!p) return;
      clearTimeout(p.timer);
      if (p.drag) {
        const over = roomAt(e.clientX, e.clientY);
        if (dropOk(p.id, over)) onMove(p.id, over);
        setDrag(null);
      } else onRes(p.id);
    };
    const onCancel = () => { if (press.current) clearTimeout(press.current.timer); press.current = null; setDrag(null); };
    const noScroll = (e) => { if (press.current?.drag) e.preventDefault(); };
    window.addEventListener('pointermove', onMoveP);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('touchmove', noScroll, { passive: false });
    return () => {
      window.removeEventListener('pointermove', onMoveP);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('touchmove', noScroll);
    };
  });

  const grab = (e, id) => {
    if (!open || e.button > 0) return;
    e.stopPropagation();
    const p = { id, x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse', drag: false };
    if (p.touch) {
      p.timer = setTimeout(() => {
        if (press.current !== p) return;
        p.drag = true;
        navigator.vibrate?.(15);
        setDrag({ id, x: p.x, y: p.y, over: null, ok: false });
      }, 280);
    }
    press.current = p;
  };

  // what the little one is doing: walking, squaring off, chatting with a friend, working its station
  // (the motion follows the room's attribute), fighting a fire, dancing, sitting down in the dorm
  const t = Date.now();
  const WORK_MOTION = { phys: 'work', men: 'tinker', soc: 'serve' };
  const mode = (id, room, s) => {
    if (room?.still?.some((o) => o.id === id)) return 'still';
    if (party || room?.glenti > t) return 'dance';
    if (room?.inc) return 'fight';
    if (s && t < s.walk) return 'walk';
    if (s && t < s.fight) return 'fight';
    if (s && t < s.chat) return 'talk';
    if (!room) return 'idle';
    if (room.type === 'dorm' || cat.types[room.type].cell) return bubble?.id === id ? 'talk' : 'rest';
    if ((room.work?.[id] ?? 0) > 0) return WORK_MOTION[cat.types[room.type].stat] || 'work';
    return bubble?.id === id ? 'talk' : 'idle';
  };
  const who = (id, room, visiting = false) => {
    const c = cat.byId[id];
    const lifted = drag?.id === id;
    const say = bubble?.id === id ? bubble.text : null;
    const still = room?.still?.find((o) => o.id === id);
    const s = room ? spots[id] : null;
    const m = mode(id, room, s);
    const sig = s && t < (s.sig || 0) && !lifted ? sigOf(c) : null;
    return (
      <button
        key={id} type="button" className={`${css.res} ${lifted ? css.lifted : ''} ${still ? css.stillOne : ''} ${sig === 'swing' ? css.sigSwing : ''}`}
        style={s ? { '--x': `${s.x}%`, '--dur': `${t < s.walk ? s.dur : 0}ms`, '--head': `${((man?.creatures?.[id]?.ay ?? 40) - 4) * BIG}px` } : undefined}
        onPointerDown={(e) => grab(e, id)} onClick={(e) => { e.stopPropagation(); if (!open) onRes(id); }}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onRes(id); } }}
        aria-label={`${c?.name}${visiting ? `, επίσκεψη: ${cat.types[room.type].name}` : room && room.type !== 'dorm' ? `, ${cat.types[room.type].name}` : ', ξεκουράζεται'}`}
      >
        <Actor id={id} man={man} mode={m} dir={s?.dir} k={BIG} />
        {sig && sig !== 'swing' && <Signature kind={sig} />}
        {m === 'fight' && !room?.inc && <span className={css.beefMark} aria-hidden="true"><Icon name="sports_mma" /></span>}
        {still && !sig && <span className={css.stillMark} aria-hidden="true"><Icon name="block" /></span>}
        {say && <span className={css.say}>{say}</span>}
      </button>
    );
  };

  const rows = [];
  for (let f = 0; f <= top; f += 1) {
    const cells = [];
    const era = eraOf(f);
    cells.push(<div key="lift" className={css.shaft} aria-hidden="true"><span>{f + 1}</span></div>);
    for (let x = 0; x < cols; x += 1) {
      const r = rooms.find((o) => o.f === f && o.x === x);
      if (r) {
        const T = cat.types[r.type];
        const ids = r.type === 'dorm' ? inDorm[r.id] || [] : r.ids;
        const ready = r.makes && !r.stuck && r.live >= Math.max(0.5, r.cap * 0.05);
        const full = r.makes && r.live >= r.cap * 0.98;
        const target = drag && drag.over === r.id;
        const busyRoom = !r.inc && r.type !== 'dorm' && !T.cell && Object.values(r.work || {}).some((v) => v > 0);
        cells.push(
          <div
            key={r.id} data-room={r.id} data-type={r.type} data-guide={r.type === 'dorm' ? 'dorm' : 'room'} role="group" aria-label={`${T.name}, επίπεδο ${r.lvl}`}
            className={`${css.room} ${css[`t_${r.type}`] || ''} ${css[`era_${eraOf(f).id}`]} ${ids.length ? '' : css.dark} ${busyRoom ? css.active : ''} ${r.inc ? css.burning : ''} ${target ? (drag.ok ? css.dropOk : css.dropNo) : ''} ${drag && !target && dropOk(drag.id, r) ? css.dropMaybe : ''}`}
            style={{ gridColumn: `${r.x + 2} / span ${r.w}` }}
            onClick={() => (r.inc && open ? onTap(r) : onRoom(r))}
          >
            <span className={css.lamp} aria-hidden="true" />
            <EraProp era={era.id} />
            <RoomProps type={r.type} w={r.w} on={busyRoom || (r.type === 'dorm' && ids.length > 0) || r.glenti > t} />
            {r.inc && <IncidentFx type={r.type} w={r.w} />}
            <header className={css.roomHead}>
              <span className={css.plate} title={T.name}><Icon name={ICON[r.type]} /><span className={r.w > 1 ? '' : css.plateName}>{T.name}</span>{r.w > 1 && <small> ×{r.w}</small>}</span>
              {T.stat && <span className={css.needs} title={`Θέλει ${STAT_SHORT[T.stat]}`}><Icon name={STAT_ICON[T.stat]} /></span>}
              {r.beefs?.length > 0 && <span className={css.beefIco} title="Εδώ μέσα κάποιοι δεν χωνεύονται"><Icon name="sports_mma" /></span>}
              {r.glenti > t && <span className={css.glentiIco} title={`Γλέντι ως ${hhmm(r.glenti)}`}><Icon name="celebration" /></span>}
              {r.type !== 'dorm' && r.ids.length > 0 && (() => { const m = avgMood(house, r.ids); return <span className={`${css.moodIco} ${moodCls(m)}`} title={`Κέφι ${m}%`}><Icon name={moodOf(m)} /></span>; })()}
              {(r.type === 'dorm' || r.seats > 0) && (
                <span className={`${css.count} ${(r.type === 'dorm' ? ids.length >= r.beds : r.ids.length >= r.seats) ? css.countFull : ''}`}
                  aria-label={`${r.type === 'dorm' ? ids.length : r.ids.length} από ${r.type === 'dorm' ? r.beds : r.seats}`}>
                  <Icon name="person" />{r.type === 'dorm' ? ids.length : r.ids.length}/{r.type === 'dorm' ? r.beds : r.seats}
                </span>
              )}
              <Dots n={r.lvl} max={r.max} />
            </header>
            <div className={css.crew}>{ids.filter((id) => !visits[id]).map((id) => who(id, r)).concat(Object.keys(visits).filter((id) => visits[id].to === r.id).map((id) => who(id, r, true)))}</div>
            {r.makes && !r.inc && (
              <div className={`${css.meter} ${full ? css.meterFull : ''}`} aria-hidden="true">
                <i style={{ width: `${Math.min(100, (r.live / Math.max(r.cap, 1e-9)) * 100)}%` }} />
                <span>{r.makes === 'snow' ? <Icon name="ac_unit" /> : `+${r.rate.toFixed(1)}/ώ`}</span>
                <span>{fillIn(r)}</span>
              </div>
            )}
            {ready && !r.inc && open && (
              <button type="button" className={`${css.pop} ${full ? css.popFull : ''}`} onClick={(e) => { e.stopPropagation(); onCollect(r, e); }}
                aria-label={`Μάζεψε ${amount(r.makes, r.live)} ${cat.res[r.makes]}`}>
                <Icon name={RES_ICON[r.makes]} /><b>{amount(r.makes, r.live)}</b>
              </button>
            )}
            {r.inc && (
              <div className={css.fire} data-guide="fire" aria-live="polite">
                <b><Icon name="local_fire_department" />{r.inc.kind}</b>
                <span className={css.hp}><i style={{ width: `${(r.hp / r.inc.max) * 100}%` }} /></span>
                {open && <small>Πάτα γρήγορα!</small>}
              </div>
            )}
          </div>,
        );
        x += r.w - 1;
      } else {
        const can = buildable(f, x) && f < floors;
        cells.push(can
          ? <button key={`e${f}${x}`} type="button" data-guide="slot" data-slot={`${f}-${x}`} className={`${css.empty} ${placing ? css.emptyHot : ''}`} onClick={() => onSlot([f, x])} aria-label={`Χτίσε στον όροφο ${f + 1}`}><Icon name="add" /></button>
          : <div key={`e${f}${x}`} className={css.rock} aria-hidden="true"><Earth f={f} x={x} /></div>);
      }
    }
    rows.push(
      <div key={f} className={`${css.floor} ${css[`slab_${era.id}`]}`}>
        {cells}
        <span className={css.eraTag} title={era.name}>{era.year}</span>
      </div>,
    );
  }

  return (
    <section className={css.house} aria-label={`Haven: ${Object.keys(house.who).length} ένοικοι. Σύρε έναν ένοικο σε άλλο δωμάτιο, ή πάτα τον για την καρτέλα του.`}>
      <Street cat={cat} man={man} house={house} open={open} busy={busy} sky={sky} storm={storm} weather={weather} snowRate={snowRate} onKiosk={onKiosk} />
      <Headlines st={strike} phase={phase} close={close} rate={snowRate} />
      <div className={`${css.floors} ${power < 0.5 ? css.brownout2 : power < 0.97 ? css.brownout : ''}`}>
        <span className={css.car} style={{ '--n': rows.length }} aria-hidden="true" />
        {rows}
      </div>
      {top < floors - 1 ? null : <p className={css.small}>Το Haven {'•'.repeat(house.haven.lvl)} φτάνει ως {floors} ορόφους.</p>}
      {overflow.length > 0 && <div className={css.overflow}>{overflow.map((id) => who(id, null))}</div>}
      <ul className={css.tips}>
        <li><Icon name="pan_tool" />Σύρε έναν ένοικο σε άλλο δωμάτιο (στο κινητό: κράτα τον λίγο και μετά σύρε). Πάτα τον για την καρτέλα του.</li>
        <li><Icon name="elevator" />Όλα ξεκινούν από το ασανσέρ: χτίζεις δίπλα του ή δίπλα σε άλλο δωμάτιο, χωρίς κενά.</li>
        <li><Icon name="join" />Δύο ίδια δωμάτια δίπλα δίπλα, στο ίδιο επίπεδο, γίνονται ένα μεγάλο (ως τρία), που βγάζει λίγο παραπάνω.</li>
      </ul>
      {drag && (
        <span className={`${css.ghost} ${drag.ok ? css.ghostOk : ''}`} style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          <Thumb id={drag.id} man={man} k={1.4} />
        </span>
      )}
    </section>
  );
}

// ---- the street over the Haven: the night city, the block's front door (whoever knocks stands
// there), the residents' notice by the door (today's goals) and the kiosk's daily treat ----
function Street({ cat, man, house, open, busy, sky, storm, weather, snowRate, onKiosk }) {
  const g = house.gate;
  const due = house.daily.filter((d) => d.got >= d.n && !d.paid).length;
  // the kiosk man: reads his paper, and looks up and calls out when he has something for you
  const gift = open && house.kiosk;
  // two small secrets on the street: the Acropolis crane (tap it ten times) and the kiosk cat
  const [egg, setEgg] = useState(null);
  const eggN = useRef({ crane: 0, cat: 0 });
  const say = (at, text) => { setEgg({ at, text, key: Date.now() }); clearTimeout(eggN.current.t); eggN.current.t = setTimeout(() => setEgg(null), 3400); };
  const onCrane = () => { if (++eggN.current.crane % 10 === 0) say('crane', 'Τελείωσαν οι εργασίες στην Ακρόπολη! ...Όχι. Ο γερανός μένει.'); };
  const onPet = () => { const n = ++eggN.current.cat; say('cat', n % 9 === 0 ? 'Η γάτα του περιπτέρου σε διάλεξε. Μην το πεις στον περιπτερά.' : ['Ρρρρ...', 'Μιάου.', 'Ρρρρρρρ...'][n % 3]); };
  const keeper = (
    <span className={css.keeper} aria-hidden="true">
      <Actor id="periptero" man={man} mode={gift ? 'idle' : 'work'} k={BIG} />
      {gift && <span className={css.say}>Κερνάω!</span>}
    </span>
  );
  return (
    <div className={`${css.street} ${storm ? css.stormy : ''}`}>
      <Skyline sky={sky} onCrane={onCrane} />
      {egg && <span key={egg.key} className={`${css.say} ${css.egg}`} style={egg.at === 'crane' ? { left: '71%', top: '8%' } : { left: '74%', top: '26%' }} role="status">{egg.text}</span>}
      <div className={css.block}>
        <Block />
        {g.id && cat.byId[g.id] ? (
          <button type="button" className={css.door} onClick={() => point('gate', css.spot)} aria-label={`${cat.byId[g.id].name} χτυπάει την πόρτα`}>
            <Thumb id={g.id} man={man} k={BIG} /><b className={css.knock}><Icon name="door_front" /></b>
          </button>
        ) : <span className={css.door} aria-hidden="true" />}
        <button type="button" className={`${css.notice} ${due ? css.noticeDue : ''}`} onClick={() => point('goals', css.spot)}
          aria-label={due ? `Στόχοι της ημέρας: ${due} για πληρωμή` : 'Στόχοι της ημέρας'}>
          {due > 0 && <b>{due}</b>}
        </button>
      </div>
      <span className={css.lampPost} aria-hidden="true" />
      {open ? (
        <button type="button" data-guide="kiosk" className={`${css.kiosk} ${house.kiosk ? css.kioskOn : ''}`} aria-disabled={busy || !house.kiosk} onClick={(e) => !busy && house.kiosk && onKiosk(e)}
          aria-label={house.kiosk ? 'Περίπτερο: κάτι για σένα, μία φορά τη μέρα' : 'Περίπτερο: ξαναπέρνα αύριο'}>
          <Kiosk /><KioskCat onPet={onPet} />{keeper}
        </button>
      ) : <span className={css.kiosk} aria-hidden="true"><Kiosk /><KioskCat />{keeper}</span>}
      <span className={css.pavement} aria-hidden="true" />
      <StreetLife sky={sky} />
      <StreetSnow kind={weather} boost={2 * Math.sqrt(snowRate / Math.max(1e-9, house.S / 1000))} />
    </div>
  );
}

// ---- the paper at the kiosk: the story of the weekend, a headline at a time (tap for the next).
// The Helpers strike to go to Κίωνας Φραγκαής' famous Ηλύσιο; the city snows and nobody is left to
// gather it, so the gods and monsters take the jobs. Γαριφαλιά Καληφώνη is going; Κασσιφώνη is not.
function headlinesOf(st, phase, close, rate) {
  const own = rate > 0 ? [`Το Haven σου μαζεύει ${fmtSnow(Math.floor(rate))} χιόνι την ώρα. Η γειτονιά ζηλεύει.`] : ['Το Haven σου περιμένει τον πρώτο του φτυαριστή. Η Καταπακτή είναι ανοιχτή.'];
  const end = close ? [`Τα Haven κλείνουν ${when(close)}. Ό,τι μάζεψες μένει στο χιόνι σου.`] : [];
  if (phase === 'before') return [
    `Οι Helpers ψήφισαν απεργία: ${when(st.from_ms)} κατεβαίνουν στο Ηλύσιο του Κίωνα Φραγκαή.`,
    'Η Αθήνα χιονίζει και δεν έχει μείνει κανείς να το μαζέψει. Θεοί και τέρατα ψάχνουν δουλειά.',
    'Η Γαριφαλιά Καληφώνη επιβεβαιώνει ότι θα είναι στο Ηλύσιο. Όχι, όχι η Κασσιφώνη.',
    ...own,
    'Ο γερανός της Ακρόπολης έκλεισε άλλη μια χρονιά στη θέση του. Κανείς δεν θυμάται πότε ήρθε.',
    ...end,
  ];
  if (phase === 'on') return [
    `ΑΠΕΡΓΙΑ: οι Helpers χορεύουν στο Ηλύσιο του Κίωνα Φραγκαή ως ${when(st.until_ms)}.`,
    'Στο Ηλύσιο τραγουδά η Γαριφαλιά Καληφώνη. Η Κασσιφώνη, για να ξέρουμε, είναι αλλού.',
    'Και τα Haven γλεντάνε: λιγότερη δουλειά, περισσότερα περιστατικά. Έχε τον νου σου.',
    ...own, ...end,
  ];
  return [
    'Τέλος η απεργία: οι Helpers γύρισαν από το Ηλύσιο, κουρασμένοι αλλά ευτυχισμένοι.',
    'Το Ηλύσιο του Κίωνα Φραγκαή θα συζητιέται για χρόνια. Και το χιόνι εκείνης της νύχτας.',
    ...own, ...end,
  ];
}
function Headlines({ st, phase, close, rate }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) setN((x) => x + 1); }, 9000);
    return () => clearInterval(t);
  }, []);
  if (!st) return null;
  const list = headlinesOf(st, phase, close, rate);
  const line = list[n % list.length];
  return (
    <button type="button" className={css.headline} onClick={() => setN((x) => x + 1)} aria-label={`Τα νέα: ${line} (πάτα για το επόμενο)`}>
      <Icon name="newspaper" /><b>Νέα</b><span key={line}>{line}</span>
    </button>
  );
}

// ---- the gate: someone knocking, a little cheaper than hiring by name ----
function Gate({ cat, man, house, now, balance, busy, onAdmit, onNo }) {
  const g = house.gate;
  if (!g.id) {
    // with no free bed nobody knocks at all, so don't promise a knock
    const full = house.pop >= house.beds;
    return <p className={css.small}><Icon name="door_front" /> {full ? 'Στην πύλη δεν χτυπά κανείς όσο δεν έχεις ελεύθερο κρεβάτι: χτίσε ή αναβάθμισε έναν κοιτώνα.' : `Στην πύλη δεν περιμένει κανείς. Επόμενο χτύπημα σε ${mins(g.next - now)}.`}</p>;
  }
  const c = cat.byId[g.id];
  const noBed = house.pop + (c.beds || 1) > house.beds;
  return (
    <section className={css.gate} data-guide="gate" aria-label="Στην πύλη">
      <span className={css.gateThumb}><Thumb id={g.id} man={man} /></span>
      <div className={css.who}>
        <b>{c.name} <Rank r={c.rank} /> <small>χτυπάει την πύλη · φεύγει σε {mins(g.until - now)}</small></b>
        <DotLine dots={c.dots} stats={cat.stats} />
        <span className={css.small}>{c.say[0]?.text}</span>
        {noBed && <span className={css.whyNot}>Δεν έχει κρεβάτι: χτίσε κοιτώνα.</span>}
      </div>
      <div className={css.gateBtns}>
        <button type="button" className={css.admit} disabled={busy || noBed || g.fee > balance} onClick={() => onAdmit(g.id)}><span>Μέσα</span><b>{fmtSnow(g.fee)}</b></button>
        <button type="button" className={css.chip} disabled={busy} onClick={onNo}>Όχι</button>
      </div>
    </section>
  );
}

const DotLine = ({ dots, stats }) => (
  <span className={css.dotLine}>
    {Object.keys(STAT_SHORT).map((k) => <span key={k}>{STAT_SHORT[k]} <Dots n={dots[k]} /></span>)}
  </span>
);

function Goals({ house, busy, onClaim }) {
  return (
    <section className={css.goals} data-guide="goals" aria-label="Στόχοι της ημέρας">
      {house.daily.map((g, i) => {
        const done = g.got >= g.n;
        return (
          <div key={g.k} className={`${css.goal} ${g.paid ? css.goalPaid : done ? css.goalDone : ''}`}>
            <span>{g.text}</span>
            <small>{Math.min(g.got, g.n)}/{g.n}</small>
            {done && !g.paid
              ? <button type="button" disabled={busy} onClick={() => onClaim(i)}><Icon name="redeem" />{fmtSnow(g.reward)}</button>
              : <small>{g.paid ? <Icon name="check" /> : fmtSnow(g.reward)}</small>}
          </div>
        );
      })}
    </section>
  );
}

function News({ house }) {
  if (!house.news.length) return null;
  return (
    <ul className={css.feed} aria-label="Τι έγινε στο Haven">
      {house.news.slice(0, 6).map((n, i) => (
        <li key={`${n.t}${i}`} className={n.k === 'inc' || n.k === 'leave' ? css.bad : ''}>
          <Icon name={NEWS_ICON[n.k] || 'info'} />
          <span>{n.text}</span>
          <small>{new Date(n.t).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' })}</small>
        </li>
      ))}
    </ul>
  );
}

// ---- founding ----
function Founding({ cat, man, balance, busy, onFound }) {
  const S = Math.max(cat.min_s, Math.floor(balance * cat.found_share));
  return (
    <section className={css.found}>
      <div className={css.crowd} aria-hidden="true">
        <div className={css.parade}>{[...cat.creatures, ...cat.creatures].map((c, i) => <span key={i} className={css.crowdOne} style={{ '--i': i }}><Thumb id={c.id} man={man} /></span>)}</div>
      </div>
      <p className={css.lead}>
        Οι Helpers κατεβαίνουν σε απεργία για να πάνε στο περίφημο Ηλύσιο του Κίωνα Φραγκαή. Η Αθήνα χιονίζει και δεν έχει
        μείνει κανείς να το μαζέψει. Θεοί, βρικόλακες, Καλικάντζαροι κι ο Άγιος Βασίλης ψάχνουν δουλειά: πάρ’ τους στο Haven σου
        να φτυαρίσουν το χιόνι της πόλης. Ό,τι μαζεύεις πάει στο χιόνι σου και στον πίνακα.
      </p>
      <ul className={css.how}>
        <li><Icon name="door_open" />Ξεκινάς μικρά: ένας κοιτώνας και η Καταπακτή, όπου πέφτει το χιόνι του δρόμου. Βάλε εκεί τον πρώτο σου ένοικο και βγάζεις χιόνι από το πρώτο λεπτό.</li>
        <li><Icon name="add_home" />Μετά χτίζεις: ΕΥΔΑΠ για νερό, Ταβέρνα για φαγητό, ΔΕΗ για ρεύμα, και αργότερα τη Χιονομηχανή που βγάζει πολύ περισσότερο.</li>
        <li><Icon name="bedtime" />Το σπίτι δουλεύει κι όταν λείπεις: τα δωμάτια χιονιού κρατάνε ως οκτώ ώρες. Μπες το πρωί και μάζεψέ τα.</li>
        <li><Icon name="trending_up" />Όσο μεγαλώνει το Haven (•• και •••), όλα βγάζουν περισσότερο χιόνι και κοστίζουν περισσότερο.</li>
        <li><Icon name="celebration" />Στην απεργία όλοι γλεντάνε: δουλεύουν λιγότερο και γίνονται περισσότερα περιστατικά.</li>
      </ul>
      <button type="button" className={css.go} disabled={busy} onClick={onFound}>
        <Icon name="key" /> Άνοιξε τις πόρτες
      </button>
      <p className={css.small}>Κεφάλαιο {fmtSnow(S)} χιόνι: όλες οι τιμές και τα κέρδη μετριούνται σε κομμάτια του. Δεν σου κοστίζει τίποτα.</p>
    </section>
  );
}

// ---- hire: the whole cast as a tier list ----
function Hire({ cat, man, house, balance, busy, onAdmit }) {
  const [rank, setRank] = useState('all');
  const [kind, setKind] = useState('all');
  const [q, setQ] = useState('');
  const inside = Object.keys(house.who).map((id) => cat.byId[id]);
  const order = Object.fromEntries(cat.ranks.map((r, i) => [r, i]));
  const list = cat.creatures
    .filter((c) => (rank === 'all' || c.rank === rank) && (kind === 'all' || c.kind === kind) && (!q || c.name.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => (house.fees[a.id] ?? 0) - (house.fees[b.id] ?? 0) || order[b.rank] - order[a.rank] || a.name.localeCompare(b.name, 'el'));
  return (
    <>
      <h2 className={css.sheetTitle}>Ένοικοι</h2>
      <p className={css.small}>Κρεβάτια: {house.pop}/{house.beds}. Από τους φθηνότερους (Tier D) ως τους ακριβότερους (Tier S).{cat.union ? ` Μέλος του σωματείου: ${Math.round(cat.rules.union * 100)}% φθηνότερα.` : ''}</p>
      <div className={css.kinds} role="radiogroup" aria-label="Tier">
        {['all', ...[...cat.ranks].reverse()].map((r) => (
          <button key={r} type="button" role="radio" aria-checked={rank === r} className={rank === r ? css.chipOn : css.chip} onClick={() => setRank(r)}>
            {r === 'all' ? 'Όλα τα Tier' : <>Tier {r} <small>{fmtSnow(Math.ceil((house.S * cat.rank_fee[r]) / 1000))}</small></>}
          </button>
        ))}
      </div>
      <div className={css.kinds} role="radiogroup" aria-label="Είδος">
        {KINDS.map((k) => <button key={k.id} type="button" role="radio" aria-checked={kind === k.id} className={kind === k.id ? css.chipOn : css.chip} onClick={() => setKind(k.id)}>{k.name}</button>)}
      </div>
      <input className={css.search} type="search" placeholder="Αναζήτηση" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Αναζήτηση ονόματος" />
      <ul className={css.roster}>
        {list.map((c) => {
          const here = !!house.who[c.id];
          const blocker = here ? null : inside.find((o) => ruleOf(cat.hard, c, o));
          const fee = house.fees[c.id];
          const why = here ? 'Μένει ήδη εδώ.'
            : blocker ? `${blocker.name} μένει ήδη εδώ. ${ruleOf(cat.hard, c, blocker).why}`
              : house.pop + (c.beds || 1) > house.beds ? (c.beds > 1 ? `Θέλει ${c.beds} κρεβάτια: χτίσε κοιτώνα.` : 'Δεν έχει κρεβάτι: χτίσε κοιτώνα.')
                : fee > balance ? 'Δεν φτάνει το χιόνι.' : '';
          return (
            <li key={c.id} className={why ? css.no : ''}>
              <span className={css.thumb}><Thumb id={c.id} man={man} /></span>
              <div className={css.who}>
                <b>{c.name} <Rank r={c.rank} /></b>
                <DotLine dots={c.dots} stats={cat.stats} />
                <span className={css.small}>{c.say.filter((x) => x.icon !== 'home').map((x) => x.text).join(' ')}</span>
                {c.only && <span className={css.small}>Δουλεύει μόνο σε {c.rooms.length} είδη δωματίων.</span>}
                {c.likes && <span className={css.likes}>Αγαπά: {cat.types[c.likes]?.name}</span>}
                <Families cat={cat} house={house} id={c.id} />
                {why && <span className={css.whyNot}>{why}</span>}
              </div>
              <button type="button" className={css.admit} disabled={!!why || busy} onClick={() => onAdmit(c.id)}>
                <span>Μέσα</span><b>{fee != null ? fmtSnow(fee) : ''}</b>
              </button>
            </li>
          );
        })}
        {list.length === 0 && <li className={css.small}>Κανείς εδώ.</li>}
      </ul>
    </>
  );
}

// ---- build: unlock types (population AND snow), then build them ----
function Build({ cat, house, balance, busy, slot, onUnlock, onBuild }) {
  const types = Object.entries(cat.types);
  const card = ([t, T]) => {
    const open = house.unlocked.includes(t);
    const p = house.prices[t];
    const built = house.rooms.some((r) => r.type === t);
    const needPop = house.pop < T.pop;
    const needHaven = (T.need || 1) > house.haven.lvl;
    return (
      <li key={t} className={!open && (needPop || needHaven) ? css.no : ''}>
        <span className={`${css.typeIcon} ${css[`t_${t}`] || ''}`}><Icon name={ICON[t]} /></span>
        <div className={css.who}>
          <b>{T.name} {T.merit && <small className={css.meritTag}>Merit {'•'.repeat(T.min || 1)}{T.max > (T.min || 1) ? `–${'•'.repeat(T.max)}` : ''}</small>}</b>
          <span className={css.small}>{T.desc}</span>
          {!open && (needPop || needHaven) && (
            <span className={css.whyNot}>{needPop ? `Θέλει ${T.pop} ένοικους (έχεις ${house.pop}).` : ''} {needHaven ? `Θέλει Haven ${'•'.repeat(T.need)}.` : ''}</span>
          )}
        </div>
        {open
          ? <button type="button" className={css.admit} disabled={busy || p.build > balance || (T.once && built) || needHaven} onClick={() => onBuild(t)}>
              <span>{T.once && built ? 'Το έχεις' : 'Χτίσε'}</span><b>{fmtSnow(p.build)}</b>
            </button>
          : <button type="button" className={css.unlock} disabled={busy || needPop || needHaven || p.unlock > balance} onClick={() => onUnlock(t)}>
              <span><Icon name="lock_open" />Ξεκλείδωσε</span><b>{fmtSnow(p.unlock)}</b>
            </button>}
      </li>
    );
  };
  return (
    <>
      <h2 className={css.sheetTitle}>{slot ? `Χτίσε στον όροφο ${slot[0] + 1}` : 'Χτίσε'}</h2>
      <p className={css.small}>Κάθε είδος ανοίγει με αρκετούς ένοικους και χιόνι. Μετά κάθε δωμάτιο θέλει το δικό του χιόνι.{slot ? '' : ' Διάλεξε, και μετά πάτα μια άδεια θέση στο σπίτι.'}</p>
      <h3 className={css.label}>Δωμάτια</h3>
      <ul className={css.roster}>{types.filter(([, T]) => !T.merit).map(card)}</ul>
      <h3 className={css.label}>Haven Merits</h3>
      <ul className={css.roster}>{types.filter(([, T]) => T.merit).map(card)}</ul>
    </>
  );
}

// ---- the Haven rating, its flaws, and what the merits add up to ----
function HavenSheet({ cat, house, balance, busy, onRaise, onFlaw }) {
  const h = house.haven;
  return (
    <>
      <h2 className={css.sheetTitle}>Haven <Dots n={h.lvl} max={3} /></h2>
      <p className={css.small}>Το Haven {'•'.repeat(h.lvl)} έχει ως {h.floors} ορόφους. Με •• ανοίγουν Cell, Laboratory και Business Establishment, με ••• το Furcus.</p>
      {h.next
        ? <button type="button" className={css.go} disabled={busy || house.pop < h.next.pop || h.next.cost > balance} onClick={onRaise}>
            Haven {'•'.repeat(h.lvl + 1)}: {fmtSnow(h.next.cost)} {house.pop < h.next.pop ? `(θέλει ${h.next.pop} ένοικους)` : ''}
          </button>
        : null}
      {h.next
        ? <p className={css.small}><Icon name="trending_up" /> Το Haven {'•'.repeat(h.lvl + 1)} μεγαλώνει όλο το σπίτι ×{h.next.scale}: κάθε δωμάτιο βγάζει ×{h.next.scale} χιόνι, και κάθε τιμή ανεβαίνει το ίδιο. Το χιόνι που περιμένει στα δωμάτια κρατά την αξία του.</p>
        : <p className={css.small}>Το Haven σου είναι •••.</p>}
      {Object.keys(house.fx).length > 0 && (
        <>
          <h3 className={css.label}>Τι κάνουν τα merits σου</h3>
          <ul className={css.fxList}>{Object.entries(house.fx).map(([k, v]) => <li key={k}>{FX_TEXT[k]?.(v) || k}</li>)}</ul>
        </>
      )}
      <h3 className={css.label}>Haven Flaws</h3>
      <p className={css.small}>Πάρε ένα flaw και κέρδισε χιόνι τώρα, με κόστος για όσο το κρατάς. Το ξεπληρώνεις με {cat.buyoff}× την τιμή του.</p>
      <ul className={css.roster}>
        {Object.entries(cat.flaws).map(([k, F]) => {
          const f = house.flaws[k];
          return (
            <li key={k}>
              <span className={css.typeIcon}><Icon name={FLAW_ICON[k]} /></span>
              <div className={css.who}>
                <b>{F.name} <Dots n={f.n} max={F.max} /></b>
                <span className={css.small}>{F.desc}</span>
              </div>
              <div className={css.gateBtns}>
                <button type="button" className={css.admit} disabled={busy || f.n >= F.max} onClick={() => onFlaw(k, true)}><span>Πάρε</span><b>+{fmtSnow(f.pay)}</b></button>
                {f.n > 0 && <button type="button" className={css.chip} disabled={busy || f.buyoff > balance} onClick={() => onFlaw(k, false)}>Ξεπλήρωσε {fmtSnow(f.buyoff)}</button>}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

// ---- everything counted: the house, each room, each resident ----
const ST_ROWS = [
  ['snow', 'ac_unit', 'Χιόνι που μάζεψες', 'snow'], ['collects', 'back_hand', 'Μαζέματα'], ['goals', 'redeem', 'Στόχοι'], ['goalSnow', 'redeem', 'Χιόνι από στόχους', 'snow'],
  ['hired', 'person_add', 'Προσλήψεις'], ['fees', 'payments', 'Πλήρωσες για ένοικους', 'snow'], ['peak', 'groups', 'Μέγιστος πληθυσμός'], ['left', 'logout', 'Έφυγαν από πείνα'], ['evicted', 'door_open', 'Έδιωξες'],
  ['moves', 'swap_horiz', 'Μετακινήσεις'], ['trained', 'school', 'Τελείες από εκπαίδευση'],
  ['built', 'add_home', 'Δωμάτια'], ['upgrades', 'upgrade', 'Αναβαθμίσεις'], ['merges', 'join', 'Ενώσεις'], ['unlocks', 'lock_open', 'Ξεκλειδώματα'], ['demolished', 'delete', 'Γκρεμίσματα'], ['haven', 'castle', 'Haven τελείες'],
  ['inc', 'local_fire_department', 'Περιστατικά'], ['out', 'check_circle', 'Τα έσβησες'], ['taps', 'touch_app', 'Πατήματα'], ['rush', 'speed', 'Rush'], ['rushFail', 'whatshot', 'Rush που πήραν φωτιά'], ['glenti', 'celebration', 'Γλέντια'], ['holy', 'church', 'Holy Ground'], ['raids', 'report', 'Έφοδοι'],
  ['flaws', 'skull', 'Flaws'], ['flawSnow', 'skull', 'Χιόνι από flaws', 'snow'], ['buyoffs', 'payments', 'Ξεπληρώματα'],
  ['got_power', 'bolt', 'Ρεύμα'], ['got_water', 'water_drop', 'Νερό'], ['got_food', 'restaurant', 'Φαγητό'], ['got_fuel', 'oil_barrel', 'Καύσιμο'], ['got_blood', 'bloodtype', 'Αίμα'],
];
function Stats({ cat, man, house }) {
  const [tab, setTab] = useState('house');
  const st = house.st || {};
  const ids = Object.keys(house.who).sort((a, b) => (house.who[b].made?.snow || 0) - (house.who[a].made?.snow || 0) || (house.who[b].h || 0) - (house.who[a].h || 0));
  const made = (m) => Object.entries(m).filter(([, v]) => v > 0).map(([k, v]) => <span key={k}><Icon name={RES_ICON[k]} />{amount(k, v)}</span>);
  return (
    <>
      <h2 className={css.sheetTitle}>Stats</h2>
      <div className={css.kinds} role="tablist">
        {[['house', 'Σπίτι'], ['who', 'Ένοικοι'], ['rooms', 'Δωμάτια'], ['codex', 'Συλλογή']].map(([k, n]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? css.chipOn : css.chip} onClick={() => setTab(k)}>{n}</button>
        ))}
      </div>
      {tab === 'house' && (
        <div className={css.statGrid}>
          <div><Icon name="trending_up" /><b>{fmtSnow(Math.floor(house.earned - house.spent))}</b><small>Καθαρό</small></div>
          <div><Icon name="payments" /><b>{fmtSnow(Math.floor(house.spent))}</b><small>Ξόδεψες</small></div>
          {ST_ROWS.map(([k, icon, label, unit]) => (
            <div key={k}><Icon name={icon} /><b>{unit === 'snow' ? fmtSnow(Math.floor(st[k] || 0)) : Math.floor(st[k] || 0).toLocaleString('el-GR')}</b><small>{label}</small></div>
          ))}
        </div>
      )}
      {tab === 'who' && (
        <ul className={css.statList}>
          {ids.map((id) => {
            const w = house.who[id];
            return (
              <li key={id}>
                <span className={css.mini}><Thumb id={id} man={man} k={1.6} face /></span>
                <div className={css.who}>
                  <b>{cat.byId[id].name} <Rank r={cat.byId[id].rank} /></b>
                  <span className={css.statLine}>
                    <span><Icon name="schedule" />{(w.h || 0).toFixed(1)} ώ</span>
                    <span><Icon name="local_fire_department" />{w.fought || 0}</span>
                    <span><Icon name="mood" />{w.happy}%</span>
                    {made(w.made || {})}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {tab === 'codex' && <Codex cat={cat} man={man} house={house} />}
      {tab === 'rooms' && (
        <ul className={css.statList}>
          {house.rooms.slice().sort((a, b) => a.f - b.f || a.x - b.x).map((r) => (
            <li key={r.id}>
              <span className={`${css.typeIcon} ${css[`t_${r.type}`] || ''}`}><Icon name={ICON[r.type]} /></span>
              <div className={css.who}>
                <b>{cat.types[r.type].name} <Dots n={r.lvl} max={r.max} /></b>
                <span className={css.statLine}>
                  {r.makes && <span><Icon name={RES_ICON[r.makes]} />{amount(r.makes, r.made || 0)} συνολικά</span>}
                  {r.makes && <span><Icon name="speed" />{amount(r.makes, r.rate)}/ώ</span>}
                  <span><Icon name="local_fire_department" />{r.incs || 0}</span>
                  {r.seats > 0 && <span><Icon name="group" />{r.ids.length}/{r.seats}</span>}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// ---- families: the ones a resident belongs to, with how many of each live here now ----
function Families({ cat, house, id }) {
  const fams = (cat.sets || []).filter((x) => x.of.includes(id));
  if (!fams.length) return null;
  return (
    <span className={css.fams}>
      {fams.map((x) => {
        const have = house.sets?.find((o) => o.id === x.id)?.have.length ?? 0;
        return (
          <span key={x.id} className={have >= x.need ? css.famOn : css.fam} title={fxText(x.fx)}>
            <Icon name="diversity_3" />{x.name} {have}/{x.need}
          </span>
        );
      })}
    </span>
  );
}

// ---- the codex: the families and everyone ever let in ----
function Codex({ cat, man, house }) {
  const met = new Set(house.met || Object.keys(house.who));
  const order = Object.fromEntries(cat.ranks.map((r, i) => [r, i]));
  const all = [...cat.creatures].sort((a, b) => order[b.rank] - order[a.rank] || a.name.localeCompare(b.name, 'el'));
  return (
    <>
      <p className={css.small}>Όταν αρκετοί από μια οικογένεια μένουν μαζί στο Haven (σε δουλειά ή σε ξεκούραση), όλο το Haven παίρνει το μπόνους τους.</p>
      <ul className={css.statList}>
        {(cat.sets || []).map((x) => {
          const have = house.sets?.find((o) => o.id === x.id)?.have || [];
          const on = have.length >= x.need;
          return (
            <li key={x.id} className={on ? css.famRowOn : ''}>
              <span className={css.famCount}>{have.length}/{x.need}</span>
              <div className={css.who}>
                <b>{x.name}{on && <small className={css.famLive}> ενεργό</small>}</b>
                <span className={css.small}>{fxText(x.fx)}</span>
                <span className={css.famMembers}>{x.of.map((id) => <span key={id} className={have.includes(id) ? css.famIn : ''}>{cat.byId[id]?.name}</span>)}</span>
              </div>
            </li>
          );
        })}
      </ul>
      <h3 className={css.label}>Συλλογή · {met.size}/{all.length}</h3>
      <ul className={css.codex}>
        {all.map((c) => (
          <li key={c.id} className={met.has(c.id) ? '' : css.unmet}>
            <span className={css.thumb}><Thumb id={c.id} man={man} /></span>
            <small>{c.name}</small>
          </li>
        ))}
      </ul>
    </>
  );
}

// ---- one room ----
function RoomSheet({ cat, man, house, room, balance, busy, open, onCollect, onRes, onDo, onPut }) {
  const [picking, setPicking] = useState(false);
  if (!room) return null;
  const T = cat.types[room.type];
  const ids = room.type === 'dorm' ? [] : room.ids;
  const free = Math.max(0, room.seats - room.ids.length);
  // who could take a free seat: allowed here, not already here, best at this room's attribute first
  const pool = !free ? [] : Object.keys(house.who)
    .filter((id) => house.who[id].r !== room.id && canWork(cat.byId[id], room))
    .sort((a, b) => (T.stat ? house.who[b].dots[T.stat] - house.who[a].dots[T.stat] : 0) || (house.who[a].r ? 1 : 0) - (house.who[b].r ? 1 : 0));
  const where = (id) => cat.types[house.rooms.find((r) => r.id === house.who[id].r)?.type]?.name || 'Ξεκουράζεται';
  return (
    <>
      <header className={`${css.roomBand} ${css[`t_${room.type}`] || ''}`}>
        <Icon name={ICON[room.type]} />
        <div>
          <h2>{T.name}{room.w > 1 && <small> ×{room.w}</small>}</h2>
          <span><Dots n={room.lvl} max={room.max} />{T.stat && <> · Θέλει <Icon name={STAT_ICON[T.stat]} /> {STAT_SHORT[T.stat]}</>}</span>
        </div>
      </header>
      <p className={css.small}>{T.desc}</p>

      <div className={css.keyNums}>
        {room.makes && <div><small>Την ώρα</small><b>{amount(room.makes, room.rate)}</b><small>{cat.res[room.makes]}</small></div>}
        {room.makes && (
          <div><small>Αποθήκη</small><b>{amount(room.makes, room.live)}</b><small>από {amount(room.makes, room.cap)}{fillIn(room) && ` · ${fillIn(room)}`}</small>
            <i className={css.keyBar}><i style={{ width: `${Math.min(100, (room.live / Math.max(room.cap, 1e-9)) * 100)}%` }} /></i>
          </div>
        )}
        {room.type === 'dorm' && <div><small>Κρεβάτια</small><b>{room.beds}</b></div>}
        {room.seats > 0 && <div><small>Θέσεις</small><b>{room.ids.length}/{room.seats}</b></div>}
        {room.type !== 'dorm' && room.ids.length > 0 && (() => {
          const m = avgMood(house, room.ids);
          return <div><small>Κέφι</small><b className={moodCls(m)}><Icon name={moodOf(m)} /> {m}%</b><small>{room.glenti ? `γλέντι ως ${hhmm(room.glenti)}` : 'πιο πολύ κέφι, πιο πολλή δουλειά'}</small></div>;
        })()}
        {room.seats > 0 && room.makes && <div><small>Ρίσκο</small><b>{Math.round(room.risk * 100)}%</b><small>περιστατικό την ώρα</small></div>}
      </div>

      {open && room.makes && !room.stuck && room.live > 0.01 && !room.inc && (
        <button type="button" className={css.go} onClick={() => onCollect(room)}><Icon name="back_hand" /> Μάζεψε {amount(room.makes, room.live)}</button>
      )}

      {(ids.length > 0 || free > 0) && <h3 className={css.label}>Δουλεύουν εδώ</h3>}
      {(ids.length > 0 || free > 0) && (
        <ul className={css.crewList}>
          {ids.map((id) => {
            const c = cat.byId[id];
            return (
              <li key={id}>
                <button type="button" onClick={() => onRes(id)}>
                  <span className={css.mini}><Thumb id={id} man={man} k={1.6} face /></span>
                  <span className={css.crewName}>{c.name} <Rank r={c.rank} /></span>
                  {T.stat && <Dots n={house.who[id].dots[T.stat]} />}
                  {room.work[id] != null && T.stat && <small>×{room.work[id]}</small>}
                </button>
              </li>
            );
          })}
          {open && free > 0 && (
            <li>
              <button type="button" className={css.seatBtn} onClick={() => setPicking((v) => !v)} aria-expanded={picking}>
                <span className={css.mini}><Icon name="add" /></span>
                <span className={css.crewName}>{free === 1 ? 'Μία άδεια θέση' : `${free} άδειες θέσεις`}</span>
                <small>{picking ? 'Κλείσε' : 'Βάλε κάποιον'}</small>
              </button>
            </li>
          )}
        </ul>
      )}
      {picking && free > 0 && (
        <ul className={css.crewList}>
          {pool.length === 0 && <li className={css.small}>Κανείς από τους ένοικους δεν δουλεύει εδώ. Πάρε κάποιον από τους Ένοικους.</li>}
          {pool.map((id) => (
            <li key={id}>
              <button type="button" disabled={busy} onClick={() => { onPut(id); setPicking(false); }}>
                <span className={css.mini}><Thumb id={id} man={man} k={1.6} face /></span>
                <span className={css.crewName}>{cat.byId[id].name}</span>
                {T.stat && <Dots n={house.who[id].dots[T.stat]} />}
                <small>{where(id)}</small>
              </button>
            </li>
          ))}
        </ul>
      )}

      {(room.still.length > 0 || room.beefs.length > 0 || room.friends.length > 0) && (
        <ul className={css.relations}>
          {room.still.map((x) => <li key={`s${x.id}`} className={css.stoneTxt}><Icon name="block" />{x.text}</li>)}
          {room.beefs.map((x) => <li key={`b${x.a}${x.b}`} className={css.beefTxt}><Icon name="sports_mma" />{x.why}</li>)}
          {room.friends.map((x) => <li key={`f${x.a}${x.b}`} className={css.friendTxt}><Icon name="favorite" />{x.why}</li>)}
        </ul>
      )}

      {open && (
        <div className={css.roomBtns}>
          {room.upgrade != null && <button type="button" className={css.admit} disabled={busy || room.upgrade > balance} onClick={() => onDo('upgrade')}><span><Icon name="upgrade" />{T.merit ? 'Τελεία' : `Επίπεδο ${room.lvl + 1}`}</span><b>{fmtSnow(room.upgrade)}</b></button>}
          {room.makes && !room.inc && room.ids.length > 0 && <button type="button" className={css.chip} disabled={busy} onClick={() => onDo('rush')}><Icon name="speed" />Rush · {Math.round(room.rush * 100)}% ρίσκο</button>}
          {room.seats > 0 && room.ids.length > 0 && !room.inc && room.glenti_cost != null && !room.glenti && (
            <button type="button" className={css.chip} disabled={busy || room.glenti_cost > balance} onClick={() => onDo('glenti')}>
              <Icon name="celebration" />Γλέντι {cat.rules.glenti_h} ώρες (+{cat.rules.glenti_happy} κέφι) · {fmtSnow(room.glenti_cost)}
            </button>
          )}
          {room.merge && <button type="button" className={css.chip} disabled={busy} onClick={() => onDo('merge')}><Icon name="join" />Ένωσε με το διπλανό</button>}
        </div>
      )}

      <details className={css.rel}>
        <summary>Στατιστικά δωματίου</summary>
        <dl className={css.facts}>
          <dt>Ρεύμα</dt><dd>{room.draw.toFixed(1)}/ώρα</dd>
          {room.makes && <><dt>Συνολικά</dt><dd>{amount(room.makes, room.made || 0)} {cat.res[room.makes]}</dd></>}
          <dt>Περιστατικά</dt><dd>{room.incs || 0} ως τώρα</dd>
        </dl>
      </details>
      {open && <button type="button" className={css.demolish} disabled={busy} onClick={() => onDo('demolish')}><Icon name="delete" />Γκρέμισε το δωμάτιο</button>}
    </>
  );
}

// ---- one resident ----
function Resident({ cat, man, house, id, busy, open, onMove, onEvict }) {
  const c = cat.byId[id];
  const w = house.who[id];
  const here = house.rooms.find((r) => r.id === w.r);
  const hates = partners(cat, cat.hard, c);
  const feuds = partners(cat, cat.soft, c);
  const pals = partners(cat, cat.friend, c);
  const targets = house.rooms.filter((r) => r.id !== w.r && (r.type === 'dorm' ? !!w.r : canWork(c, r) && freeSeat(r)));
  return (
    <>
      <div className={css.portrait}><Turn id={id} man={man} k={3} /></div>
      <h2 className={css.sheetTitle}>{c.name} <Rank r={c.rank} /></h2>
      {here?.still?.filter((x) => x.id === id).map((x) => <p key="still" className={css.stoneTxt}><Icon name="block" />{x.text}</p>)}
      <table className={css.sheetDots}>
        <tbody>{Object.keys(STAT_SHORT).map((k) => <tr key={k}><th>{STAT_SHORT[k]}</th><td><Dots n={w.dots[k]} /></td></tr>)}</tbody>
      </table>
      {c.say.map((x) => <p key={x.text} className={css.bound}><Icon name={x.icon} />{x.text}</p>)}
      {bestRooms(cat, c, w.dots).length > 0 && (
        <p className={css.fits}>
          <b>Ταιριάζει σε</b>
          {bestRooms(cat, c, w.dots).map((b) => (
            <span key={b.t}><Icon name={ICON[b.t]} />{b.name} <Dots n={b.n} />{b.loves && <Icon name="favorite" />}</span>
          ))}
        </p>
      )}
      <p className={css.lore}>{c.lore}</p>
      <dl className={css.facts}>
        <dt>Τώρα</dt><dd>{here && here.type !== 'dorm' ? cat.types[here.type].name : 'Ξεκουράζεται στους κοιτώνες'}</dd>
        <dt>Κέφι</dt><dd>{w.happy}%</dd>
        <dt>Δούλεψε</dt><dd>{(w.h || 0).toFixed(1)} ώρες · {w.fought || 0} περιστατικά</dd>
        {Object.keys(w.made || {}).length > 0 && <><dt>Έβγαλε</dt><dd className={css.statLine}>{Object.entries(w.made).map(([k, v]) => <span key={k}><Icon name={RES_ICON[k]} />{amount(k, v)}</span>)}</dd></>}
        {c.likes && <><dt>Αγαπά</dt><dd>{cat.types[c.likes]?.name}</dd></>}
        {c.vamp && <><dt>Πίνει</dt><dd>Αίμα (χωρίς αυτό, διπλό φαγητό)</dd></>}
      </dl>
      {hates.length > 0 && <Rel icon="block" cls={css.hardTxt} title="Ποτέ στο ίδιο σπίτι με" list={hates} />}
      {feuds.length > 0 && <Rel icon="bolt" cls={css.beefTxt} title="Μαλώνει με" list={feuds} />}
      {pals.length > 0 && <Rel icon="favorite" cls={css.friendTxt} title="Δουλεύει καλά με" list={pals} />}
      {open && (
        <>
          <h3 className={css.label}>Βάλε σε δωμάτιο</h3>
          <div className={css.moves}>
            {targets.length === 0 && <span className={css.small}>Δεν υπάρχει ελεύθερη θέση που να του ταιριάζει.</span>}
            {targets.filter((r, i, all) => r.type !== 'dorm' || all.findIndex((o) => o.type === 'dorm') === i).map((r) => {
              const T = cat.types[r.type];
              return (
                <button key={r.id} type="button" className={css.chip} disabled={busy} onClick={() => onMove(r)}>
                  <Icon name={ICON[r.type]} />{r.type === 'dorm' ? 'Ξεκούραση' : T.name}{T.stat ? <> <Dots n={w.dots[T.stat]} /></> : null}
                </button>
              );
            })}
          </div>
          {!c.bound && (
            <button type="button" className={css.evict} disabled={busy} onClick={onEvict}>
              <Icon name="door_open" /> Στον δρόμο (η είσοδος δεν επιστρέφεται)
            </button>
          )}
        </>
      )}
    </>
  );
}

function Rel({ icon, cls, title, list }) {
  return (
    <details className={css.rel}>
      <summary className={cls}><Icon name={icon} />{title}: {[...new Set(list.map((x) => x.name))].join(', ')}</summary>
      <ul>{list.map((x, i) => <li key={i}><b>{x.name}:</b> {x.why}</li>)}</ul>
    </details>
  );
}

function Rules({ cat }) {
  return (
    <details className={css.rules}>
      <summary>Ποιος δεν χωνεύει ποιον</summary>
      <h3><Icon name="block" /> Ποτέ στο ίδιο σπίτι</h3>
      <ul>{cat.hard.map((r, i) => <li key={i}>{r.why}</li>)}</ul>
      <h3><Icon name="sports_mma" /> Καβγάδες στο ίδιο δωμάτιο</h3>
      <ul>{cat.soft.map((r, i) => <li key={i}>{r.why}</li>)}</ul>
      <h3><Icon name="favorite" /> Φιλίες</h3>
      <ul>{cat.friend.map((r, i) => <li key={i}>{r.why}</li>)}</ul>
    </details>
  );
}
