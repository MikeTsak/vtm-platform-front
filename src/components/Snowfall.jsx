// src/components/Snowfall.jsx
//
// Site-wide falling snow, and the door to the Christmas snow game. Admin
// switches snow on (Master tab -> app_settings snow_enabled, delivered by
// GlobalBanner); each player can switch it off for themselves from their
// homepage (kept per device in localStorage). Skipped under reduced motion.
//
// One canvas (pointer-events: none, it never blocks the page): flakes drift
// down in two depth layers and settle into a decorative pile along the bottom
// edge (a height map, capped so it never covers real UI); the cursor's wind
// pushes nearby flakes around.
//
// The game (SnowGame.jsx, lazy): a small golden snowflake falls now and then.
// The first catch unlocks the game and opens it; after that a corner chip opens
// it, and golden flakes (every 1-3 min) roll a buff: Δώρο, Frenzy, Blood Rush.
// Once the player owns helpers, the Δημοτική Υπηρεσία Καθαριότητας (switchable per device) shows
// their tool sweeping the pile clear on its own. Scoring is all server-side.
//
// 25 December (snow_grass in the banner payload): the game is closed and grass falls instead of
// snow; the chip opens SnowGrass.jsx, where the player touches grass.
import React, { lazy, Suspense, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import api from '../core/api';
import { AuthCtx } from '../core/AuthContext';
import { roleFlags } from '../core/useRole';
import { GoldenFlakeSvg, GrassIcon, SantaMower, ToolIcon, VampirePlow, fmtSnow, giftLine, loadFont } from './snowArt';
import { sfx } from './snowSynth';
import css from '../styles/Snow.module.css';

const SnowGame = lazy(() => import('./SnowGame'));
const SnowGrass = lazy(() => import('./SnowGrass'));
const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const AUTO_KEY = 'att_snow_auto_off'; // auto-clean (Δημοτική Υπηρεσία Καθαριότητας) off on this device
const MUTE_KEY = 'att_snow_mute';
const readFlag = (k) => { try { return localStorage.getItem(k) === '1'; } catch { return false; } };
const writeFlag = (k, on) => { try { localStorage.setItem(k, on ? '1' : '0'); } catch { /* private mode */ } };

const KEY = 'att_snow_off';
const subs = new Set();
let serverOn = false;

const userOff = () => readFlag(KEY);
const emit = () => subs.forEach((fn) => fn());
const snapshot = () => (serverOn ? 1 : 0) | (userOff() ? 2 : 0); // primitive, so useSyncExternalStore stays stable
const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };

export function setServerSnow(on) {
  on = !!on;
  if (on === serverOn) return;
  serverOn = on;
  emit();
}

// The live event from Admin > Snow, pushed with the banner (GlobalBanner):
// { v: { id, kind, name, until_ms } | null, at } (at = when it arrived), so the
// newer of this push and the last game reply wins (a Stop pushes null).
let serverLive = { v: null, at: 0 };
export function setSnowLive(x) {
  serverLive = { v: x?.id ? x : null, at: Date.now() };
  emit();
}
const liveSnap = () => serverLive;

let serverGrass = false; // the grass day (GlobalBanner)
export function setSnowGrass(on) {
  serverGrass = !!on;
  emit();
}
const grassSnap = () => serverGrass;

export function toggleSnow() {
  writeFlag(KEY, !userOff());
  emit();
}

// { available: admin has snow on, enabled: it is actually falling for this user }
export function useSnow() {
  const s = useSyncExternalStore(subscribe, snapshot);
  return { available: !!(s & 1), enabled: s === 1 };
}

const COL = 4;           // px per pile column
const WIND_RADIUS = 90;
const MAX_PUFFS = 90;
const FLEET = 'fleet';   // owning the Prince's Plow Fleet brings out the plow
const AUTO_START = 0.3;  // the sweeper waits until the pile is this full (0..1)
const AUTO_REST_SECS = 3;
const LAWN_REGROW_SECS = 25;  // the grass day: mown grass is tall again after this
const LAWN_REST_SECS = 4;     // and he comes back this soon
const SWEEP_RADIUS = 22;
// Pacing: an empty pile reaches ~half full in about this many seconds on any
// screen; it slows near the top (soft cap) so it settles into drifts.
const FILL_SECS = 120;
const AVG_FLAKE_R = 2.1;   // mean of spawn()'s r
const AVG_FLAKE_VY = 1.0;  // mean of spawn()'s vy, px per 60fps frame
// Golden flake cadence (seconds): often until the game is found, then a treat.
const GOLD_LOCKED = [20, 60];     // common: the flake that lets a player into the game
const GOLD_UNLOCKED = [300, 900]; // rare once in (5-15 min, Cookie Clicker pace)
const RED_CHANCE = 0.2;
const GOLD_RAIN = [5, 12];        // Χρυσή Βροχή: a golden flake every few seconds (server cooldown 6 s)
const GOBLIN_EVERY = [6, 16];     // Κυνήγι Καλικαντζάρων: seconds between goblins
const LIVE_TOAST = {
  storm: 'Χιονοθύελλα! Every helper works double.',
  golden_rain: 'Χρυσή Βροχή! Golden snowflakes everywhere.',
  goblins: 'Κυνήγι Καλικαντζάρων! Catch the goblins running across the site.',
};
const GoblinSvg = () => (
  <svg viewBox="0 0 48 48" aria-hidden="true">
    <path d="M14 14 L4 6 L16 10 M34 14 L44 6 L32 10" fill="#6b8e23" stroke="#1b1b1b" strokeWidth="2" strokeLinejoin="round" />
    <ellipse cx="24" cy="20" rx="12" ry="10" fill="#7cb342" stroke="#1b1b1b" strokeWidth="2" />
    <circle cx="19" cy="18" r="2.4" fill="#ffd23f" /><circle cx="29" cy="18" r="2.4" fill="#ffd23f" />
    <path d="M18 25 Q24 29 30 25" fill="none" stroke="#1b1b1b" strokeWidth="2" strokeLinecap="round" />
    <path d="M16 30 Q24 28 32 30 L34 42 L14 42 Z" fill="#8d6e63" stroke="#1b1b1b" strokeWidth="2" />
    <path d="M17 42 L14 47 M31 42 L34 47" stroke="#1b1b1b" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);   // once unlocked, this share of flakes are red (Hunter): a gamble
// the length comes from the server's buff (Blood Bond can stretch it), Frenzy x10 with its perk
const BUFF_TOAST = {
  frenzy: (gs, secs) => `Frenzy! Snow per second x${gs.perks?.some((x) => x.id === 'frenzy_10' && x.owned) ? 10 : 7} for ${secs} s`,
  rush: (gs, secs) => `Blood Rush! Clicks x50 for ${secs} s`,
};

// Κάλαντα (GET /snow/me): who sang at my door since I last looked (and how many παρέες wait for my
// answer), the treats of doors that answered my παρέες (collected by that same call), the city's tree.
// Κατάβαση στην Πάρνηθα closed with you in the first three: paid with whichever answer comes first after it
// (its badge is earned in that same answer, so one message says both)
function skiNotice(d) {
  const badge = (d.fresh_achievements || []).includes('ski_champ') && d.achievements.find((a) => a.id === 'ski_champ');
  return `Κατάβαση στην Πάρνηθα: ${d.ski_prize.place}η θέση στο σκορ! +${fmtSnow(d.ski_prize.amount)} χιόνι${badge ? `. Μυστικό επίτευγμα: ${badge.name}` : ''}`;
}
const who = (names) => `${names.slice(0, 3).join(', ')}${names.length > 3 ? ` και άλλοι ${names.length - 3}` : ''}`;
function carolNotice(d) {
  if (d.ski_prize) return skiNotice(d);
  if (d.carolers?.length) {
    return `Κάλαντα στην πόρτα σου! ${who(d.carolers)} ${d.carolers.length === 1 ? 'σου τα είπε' : 'σου τα είπαν'}.${d.carol_wait ? ' Άνοιξε τα Κάλαντα για να τα ακούσεις και να απαντήσεις.' : ''}`;
  }
  const paid = (d.carol_treats || []).filter((t) => t.amount > 0);
  if (paid.length) return `Η πόρτα άνοιξε: ${who([...new Set(paid.map((t) => t.host))])} σας κέρασε. +${fmtSnow(paid.reduce((n, t) => n + t.amount, 0))} χιόνι`;
  if (d.carol_goal) return `Το δέντρο του Συντάγματος άναψε κι άλλο! +${fmtSnow(d.carol_goal.amount)} χιόνι σε όσους τραγούδησαν απόψε`;
  if (d.carol_wait) return `${d.carol_wait === 1 ? 'Μια παρέα περιμένει' : `${d.carol_wait} παρέες περιμένουν`} στην πόρτα σου να απαντήσεις.`;
  return null;
}
// The casino and Haven announcements each show once per (Athens) day until dismissed or followed.
const CASINO_KEY = 'snow_casino_seen';
const HAVEN_KEY = 'snow_haven_seen';
const MARKET_KEY = 'snow_market_seen';
const GRASS_KEY = 'snow_grass_seen';
const SKI_KEY = 'snow_ski_seen';
const athensDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Athens' }).format(new Date());
const readSeen = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const markSeen = (key) => { try { localStorage.setItem(key, athensDay()); } catch { /* private mode */ } };

export default function Snowfall() {
  const { enabled } = useSnow();
  const { user } = useContext(AuthCtx);
  const isAdmin = roleFlags(user).isAdmin;
  const canvasRef = useRef(null);
  const workerElRef = useRef(null);
  const sweepRef = useRef(null);     // { rate } while helpers sweep the pile, else null

  const grass = useSyncExternalStore(subscribe, grassSnap);
  const [touched, setTouched] = useState(null);  // grass day: GET /snow/grass; null = can't play
  const [grassSeen, setGrassSeen] = useState(() => readSeen(GRASS_KEY));
  const [gsLast, setGs] = useState(null);        // server game state; null = can't play
  const gs = grass ? null : gsLast;              // closed on the grass day, whatever reply lands late
  const [canSee, setCanSee] = useState(false);   // golden flakes fall (players; admins too, for a look)
  const [autoOn, setAutoOn] = useState(() => !readFlag(AUTO_KEY));
  const [muted, setMuted] = useState(() => readFlag(MUTE_KEY));
  const [open, setOpen] = useState(false);
  const [startTab, setStartTab] = useState(null);
  const [casinoSeen, setCasinoSeen] = useState(() => readSeen(CASINO_KEY));
  const [havenSeen, setHavenSeen] = useState(() => readSeen(HAVEN_KEY));
  const [marketSeen, setMarketSeen] = useState(() => readSeen(MARKET_KEY));
  const [skiSeen, setSkiSeen] = useState(() => readSeen(SKI_KEY));
  const [away, setAway] = useState(null);
  const [gifts, setGifts] = useState([]);        // snow gifts received since last seen: [{ from: name | null (secret admirer), landed }]
  const [toast, setToast] = useState(null);      // { key, text }
  const [golden, setGolden] = useState(null);    // { key, left } while one is falling
  const [goldTick, setGoldTick] = useState(0);
  const [goblin, setGoblin] = useState(null);    // { key, top, flip } while one runs across
  const [, setLiveEnded] = useState(0);

  const sound = user?.ui_sounds_enabled !== false && !muted;
  const soundRef = useRef(sound);
  soundRef.current = sound;
  const pushed = useSyncExternalStore(subscribe, liveSnap);
  const gsSeen = useRef({ gs: null, at: 0 }); // when this gs arrived
  if (gsSeen.current.gs !== gs) gsSeen.current = { gs, at: Date.now() };
  const gsAt = { current: gsSeen.current.at };
  // the banner push or the last game reply, whichever is newer (the push only reaches pages on the same server process)
  const liveRaw = (pushed.at >= gsAt.current ? pushed.v : gs?.live) || null;
  const live = liveRaw && Date.now() < liveRaw.until_ms ? liveRaw : null;
  const liveKind = enabled && gs?.unlocked ? live?.kind : null;
  const ownsHelpers = !!gs?.helpers?.some((h) => h.owned > 0);
  const sweeping = !!gs?.unlocked && autoOn && ownsHelpers;
  sweepRef.current = sweeping ? { rate: gs.per_sec } : null;

  useEffect(() => {
    setOpen(false); setGs(null); setCanSee(false); setTouched(null); setGolden(null);
    if (!enabled || !user) return undefined;
    let alive = true;
    if (grass) {
      api.get('/snow/grass').then(({ data }) => { if (alive) setTouched(data); }).catch(() => { /* no character: no grass */ });
      return () => { alive = false; };
    }
    api.get('/snow/me')
      .then(({ data }) => {
        const prize = () => { if (data.ski_prize) setToast({ key: Date.now(), text: skiNotice(data) }); }; // told once, so also when this answer came too late to be used
        if (!alive) { prize(); return; }
        setGs(data); setCanSee(true);
        if (data.away) { setAway(data.away); setToast({ key: Date.now(), text: `While you were away your helpers cleared ${fmtSnow(data.away.amount)} snow` }); }
        if (data.gifts?.length) { setGifts(data.gifts); setToast({ key: Date.now(), text: giftLine(data.gifts[0]) }); }
        else if (carolNotice(data)) setToast({ key: Date.now(), text: carolNotice(data) });
        prize(); // over any other message
      })
      // No character: nobody to score. Admins still see the flake (the window explains).
      .catch(() => { if (alive) { setGs(null); setCanSee(roleFlags(user).isAdmin); } });
    return () => { alive = false; };
  }, [enabled, user, grass]);

  // a boolean, not gs.perks: gs is new on every reply and would restart the timer
  const goldenMore = !!gs?.perks?.some((x) => x.id === 'golden_more' && x.owned);
  // Golden flake: one at a time, only while the tab is being looked at.
  useEffect(() => {
    if (!enabled || !canSee || golden) return undefined;
    const rain = liveKind === 'golden_rain';
    const [lo, hi] = rain ? GOLD_RAIN : gs?.unlocked ? GOLD_UNLOCKED : GOLD_LOCKED;
    const more = goldenMore ? 1 / 1.15 : 1; // Blood Bond: 15% more often
    const secs = (lo + Math.random() * (hi - lo)) * more;
    const id = setTimeout(() => {
      if (document.visibilityState === 'visible') setGolden({ key: Date.now(), left: 6 + Math.random() * 82, red: !!gs?.unlocked && !rain && Math.random() < RED_CHANCE });
      setGoldTick((n) => n + 1);
    }, secs * 1000);
    return () => clearTimeout(id);
  }, [enabled, canSee, golden, goldTick, gs?.unlocked, goldenMore, liveKind]);

  // A live event: one toast when it starts, a re-render when it ends.
  const liveId = live?.id;
  const liveUntil = live?.until_ms;
  useEffect(() => {
    if (!liveId || !liveKind) return undefined;
    setToast({ key: Date.now(), text: LIVE_TOAST[liveKind] || live?.name });
    const id = setTimeout(() => setLiveEnded((n) => n + 1), Math.max(0, liveUntil - Date.now()) + 50);
    return () => clearTimeout(id);
  }, [liveId, liveKind, liveUntil]); // eslint-disable-line react-hooks/exhaustive-deps

  // Κυνήγι Καλικαντζάρων: a goblin runs across now and then; the server decides if a catch counts.
  useEffect(() => {
    if (liveKind !== 'goblins' || goblin) return undefined;
    const [lo, hi] = GOBLIN_EVERY;
    const id = setTimeout(() => {
      if (document.visibilityState === 'visible') setGoblin({ key: Date.now(), top: 15 + Math.random() * 65, flip: Math.random() < 0.5 });
      else setGoblin(null);
    }, (lo + Math.random() * (hi - lo)) * 1000);
    return () => clearTimeout(id);
  }, [liveKind, goblin]);
  const catchGoblin = async () => {
    setGoblin(null);
    sfx('jingle', sound);
    try {
      const { data } = await api.post('/snow/goblin');
      applyGs(data);
      const gb = data.goblin || {};
      say(gb.kind === 'caught' ? `Καλικάντζαρος! +${fmtSnow(gb.amount)} snow${gb.left ? ` (${gb.left} more to catch)` : ' (that was your last one)'}` : 'It slipped away.');
    } catch { say('It slipped away.'); }
  };

  useEffect(() => {
    if (!toast) return undefined;
    const id = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(id);
  }, [toast]);

  const say = useCallback((text) => setToast({ key: Date.now(), text }), []);

  // Every server answer goes through here: new achievements get a popup.
  const applyGs = useCallback((data) => {
    setGs(data);
    const fresh = (data?.fresh_achievements || []).map((id) => data.achievements.find((a) => a.id === id)).filter(Boolean);
    if (fresh.length) {
      // secret badges add a Diablerie level, not the +1% (server rule, snowGame.js mult)
      const open = fresh.filter((a) => !a.secret).length;
      const secret = fresh.length - open;
      const gain = [open && `+${open}% everything`, secret && `+${Math.round(secret * (data.prestige_bonus || 0) * 100)}% Diablerie bonus`].filter(Boolean).join(', ');
      setToast({ key: Date.now(), text: `${secret ? 'Μυστικό ' : ''}Επίτευγμα: ${fresh.map((a) => a.name).join(', ')} (${gain})` });
      sfx('chime', soundRef.current);
    }
    if (data?.ski_prize) { setToast({ key: Date.now(), text: skiNotice(data) }); sfx('jingle', soundRef.current); }
  }, []);

  const openGrass = () => { markSeen(GRASS_KEY); setGrassSeen(athensDay()); setOpen(true); };
  const openGame = (tab = null) => {
    setStartTab(typeof tab === 'string' ? tab : null);
    setOpen(true);
    api.get('/snow/me').then(({ data }) => { applyGs(data); if (data.away) setAway(data.away); if (data.gifts?.length) setGifts((g) => [...g, ...data.gifts]); if (!data.gifts?.length && carolNotice(data)) setToast({ key: Date.now(), text: carolNotice(data) }); }).catch(() => {});
  };
  const closeGame = useCallback(() => setOpen(false), []);
  const toggleAuto = () => setAutoOn((on) => { writeFlag(AUTO_KEY, on); return !on; });
  const toggleSound = () => setMuted((m) => { writeFlag(MUTE_KEY, !m); return !m; });

  const catchGolden = async () => {
    const red = golden?.red;
    setGolden(null);
    sfx('jingle', sound);
    if (!gs) { setOpen(true); return; }
    if (red) {
      try {
        const { data } = await api.post('/snow/hunter');
        applyGs(data);
        const h = data.hunter || {};
        if (h.kind === 'win') say(`The Hunter missed you. +${fmtSnow(h.amount)} snow`);
        else if (h.kind === 'loss') say(`Ο Σερίφης πήρε το μερίδιό του: -${fmtSnow(-h.amount)} snow`);
        else say('This one melted. The next snowflake will count.');
      } catch { say('The red snowflake melted.'); }
      return;
    }
    try {
      const { data } = await api.post('/snow/golden');
      applyGs(data);
      const g = data.golden || {};
      if (g.kind === 'gift') { setOpen(true); say(`You found the snow game! +${fmtSnow(g.amount)} snow`); }
      else if (g.kind === 'lucky') say(`Δώρο! +${fmtSnow(g.amount)} snow`);
      else if (BUFF_TOAST[g.kind]) say(BUFF_TOAST[g.kind](data, Math.round((data.buff?.left_ms || 0) / 1000)));
      else say('This one melted. The next golden snowflake will count.');
    } catch {
      say('The golden snowflake melted.');
    }
  };

  useEffect(() => {
    if (!enabled) return undefined;
    // Reduce Motion (an iPhone accessibility setting many people turn on) gets a calm snow, not none.
    const calm = reducedMotion();
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0, cols = 0, maxPile = 0, pile = new Float32Array(0), pileGrad = null, deposit = 0;
    let flakes = [], puffs = [], sparkles = [], raf = 0, t = 0, last = 0, frameN = 0;
    const mouse = { x: -1e4, y: -1e4, vx: 0 };
    const worker = { x: 0, dir: 1, active: false, wait: grass ? 30 : 120, speed: 1 }; // wait in 60fps frames

    // The grass day: the lawn is grown from the start and grows back behind the vampire who mows it.
    const lawnTop = (i) => maxPile * (0.68 + Math.sin(i * 0.05) * 0.1 + Math.sin(i * 0.017 + 2) * 0.12);
    const mow = (dt) => {
      const el = workerElRef.current;
      const short = maxPile * 0.3;
      for (let c = 0; c < cols; c++) pile[c] = Math.min(lawnTop(c), pile[c] + (maxPile * 0.5 * dt) / (LAWN_REGROW_SECS * 60));
      if (!el) return;
      const ew = el.offsetWidth;
      const place = () => { el.style.transform = `translate3d(${worker.x}px,${-short + 3}px,0) scaleX(${worker.dir})`; };
      if (calm) { worker.x = w * 0.12; place(); return; } // Reduce Motion: he stands there, admiring his work
      if (worker.wait > 0) { worker.wait -= dt; worker.x = worker.dir > 0 ? -ew - 10 : w + 10; place(); return; }
      worker.x += worker.dir * 1.7 * dt;
      const blade = worker.x + ew / 2 + worker.dir * ew * 0.33; // the machine is in front of him
      const from = Math.max(0, Math.round((worker.dir > 0 ? worker.x : blade) / COL)), to = Math.min(cols - 1, Math.round((worker.dir > 0 ? blade : worker.x + ew) / COL));
      let cut = 0;
      for (let c = from; c <= to; c++) if (pile[c] > short) { cut += pile[c] - short; pile[c] = short; }
      if (cut > 1 && Math.random() < 0.5) puff(blade, h - short - 6, 3, -worker.dir * 1.6);
      place();
      if (worker.x > w + 20 || worker.x < -ew - 20) { worker.dir = -worker.dir; worker.wait = LAWN_REST_SECS * 60; }
    };

    const spawn = (anywhere) => ({
      x: Math.random() * w,
      y: anywhere ? Math.random() * h : -10,
      r: 0.8 + Math.random() * 2.6,
      vy: (0.45 + Math.random() * 1.1) * (calm ? 0.5 : 1),
      vx: 0,
      sway: Math.random() * Math.PI * 2,
      drift: 0.3 + Math.random() * 0.7,
    });

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const widthChanged = window.innerWidth !== w;
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(w / COL) + 1;
      // Only a width change restarts the pile: mobile address bars fire height-only resizes while scrolling.
      maxPile = w < 700 ? 30 : Math.min(62, h * 0.085);
      if (widthChanged) pile = grass ? Float32Array.from({ length: cols }, (_, i) => lawnTop(i)) : new Float32Array(cols);
      pileGrad = ctx.createLinearGradient(0, h - maxPile, 0, h);
      (grass ? ['#7cc94a', '#4c9a2a', '#2f6b1a'] : ['#ffffff', '#e4eefa', '#b5cae4']).forEach((c, i) => pileGrad.addColorStop([0, 0.55, 1][i], c));
      const want = Math.round(Math.min(w < 700 ? 50 : 120, Math.round(w / 9)) * (calm ? 0.4 : 1));
      while (flakes.length < want) flakes.push(spawn(true));
      flakes.length = want;
      const landingsPerSec = (want * AVG_FLAKE_VY * (calm ? 0.5 : 1) * 60) / h;
      deposit = (0.6 * maxPile * cols) / FILL_SECS / landingsPerSec; // px of snow per average flake
    };

    const addPile = (i, v) => { if (i >= 0 && i < cols && pile[i] < maxPile) pile[i] += v; };

    const puff = (x, y, n, vx0) => {
      for (let i = 0; i < n && puffs.length < MAX_PUFFS; i++) {
        puffs.push({ x, y, vx: (Math.random() - 0.5) * 2 + vx0, vy: -(1.2 + Math.random() * 2.6), r: 1 + Math.random() * 1.6, life: 30 + Math.random() * 24 });
      }
    };

    // Auto-clean: once the pile has built up, the player's tool (or the
    // Prince's Plow) sweeps across and scrapes its path clean, faster the
    // more the helpers make and the deeper the snow. Purely for show.
    const autoClean = (dt) => {
      const el = workerElRef.current;
      const sw = sweepRef.current;
      if (!el || !sw) { worker.active = false; return; }
      if (!worker.active) {
        worker.wait -= dt;
        if (worker.wait > 0) return;
        worker.wait = 60; // look again in a second
        let sum = 0;
        for (let c = 0; c < cols; c++) sum += pile[c];
        const fullness = sum / (cols * maxPile);
        if (fullness < AUTO_START) return;
        worker.active = true;
        worker.speed = (1.2 + Math.log10(1 + sw.rate) * 0.6) * (0.6 + fullness);
        worker.x = worker.dir > 0 ? -el.offsetWidth - 10 : w + 10;
        el.style.display = 'block';
      }
      const ew = el.offsetWidth;
      worker.x += worker.dir * worker.speed * dt;
      const mc = Math.round((worker.x + ew / 2) / COL), rc = Math.round(SWEEP_RADIUS / COL);
      let cleared = 0;
      for (let c = Math.max(0, mc - rc); c <= Math.min(cols - 1, mc + rc); c++) { cleared += pile[c]; pile[c] = 0; }
      if (cleared > 4 && Math.random() < 0.3) puff(worker.x + ew / 2 + worker.dir * 14, h - Math.min(maxPile, 14), 3, worker.dir * 2.2);
      el.style.transform = `translate3d(${worker.x}px,0,0) scaleX(${worker.dir})`;
      if (worker.x > w + 20 || worker.x < -ew - 20) {
        el.style.display = 'none';
        worker.active = false;
        worker.dir = -worker.dir;
        worker.wait = AUTO_REST_SECS * 60;
      }
    };

    const relax = () => {
      // Snow can't stand in spikes: even out steep neighbours (alternate sweep direction).
      const fwd = (frameN & 4) === 0;
      for (let n = 1; n < cols - 1; n++) {
        const i = fwd ? n : cols - 1 - n;
        const j = fwd ? i + 1 : i - 1;
        const d = pile[i] - pile[j];
        if (d > 1.5 || d < -1.5) { const m = d * 0.25; pile[i] -= m; pile[j] += m; }
      }
    };

    const frame = (now) => {
      const dt = Math.min((now - (last || now)) / 16.67, 3); // frame-rate independent, capped after a tab sleep
      last = now;
      frameN++;
      t += 0.01 * dt;
      mouse.vx *= 0.9 ** dt;
      const wind = !calm && mouse.x > -1e3;
      const mvx = Math.max(-30, Math.min(30, mouse.vx));

      ctx.clearRect(0, 0, w, h);
      const far = new Path2D(), near = new Path2D();
      for (const f of flakes) {
        if (wind) {
          const dx = f.x - mouse.x, dy = f.y - mouse.y, d2 = dx * dx + dy * dy;
          if (d2 < WIND_RADIUS * WIND_RADIUS && d2 > 1) {
            const d = Math.sqrt(d2), k = 1 - d / WIND_RADIUS;
            f.vx += ((dx / d) * 1.1 + mvx * 0.05) * k * dt;
            f.y += (dy / d) * 1.4 * k * dt;
          }
        }
        f.y += f.vy * dt;
        f.x += (Math.sin(t * f.drift + f.sway) * 0.5 + f.vx) * dt;
        f.vx *= 0.94 ** dt;
        if (f.x > w + 5) f.x = -5; else if (f.x < -5) f.x = w + 5;
        const c = Math.min(cols - 1, Math.max(0, (f.x / COL) | 0));
        if (f.y + f.r >= h - pile[c]) {
          // soft cap: a tall column takes less, so the pile rounds off near the top
          const v = grass ? 0 : deposit * (f.r / AVG_FLAKE_R) * Math.max(0, 1 - pile[c] / maxPile);
          addPile(c, v * 0.3); addPile(c - 1, v * 0.2); addPile(c + 1, v * 0.2); addPile(c - 2, v * 0.15); addPile(c + 2, v * 0.15);
          Object.assign(f, spawn(false));
          continue;
        }
        const p = f.r < 1.9 ? far : near;
        if (grass) { // a cut blade, tumbling as it falls
          const a = t * f.drift * 2 + f.sway, bx = Math.cos(a) * f.r * 2.6, by = Math.sin(a) * f.r * 2.6;
          p.moveTo(f.x - bx, f.y - by);
          p.lineTo(f.x + bx, f.y + by);
          continue;
        }
        p.moveTo(f.x + f.r, f.y);
        p.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      }
      if (grass) {
        ctx.lineCap = 'round';
        ctx.lineWidth = 1.4; ctx.strokeStyle = 'rgba(120,190,80,0.55)'; ctx.stroke(far);
        ctx.lineWidth = 2.4; ctx.strokeStyle = 'rgba(110,200,60,0.9)'; ctx.stroke(near);
      } else {
        ctx.fillStyle = 'rgba(225,236,255,0.5)';
        ctx.fill(far);
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.fill(near);
      }

      if (grass) mow(dt);
      else {
        autoClean(dt);
        if (frameN % 3 === 0) relax();
      }

      // the pile: shaded body, then a bright lit edge
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let i = 0; i < cols; i++) ctx.lineTo(i * COL, h - pile[i]);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = pileGrad;
      ctx.fill();
      ctx.beginPath();
      if (grass) { // the lawn's edge: a blade per column, bending as the wind rolls along the page
        for (let i = 0; i < cols; i++) {
          const up = (9 + (i * 7) % 13) * Math.max(0.25, Math.min(1, pile[i] / (maxPile * 0.62) - 0.25)), x = i * COL, y = h - pile[i];
          const lean = calm ? 0 : (Math.sin(i * 0.045 - t * 3) * 0.45 + Math.sin(i * 0.13 - t * 5) * 0.2 + 0.2) * up;
          ctx.moveTo(x, y + 3);
          ctx.quadraticCurveTo(x + lean * 0.2, y - up * 0.6, x + lean + (i % 3) - 1, y - up);
        }
      } else for (let i = 0; i < cols; i++) (i ? ctx.lineTo : ctx.moveTo).call(ctx, i * COL, h - pile[i]);
      ctx.strokeStyle = grass ? '#6abf3a' : 'rgba(255,255,255,0.95)';
      ctx.lineWidth = grass ? 2 : 1.4;
      ctx.stroke();

      // glints on the surface
      if (sparkles.length < 14 && Math.random() < 0.25) {
        const c = (Math.random() * cols) | 0;
        if (pile[c] > 5) sparkles.push({ c, life: 36 });
      }
      for (let i = sparkles.length - 1; i >= 0; i--) {
        const s = sparkles[i];
        s.life -= dt;
        if (s.life <= 0 || pile[s.c] < 3) { sparkles.splice(i, 1); continue; }
        const a = Math.sin((s.life / 36) * Math.PI);
        const x = s.c * COL, y = h - pile[s.c] + 2;
        ctx.fillStyle = `rgba(255,255,255,${a})`;
        ctx.fillRect(x - 0.5, y - 2.5, 1, 5);
        ctx.fillRect(x - 2.5, y - 0.5, 5, 1);
      }

      // thrown snow, or cut grass
      if (puffs.length) {
        ctx.fillStyle = grass ? '#8fd14f' : 'rgba(255,255,255,0.95)';
        ctx.beginPath();
        for (let i = puffs.length - 1; i >= 0; i--) {
          const p = puffs[i];
          p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 0.13 * dt; p.life -= dt;
          if (p.life <= 0 || p.y > h) { puffs[i] = puffs[puffs.length - 1]; puffs.pop(); continue; }
          ctx.moveTo(p.x + p.r, p.y);
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        }
        ctx.fill();
      }

      raf = requestAnimationFrame(frame);
    };

    const onMove = (e) => {
      if (mouse.x > -1e3) mouse.vx = e.clientX - mouse.x;
      mouse.x = e.clientX; mouse.y = e.clientY;
    };
    const onLeave = () => { mouse.x = mouse.y = -1e4; mouse.vx = 0; };
    const onUp = (e) => { if (e.pointerType !== 'mouse') onLeave(); }; // a finger lifting isn't a hovering cursor

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    window.addEventListener('pointercancel', onUp, { passive: true });
    document.documentElement.addEventListener('mouseleave', onLeave);
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      document.documentElement.removeEventListener('mouseleave', onLeave);
    };
  }, [enabled, grass]);

  useEffect(() => { if (toast || touched !== null) loadFont(); }, [toast, touched]); // toasts use the game's handwriting too
  if (!enabled) return null;
  const hasFleet = !!gs?.helpers?.some((x) => x.id === FLEET && x.owned > 0);
  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="no-print"
        style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 9990 }}
      />
      {grass && <SantaMower ref={workerElRef} className={`${css.santa} no-print`} />}
      {sweeping && (hasFleet
        ? <VampirePlow ref={workerElRef} className={`${css.screenPlow} no-print`} />
        : <div ref={workerElRef} className={`${css.worker} no-print`} aria-hidden="true"><ToolIcon tier={gs.tool} /></div>)}

      {gs?.unlocked && !open && (
        <div className={`${css.chip} no-print`}>
          <button type="button" className={css.chipTool} onClick={openGame} aria-label="Open the snow game" title="Snowed-in Athens">
            <ToolIcon tier={gs.tool} />
          </button>
          {ownsHelpers && (
            <button type="button" className={`${css.chipBtn} ${autoOn ? css.chipOn : ''}`} onClick={toggleAuto} aria-pressed={autoOn} aria-label={`Δημοτική Υπηρεσία Καθαριότητας ${autoOn ? 'on' : 'off'}`} title={`Δημοτική Υπηρεσία Καθαριότητας: your helpers clear the snow pile (${autoOn ? 'on' : 'off'})`}>
              <span className="material-symbols-outlined">auto_fix_high</span>
            </button>
          )}
        </div>
      )}

      {touched !== null && !open && (
        <div className={`${css.chip} no-print`}>
          <button type="button" className={`${css.chipTool} ${css.chipGrass}`} onClick={openGrass} aria-label="Touch grass" title="Touch grass">
            <GrassIcon />
          </button>
        </div>
      )}
      {touched !== null && !open && grassSeen !== athensDay() && (
        <div className={`${css.casinoNews} ${css.grassNews} no-print`} role="status">
          <span className={css.grassMark}><GrassIcon /></span>
          <span>The snow game is <b>closed</b>. It's Christmas! Go touch some grass.</span>
          <button type="button" className={css.casinoGo} onClick={openGrass}>Touch grass</button>
          <button type="button" className={css.casinoX} aria-label="Close" onClick={() => { markSeen(GRASS_KEY); setGrassSeen(athensDay()); }}>
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
      )}

      {toast && <div key={toast.key} className={`${css.toast} no-print`} role="status">{toast.text}</div>}

      {/* Mike's Casino day: the whole site hears about it (once a day, dismissable) */}
      {gs?.casino?.open && !open && casinoSeen !== athensDay() && (
        <div className={`${css.casinoNews} no-print`} role="status">
          <span className="material-symbols-outlined" aria-hidden="true">casino</span>
          <span><b>Mike's Casino</b> άνοιξε στην Πάρνηθα! Μόνο απόψε: πόνταρε το χιόνι σου.</span>
          <button type="button" className={css.casinoGo} onClick={() => { markSeen(CASINO_KEY); setCasinoSeen(athensDay()); openGame('casino'); }}>Μπες</button>
          <button type="button" className={css.casinoX} aria-label="Close" onClick={() => { markSeen(CASINO_KEY); setCasinoSeen(athensDay()); }}>
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
      )}

      {/* Κατάβαση στην Πάρνηθα (New Year's Day): same strip, after the others have had their turn */}
      {gs?.ski?.open && !open && skiSeen !== athensDay() && !(gs?.casino?.open && casinoSeen !== athensDay()) && !(gs?.ely?.open && havenSeen !== athensDay()) && !(gs?.market?.open && marketSeen !== athensDay()) && (
        <div className={`${css.casinoNews} ${css.skiNews} no-print`} role="status">
          <span className="material-symbols-outlined" aria-hidden="true">downhill_skiing</span>
          <span>Καλή χρονιά! <b>Κατάβαση στην Πάρνηθα</b> με τον πρώτο ήλιο του 2027 από πίσω σου. Ένας Θηριάνθρωπος σε περιμένει, χαλαρά.</span>
          <button type="button" className={css.casinoGo} onClick={() => { markSeen(SKI_KEY); setSkiSeen(athensDay()); openGame('ski'); }}>Πάμε</button>
          <button type="button" className={css.casinoX} aria-label="Close" onClick={() => { markSeen(SKI_KEY); setSkiSeen(athensDay()); }}>
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
      )}

      {/* The Haven weekend: same strip, waits its turn behind the casino's (both sit in one spot) */}
      {gs?.ely?.open && !open && havenSeen !== athensDay() && !(gs?.casino?.open && casinoSeen !== athensDay()) && (
        <div className={`${css.casinoNews} ${css.havenNews} no-print`} role="status">
          <span className="material-symbols-outlined" aria-hidden="true">castle</span>
          <span>Το <b>Haven</b> άνοιξε! Στήσε το καταφύγιό σου κάτω από την Αθήνα και βάλε τους ενοίκους να μαζεύουν χιόνι.</span>
          <button type="button" className={css.casinoGo} onClick={() => { markSeen(HAVEN_KEY); setHavenSeen(athensDay()); openGame('ely'); }}>Μπες</button>
          <button type="button" className={css.casinoX} aria-label="Close" onClick={() => { markSeen(HAVEN_KEY); setHavenSeen(athensDay()); }}>
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
      )}

      {/* The Christmas stock market: same strip, after the casino's and the Haven's */}
      {gs?.market?.open && !open && marketSeen !== athensDay() && !(gs?.casino?.open && casinoSeen !== athensDay()) && !(gs?.ely?.open && havenSeen !== athensDay()) && (
        <div className={`${css.casinoNews} ${css.marketNews} no-print`} role="status">
          <span className="material-symbols-outlined" aria-hidden="true">candlestick_chart</span>
          <span>Το <b>Χρηματιστήριο του Αγίου Κάιν</b> άνοιξε! Αγόρασε μετοχές στις εταιρείες δώρων και πάρε δώρο στους δικούς σου ανθρώπους πριν τα Χριστούγεννα.</span>
          <button type="button" className={css.casinoGo} onClick={() => { markSeen(MARKET_KEY); setMarketSeen(athensDay()); openGame('market'); }}>Μπες</button>
          <button type="button" className={css.casinoX} aria-label="Close" onClick={() => { markSeen(MARKET_KEY); setMarketSeen(athensDay()); }}>
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
      )}

      {goblin && liveKind === 'goblins' && (
        <button
          key={goblin.key}
          type="button"
          className={`${css.goblin} ${goblin.flip ? css.goblinBack : ''} no-print`}
          style={{ top: `${goblin.top}%` }}
          aria-label="A goblin! Catch it"
          onClick={catchGoblin}
          onAnimationEnd={(e) => { if (e.target === e.currentTarget) setGoblin(null); }}
        >
          <GoblinSvg />
        </button>
      )}

      {golden && (
        <button
          key={golden.key}
          type="button"
          className={`${css.golden} ${golden.red ? css.red : ''} no-print`}
          style={{ left: `${golden.left}%` }}
          aria-label={golden.red ? 'A red snowflake. Catch it, if you dare.' : 'A golden snowflake. Catch it!'}
          onClick={catchGolden}
          onAnimationEnd={(e) => { if (e.target === e.currentTarget) setGolden(null); }}
        >
          <span className={css.goldenInner}><GoldenFlakeSvg /></span>
        </button>
      )}

      {open && touched !== null && (
        <Suspense fallback={null}>
          <SnowGrass gr={touched} setGr={setTouched} sound={sound} onClose={closeGame} />
        </Suspense>
      )}

      {open && !grass && (
        <Suspense fallback={null}>
          <SnowGame
            gs={gs}
            setGs={applyGs}
            onToast={say}
            isAdmin={isAdmin}
            sound={sound}
            onToggleSound={toggleSound}
            autoOn={autoOn}
            onToggleAuto={ownsHelpers ? toggleAuto : null}
            away={away}
            onDismissAway={() => setAway(null)}
            gifts={gifts}
            onDismissGifts={() => setGifts([])}
            onClose={closeGame}
            startTab={startTab}
          />
        </Suspense>
      )}
    </>
  );
}
