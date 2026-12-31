// src/components/SnowGame.jsx
//
// The snow game window (lazy-loaded by Snowfall.jsx; first opened by catching a
// golden snowflake, then from the corner chip). Cookie Clicker with snow: click
// the vampire snowball, buy helpers that clear snow every second (also while
// you're away, server-capped at 8 h) and tools that make each click count for
// more, climb the Winter Court board. Rules and prices live on the server
// (back/services/snowGame.js); this window predicts the counter between
// requests and reports clicks in batches. Doodle look with the Patrick Hand
// font, fetched only when the window first opens.
import React, { lazy, memo, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import api, { formatApiError } from '../core/api';
import { loadFont, ToolIcon, fmtSnow, giftLine } from './snowArt';
import { Snowball, HelperIcon, MysteryIcon } from './snowDoodles';
import { sfx } from './snowSynth';
import { BadgesPanel, CourtPanel } from './SnowGamePanels';
import css from '../styles/SnowGame.module.css';

// its own chunk: fetched only on a casino day, so the casino stays a surprise until then
const SnowCasino = lazy(() => import('./SnowCasino'));
// Κάλαντα (the haven-to-haven rhythm game): its own chunk too, fetched only on a carol day
const SnowCarols = lazy(() => import('./SnowCarols'));
// Η Πύλη του Ηλυσίου (the strike's inspection puzzle with stakes): its own chunk, fetched only while the strike is on
const SnowElysium = lazy(() => import('./SnowElysium'));
const SnowMarket = lazy(() => import('./SnowMarket'));
// Κατάβαση στην Πάρνηθα (New Year's ski run): its own chunk, fetched only on a ski day
const SnowSki = lazy(() => import('./SnowSki'));

const FLUSH_MS = 1000;
const MAX_FX = 14;
const fmtRate = (n) => (n < 100 ? (Math.round(n * 10) / 10).toLocaleString('en-US') : fmtSnow(n));
const BUFF_TEXT = { frenzy: 'snow per second x7', rush: 'clicks x50' };
const hasPerk = (gs, id) => !!gs?.perks?.some((x) => x.id === id && x.owned);
// Soft tutorial, remembered per device: 0 click the ball, 1 hire a helper,
// 2 "they work while you're away", 3 done. Every bubble closes on a tap.
const TUT_KEY = 'att_snow_tut';
const TUT_CLICKS = 5;
const readTut = () => { try { return Number(localStorage.getItem(TUT_KEY)) || 0; } catch { return 0; } };
const BREACH_EVERY = [90, 200];  // seconds between Masquerade breaches while the window is open
const BREACH_SECS = 5;           // time to cover the footprints up
const BREACH_PRINTS = 4;
const TICKER_SECS = 9;
const FEED_SECS = 60;
// The snowball's moods and combo counter
const COMBO_MS = 450; // a click within this of the last one keeps the combo going
const COMBO_SHOW_MS = 700; // how long the counter stays after the last click
const COMBO_SHOW_AT = 10; // shown from 10 in a row
const DIZZY_AT = 40; // 40 in a row and it gets dizzy
const SLEEPY_MS = 20000; // nobody clicked for 20 s: it dozes off

const pick = (a) => a[Math.floor(Math.random() * a.length)];

// The news ticker (Cookie Clicker has one): winter jokes on this season's
// in-game headlines, plus a few with the player's own people.
const TICKER = [
  'Άδμητος promises a camera on every snowflake. ΕΠΚΑ hits 12% in the polls.',
  'Πρόεδρος Snow or Coriolanus Snow? Readers still cannot find the differences.',
  '«Δώσε αίμα σε έναν αδελφό»: the Sheriff would like a copy of the list of brothers.',
  'ΑΑΔΕ warehouse on Πειραιώς broken into again. This time only a snow shovel is missing.',
  'e-Hecati now sells "enchanted" snow. ΑΑΔΕ has questions.',
  'Γιαννάκης spotted by a storm drain. Nobody saw anything, as usual.',
  'The new Lego store on Μητροπόλεως sells a 700-euro snowman. The Toreador call it cheap.',
  'The Dog Festival beef goes into winter. The Gangrel decline to comment.',
  'Footprints in the snow lead straight to Elysium. The Masquerade holds. Barely.',
  'Forecast: light snow, heavy Breach risk. Be indoors before sunrise.',
  'The Christmas Box is full again. It is that time of year.',
  // this season's stories (12-14)
  '58ο Πάρτι Καλικαντζάρων στο Death Disco: the goblins promise to saw only snow this year.',
  'Το Alter επιστρέφει μετά από 13 χρόνια. First live report: "it is snowing". Ratings: historic.',
  'Θαλάσσιοι δαίμονες στη Σαλαμίνα. They were cold. Someone lend them a scarf.',
  'Στούντιο 54 opens on Ποσειδώνος. The dance floor melts the snow, the Toreador melt the dance floor.',
  'Rumour: the tall Ventrue will be hung with lights for Christmas. The Ventrue deny being decorative.',
  'Η Σκιά της Αυλής heard everything. Understood nothing. Shovelled anyway.',
  'The Necropolis mission: badly planned, disorganised, and somehow the snow is gone.',
  'Η Τριανδρία proposes a Christmas truce. The Sheriff counts the shovels twice.',
  'Κοτέεεες! Nobody knows who let the chickens into Elysium.',
  'Γραμμή 4 του Μετρό found the catacombs. Opening date: postponed, again.',
  'Etiquette στον κάδο: the rumour board asks everyone to argue in private messages.',
  'The Prince orders the streets cleared. The Gangrel do it with their claws.',
];
// Templates for live content (/snow/flavor): public NPCs, news headlines, rumour titles.
const NPC_LINES = [
  (x) => `${x} was seen shovelling outside Elysium. Nobody dared to ask why.`,
  (x) => `${x} blames the snow on the Tremere.`,
  (x) => `${x} has declared a snowman in their domain. Taxes apply.`,
  (x) => `${x} denies throwing the first snowball. Witnesses disagree.`,
  (x) => `${x} sends season's greetings. And a list of debts.`,
];
// late helpers you own add a line of their own; a list of [owned, line] gets
// stranger the more you own (Cookie Clicker's grandmas): the highest tier reached shows.
const OWNED_LINES = {
  kassifoni: 'Η Κασσιφώνη Καληφώνη ξύπνησε τους νεκρούς της για να φτυαρίσουν. Δεν διαμαρτυρήθηκαν. Ούτε ο ένας. Ποτέ.',
  akindynos: 'Ο Ακίνδυνος ανέβασε 400 φωτογραφίες από το χιόνι σου. Σε όλες κλείνεις τα μάτια.',
  ministry: 'Το Υπουργείο Μαζέματος Χιονιού ζητάει βεβαίωση ότι το χιόνι σου είναι χιόνι. Με γνήσιο υπογραφής.',
  mages: 'Οι Μάγοι έκαναν το χιόνι σου περιστέρια. Τα περιστέρια κάθονται στο αυτοκίνητό σου.',
  therian: 'Πανσέληνος απόψε: οι Θηριάνθρωποι φτυαρίζουν διπλά και ουρλιάζουν τριπλά.',
  hades: 'Ο Άδης ζητάει πίσω τους λυκανθρώπους του. Αρνούνται: εδώ έχει χιόνι.',
  sanatorio: 'Φως ανάβει στο Σανατόριο της Πάρνηθας. Κάποιος φτυαρίζει. Κανείς δεν μένει εκεί.',
  logistis: 'Τα Λογιστικά Γραφεία κατέθεσαν το χιόνι σου στο myΑΑΔΕ. Εμπρόθεσμα. Πρώτη φορά στην ιστορία.',
  kronos: [
    [1, 'Η Αίρεση του Κρόνου άλλαξε όνομα: από σήμερα, Αίρεση του Χιονιού. Τα μέλη λένε ότι «έτσι λεγόταν πάντα».'],
    [5, 'Η Αίρεση φτυαρίζει σε κύκλους και ψέλνει. Κανείς δεν ρώτησε τι ψέλνει.'],
    [10, 'Νέα προφητεία της Αίρεσης: το χιόνι θα σκεπάσει την Ακρόπολη. Μετά θα το φτυαρίσουν. Αυτό είναι επίσης προφητεία.'],
    [25, 'Η Αίρεση ζητάει να τη λέτε «Τάγμα». Δεν λέει από πού έρχεται τόσο χιόνι.'],
    [50, 'Η Αίρεση έφτιαξε έναν Κρόνο από χιόνι. Τρώει τους μικρότερους χιονάνθρωπους. Παράδοση, λένε.'],
    [100, 'Τα μέλη της Αίρεσης δεν κοιμούνται πια. Φτυαρίζουν και κοιτάνε τον ουρανό. Περιμένουν κάτι.'],
    [150, 'Μέλη της Αίρεσης ψιθυρίζουν το όνομά σου στο χιόνι. Το χιόνι απαντάει.'],
    [200, 'Ανακοίνωση της Αίρεσης: «Δεν φτυαρίζουμε εμείς το χιόνι. Το χιόνι φτυαρίζει εμάς.» Τρία μέλη αποχώρησαν. Γύρισαν το πρωί, χιονισμένα.'],
    [300, 'Η Αίρεση δεν θυμάται πια το παλιό της όνομα. Ούτε το δικό σου. Το χιόνι θυμάται.'],
  ],
  metro: 'Γραμμή 4: the tunnel boring machine is shovelling snow now. Progress on the metro: none.',
  kotes: 'Your chickens have formed a union. Demands: more corn, fewer Gangrel.',
  kallikantzaroi: 'Your goblins came down the chimney. They took the snow and the λουκουμάδες.',
  rumors: 'A new rumour: your snow pile is "fake". Posted anonymously, of course.',
  alter: 'Το Alter is filming your helpers live. Panel of 9 experts: "too much snow".',
  nekropoli: 'Your Necropolis crew came back. All of them. Nobody believes it.',
  triandria: 'Ο Ιωάννης ο Αρχαίος καθάρισε τον δρόμο σου από κάτω. Το πρωί λείπει και η αποχέτευση.',
  grigorios: 'Οι σκιές του Γρηγόριου του Αρχαίου μάζεψαν το χιόνι σου. Και τη σκιά του γείτονα.',
  vasileios: 'Ο Βασίλειος ο Αρχαίος σού έστειλε μήνυμα: «Μην αγοράσεις άλλο φτυάρι». Δεν εξήγησε. Ποτέ δεν εξηγεί.',
  bloodhunt: 'Blood Hunt on the snow: every flake is now a legal target.',
  sun: 'You own the Sun. Please do not look at it.',
};
function tickerLines(n, gs, f) {
  const lines = [...TICKER];
  (f?.npcs || []).forEach((x, i) => lines.push(NPC_LINES[i % NPC_LINES.length](x))); // fixed per NPC: no flicker on re-render
  for (const h of f?.headlines || []) lines.push(`ΕΚΤΑΚΤΟ: «${h}». Meanwhile, it keeps snowing.`);
  for (const r of f?.rumors || []) lines.push(`Rumour of the night: «${r}». Nobody knows who posted it.`);
  for (const h of gs?.helpers || []) {
    const x = h.owned > 0 && OWNED_LINES[h.id];
    if (Array.isArray(x)) lines.push(x.filter(([at]) => h.owned >= at).pop()[1]);
    else if (x) lines.push(x);
  }
  const [a, b] = gs?.board || [];
  if (a) lines.push(`${a.name} leads the Χειμερινή Αυλή with ${fmtSnow(a.total)} snow.`);
  if (a && b) lines.push(`${b.name} is only ${fmtSnow(a.total - b.total)} snow behind ${a.name}.`);
  if (gs?.event) lines.push('Παραμονή! Every helper works double tonight.');
  if (n.ghoul) lines.push(`${n.ghoul} asks for a raise. Gets a bigger shovel.`);
  if (n.retainer) lines.push(`${n.retainer} called in sick: "too much sun".`);
  if (n.tremere) lines.push(`${n.tremere} denies any involvement in the sudden thaw.`);
  return lines;
}

// Random names for the personalised helpers, from /snow/flavor's pools (ghouls
// and retainers from the whole game, visible Tremere). All re-roll every minute;
// buying a helper or one of its upgrades re-rolls that helper's name at once.
const NAME_OF = { ghoul: ['ghoul', 'ghouls'], thinblood: ['retainer', 'retainers'], chantry: ['tremere', 'tremere'] };
const rollName = (f, helper) => {
  const [key, pool] = NAME_OF[helper] || [];
  return key && f?.[pool]?.length ? { [key]: pick(f[pool]) } : {};
};
const rollNames = (f) => Object.keys(NAME_OF).reduce((n, h) => ({ ...n, ...rollName(f, h) }), {});

function personalise(h, n) {
  if (h.id === 'ghoul' && n.ghoul) return { ...h, name: `${n.ghoul} with a Shovel` };
  if (h.id === 'thinblood' && n.retainer) return { ...h, name: `${n.retainer} κολλάει ένσημα` };
  if (h.id === 'chantry' && n.tremere) return { ...h, name: `${n.tremere}'s Thaw Ritual`, lore: `Blood Sorcery, applied to the pavement. ${n.tremere} denies everything.` };
  return h;
}

export default function SnowGame({ gs, setGs, isAdmin, sound, onToggleSound, autoOn, onToggleAuto, away, onDismissAway, gifts = [], onDismissGifts, onClose, onToast, startTab }) {
  const [tab, setTab] = useState(startTab || 'helpers');
  const [qty, setQty] = useState(1); // how many helpers one click buys (gs.buy_counts); the server prices and checks it
  const [now, setNow] = useState(() => performance.now());
  const [fx, setFx] = useState([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const atRef = useRef(performance.now());   // when `gs` arrived from the server
  const pending = useRef(0);                 // clicks not yet sent
  const inflight = useRef(0);                // clicks sent, answer not back yet
  const chain = useRef(Promise.resolve());   // requests run one after another
  const fxId = useRef(0);
  const lastCrunch = useRef(0);
  const dialogRef = useRef(null);
  const [names, setNames] = useState({});
  const flavorRef = useRef(null);
  const [goal, setGoal] = useState(null); // the city goal (Admin > Snow), refreshed with the feed
  const [feed, setFeed] = useState([]); // live lines from /snow/feed (services/snowFeed.js)
  const [tick, setTick] = useState(() => Math.floor(Math.random() * 1000)); // random start line
  // players who already hired someone know the drill
  const [tut, setTut] = useState(() => (gs.helpers.some((h) => h.owned > 0) ? Math.max(readTut(), 3) : readTut()));
  const tutClicks = useRef(0);
  const advance = useCallback((to) => setTut((cur) => {
    if (to <= cur) return cur;
    try { localStorage.setItem(TUT_KEY, String(to)); } catch { /* private mode */ }
    return to;
  }), []);
  useEffect(() => {
    if (tut !== 2) return undefined;
    const id = setTimeout(() => advance(3), 9000);
    return () => clearTimeout(id);
  }, [tut, advance]);
  const combo = useRef({ n: 0, t: 0 }); // clicks in a row, each within COMBO_MS of the last
  const lastClickAt = useRef(performance.now());
  const [jelly, setJelly] = useState(0); // re-mounts the ball's wobble on every click
  const [breach, setBreach] = useState(null); // { key, prints: [{ id, x, y }] } while footprints are on the ball

  useEffect(() => {
    loadFont();
    dialogRef.current?.focus();
    // the page behind mustn't scroll while the window is open (phones especially)
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);
  useEffect(() => { atRef.current = performance.now(); }, [gs]);
  useEffect(() => {
    let alive = true;
    api.get('/snow/flavor')
      .then(({ data }) => { if (alive) { flavorRef.current = data; setNames(rollNames(data)); } })
      .catch(() => {});
    const loadFeed = () => api.get('/snow/feed').then(({ data }) => { if (alive) { setFeed(data.lines || []); setGoal(data.goal || null); } }).catch(() => {});
    loadFeed();
    // every minute: fresh live lines, and new ghoul/retainer/Tremere names (rotate through everyone)
    const feedId = setInterval(() => { loadFeed(); if (flavorRef.current) setNames(rollNames(flavorRef.current)); }, FEED_SECS * 1000);
    return () => { alive = false; clearInterval(feedId); };
  }, []);
  useEffect(() => {
    const id = setInterval(() => setNow(performance.now()), 100);
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { clearInterval(id); window.removeEventListener('keydown', onKey); };
  }, [onClose]);

  const casinoOn = !!(gs?.casino?.open || gs?.casino?.bj);
  const carolsOn = !!gs?.carols?.open;
  const elyOn = !!gs?.ely;
  const marketOn = !!gs?.market;
  const skiOn = !!gs?.ski?.open;
  const run = useCallback((fn) => (chain.current = chain.current.then(fn, fn)), []);

  const flush = useCallback(() => run(async () => {
    const count = pending.current;
    if (!count) return;
    pending.current = 0;
    inflight.current = count;
    try {
      const { data } = await api.post('/snow/click', { count });
      setGs(data);
    } catch { /* the clicks are lost; the next refresh corrects the counter */ }
    inflight.current = 0;
  }), [run, setGs]);

  useEffect(() => {
    if (!gs?.unlocked) return undefined;
    const id = setInterval(flush, FLUSH_MS);
    return () => { clearInterval(id); flush(); };
  }, [gs?.unlocked, flush]);

  // A buff, the Beast or a breach ran out: production changes, so ask the
  // server for the new numbers.
  const since = now - atRef.current;
  const buffLeft = gs?.buff ? gs.buff.left_ms - since : 0;
  const buffOn = buffLeft > 0;
  const beastLeft = (gs?.beast_ms || 0) - since;
  const haltLeft = (gs?.halt_ms || 0) - since;
  useEffect(() => {
    const ends = [gs?.buff?.left_ms, gs?.beast_ms, gs?.halt_ms].filter((ms) => ms > 0);
    if (!ends.length) return undefined;
    const id = setTimeout(() => run(async () => {
      try { const { data } = await api.get('/snow/me'); setGs(data); } catch { /* keep */ }
    }), Math.min(...ends) + 300);
    return () => clearTimeout(id);
  }, [gs, run, setGs]);

  // Masquerade breach: now and then, footprints appear on the snowball. Click
  // them all away in time or your helpers hide for a while (server-side).
  const reportBreach = useCallback((ok) => run(async () => {
    try {
      const { data } = await api.post('/snow/breach', { ok });
      setGs(data);
      onToast?.(ok ? 'Masquerade upheld. Nobody saw a thing.' : `Breach! Your helpers are hiding for ${hasPerk(data, 'breach_cover') ? 10 : 30} s.`);
    } catch { /* nothing to undo */ }
  }), [run, setGs, onToast]);
  const unlocked = !!gs?.unlocked;
  useEffect(() => {
    if (!unlocked || breach) return undefined;
    const [lo, hi] = BREACH_EVERY;
    const id = setTimeout(() => {
      if (document.visibilityState !== 'visible') return setBreach(null);
      return setBreach({
        key: Date.now(),
        prints: Array.from({ length: BREACH_PRINTS }, (_, i) => ({ id: i, x: 18 + Math.random() * 64, y: 18 + Math.random() * 64, r: Math.random() * 360 })),
      });
    }, (lo + Math.random() * (hi - lo)) * 1000);
    return () => clearTimeout(id);
  }, [unlocked, breach]);
  useEffect(() => {
    if (!breach) return undefined;
    const id = setTimeout(() => { setBreach(null); reportBreach(false); }, BREACH_SECS * 1000);
    return () => clearTimeout(id);
  }, [breach, reportBreach]);
  const coverPrint = (e, printId) => {
    e.stopPropagation();
    sfx('crunch', sound);
    const left = breach.prints.filter((p) => p.id !== printId);
    if (left.length) setBreach({ ...breach, prints: left });
    else { setBreach(null); reportBreach(true); }
  };

  const openAdvent = () => run(async () => {
    try {
      const { data } = await api.post('/snow/advent');
      setGs(data);
      sfx('jingle', sound);
      onToast?.(`Advent present: +${fmtSnow(data.present)} snow`);
    } catch (e) { onToast?.(formatApiError(e, 'The present is stuck in the chimney.')); }
  });

  if (!gs) {
    return (
      <Shell dialogRef={dialogRef} onClose={onClose} sound={sound} onToggleSound={onToggleSound}>
        <p className={css.paper}>
          {isAdmin
            ? 'Admin accounts have no character, so there is nobody to score. Use the debug login to play as a player.'
            : 'Loading...'}
        </p>
      </Shell>
    );
  }

  const elapsed = Math.max(0, (now - atRef.current) / 1000);
  const balance = gs.balance + gs.per_sec * elapsed + (pending.current + inflight.current) * gs.per_click;
  const hunger = beastLeft > 0 ? 0
    : Math.min(gs.hunger_max, Math.max(0, gs.hunger - gs.hunger_decay * elapsed) + (pending.current + inflight.current) * gs.hunger_per_click);

  // The snowball's mood: the Beast, a breach, a buff, a long combo, Hunger,
  // or nobody clicking for a while (snowDoodles.jsx Snowball draws each).
  const comboN = now - combo.current.t < COMBO_SHOW_MS ? combo.current.n : 0;
  const mood = beastLeft > 0 ? 'beast'
    : haltLeft > 0 ? 'scared'
      : buffOn && (gs.buff.kind === 'frenzy' || gs.buff.kind === 'rush') ? gs.buff.kind
        : comboN >= DIZZY_AT ? 'dizzy'
          : hunger >= gs.hunger_max * 0.6 ? 'hungry'
            : now - lastClickAt.current > SLEEPY_MS ? 'sleepy' : 'calm';
  // its eyes follow the pointer
  const look = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const clamp = (v) => Math.max(-1, Math.min(1, v));
    e.currentTarget.style.setProperty('--lx', clamp((e.clientX - r.left - r.width / 2) / (r.width / 2)).toFixed(2));
    e.currentTarget.style.setProperty('--ly', clamp((e.clientY - r.top - r.height / 2) / (r.height / 2)).toFixed(2));
  };
  const unlook = (e) => { e.currentTarget.style.setProperty('--lx', '0'); e.currentTarget.style.setProperty('--ly', '0'); };

  const click = (e) => {
    pending.current += 1;
    const ct = performance.now();
    combo.current = { n: ct - combo.current.t < COMBO_MS ? combo.current.n + 1 : 1, t: ct };
    lastClickAt.current = ct;
    setJelly((j) => j + 1);
    if (tut === 0 && ++tutClicks.current >= TUT_CLICKS) advance(1);
    const t = performance.now();
    if (t - lastCrunch.current > 60) { lastCrunch.current = t; sfx('crunch', sound); }
    const r = e.currentTarget.getBoundingClientRect();
    // keyboard clicks have no pointer position: use the middle of the snowball
    const x = e.clientX ? e.clientX - r.left : r.width / 2;
    const y = e.clientY ? e.clientY - r.top : r.height / 2;
    const id = ++fxId.current;
    const bits = [0, 1, 2].map((k) => ({ id: `${id}b${k}`, x, y, bit: true, dx: (Math.random() - 0.5) * 120, dy: -40 - Math.random() * 60 }));
    setFx((list) => [...list, { id, x, y, text: `+${fmtRate(gs.per_click)}` }, ...bits].slice(-MAX_FX * 4));
    setNow(t);
  };

  const buy = (body, label) => {
    setErr('');
    setBusy(true);
    flush();
    run(async () => {
      try {
        const { data } = await api.post('/snow/buy', body);
        setGs(data);
        const helper = body.kind === 'helper' ? body.id : body.kind === 'upgrade' ? body.id.split(':')[0] : null;
        setNames((n) => ({ ...n, ...rollName(flavorRef.current, helper) })); // new hire, new name
        sfx('chime', sound);
        if (body.kind === 'helper') advance(2);
      } catch (e) {
        if (e?.response?.data?.helpers) setGs(e.response.data);
        setErr(formatApiError(e, `Could not buy ${label}.`));
      }
      setBusy(false);
    });
  };

  const helpers = gs.helpers.map((h) => personalise(h, names));
  const tutRow = tut === 1 ? helpers.findIndex((h) => balance >= h.price) : -1;
  const lines = tickerLines(names, gs, flavorRef.current);
  const upgrades = gs.upgrades.filter((u) => !u.owned);
  // every other line is live (other players, the board, tonight, gossip) when there is any
  const line = feed.length && tick % 2 ? feed[Math.floor(tick / 2) % feed.length] : lines[tick % lines.length];
  // long lines stay up longer (about 14 characters a second), so they can be read whole
  const lineMs = Math.max(TICKER_SECS * 1000, String(line || '').length * 70);
  useEffect(() => {
    const id = setTimeout(() => setTick((n) => n + 1), lineMs);
    return () => clearTimeout(id);
  }, [tick, lineMs]);
  const visible = (i) => i === 0 || helpers[i].owned > 0 || helpers[i - 1].owned > 0;
  const firstHidden = helpers.findIndex((_, i) => !visible(i));

  return (
    <Shell
      dialogRef={dialogRef}
      onClose={onClose}
      advent={gs.advent}
      onAdvent={openAdvent}
      settings={<Settings gs={gs} setGs={setGs} run={run} onToast={onToast} sound={sound} onToggleSound={onToggleSound} autoOn={autoOn} onToggleAuto={onToggleAuto} />}
    >
      {away && (
        <button type="button" className={`${css.paper} ${css.away}`} onClick={onDismissAway}>
          While you slept through the day, your helpers cleared <b>{fmtSnow(away.amount)}</b> snow.
          <small>tap to dismiss</small>
        </button>
      )}
      {gifts.length > 0 && (
        <button type="button" className={`${css.paper} ${css.away}`} onClick={onDismissGifts}>
          {gifts.map((g, i) => <span key={i} style={{ display: 'block' }}>{giftLine(g)}{g.note && <i style={{ display: 'block' }}>&ldquo;{g.note}&rdquo;</i>}</span>)}
          <small>tap to dismiss</small>
        </button>
      )}
      {gs.live && Date.now() < gs.live.until_ms && (
        <div className={`${css.paper} ${css.liveStrip}`} role="status">
          <span className="material-symbols-outlined">{LIVE_ICON[gs.live.kind] || 'bolt'}</span>
          <span><b>{gs.live.name}</b> {gs.live.desc} <small>{Math.max(1, Math.ceil((gs.live.until_ms - Date.now()) / 60000))} min left</small></span>
        </div>
      )}
      {gs.strike && <StrikeCard strike={gs.strike} run={run} setGs={setGs} onToast={onToast} practice={gs.practice} />}
      {goal && <GoalCard goal={goal} run={run} setGs={setGs} setGoal={setGoal} onToast={onToast} practice={gs.practice} />}
      <p className={css.ticker} aria-live="off" onClick={() => setTick((n) => n + 1)} title="Tap for the next one"><span key={line}>{line}</span></p>
      <div className={css.layout}>
        <section className={css.left}>
          <div className={css.counter}>
            <b>{fmtSnow(balance)}</b>
            <span>snow</span>
            <small>{fmtRate(gs.per_sec)} per second</small>
          </div>
          <div className={css.hunger} title="Hunger: click too hard and the Beast wakes" aria-label={`Hunger ${Math.floor(hunger)} of ${gs.hunger_max}`}>
            <span>Hunger</span>
            {Array.from({ length: gs.hunger_max }, (_, i) => (
              <i key={i} className={hunger >= i + 1 ? css.dropFull : hunger > i ? css.dropHalf : ''} />
            ))}
          </div>
          <div className={css.stage}>
            <Orbit counts={helpers.map((h) => `${h.id}:${Math.min(h.owned, 10)}`).join(',')} flurry={Math.min(28, Math.ceil(Math.log2(1 + gs.per_sec) * 3))} />
            {comboN >= COMBO_SHOW_AT && <span key={comboN} className={`${css.combo} ${css.comboPop}`} aria-hidden="true">Combo x{comboN}</span>}
            <button
              type="button"
              className={`${css.ball} ${mood === 'rush' ? css.ballRush : ''} ${mood === 'frenzy' ? css.ballFrenzy : ''} ${mood === 'beast' ? css.ballBeast : ''} ${mood === 'sleepy' ? css.ballSleepy : ''}`}
              onClick={click}
              onPointerMove={look}
              onPointerLeave={unlook}
              aria-label={`Clear snow: ${fmtRate(gs.per_click)} per click`}
            >
              <span key={jelly} className={jelly ? css.sbJelly : undefined}><Snowball mood={mood} css={css} /></span>
              {fx.map((f) => (
                <span
                  key={f.id}
                  className={f.bit ? css.bit : css.float}
                  style={{ left: f.x, top: f.y, '--dx': `${f.dx || 0}px`, '--dy': `${f.dy || 0}px` }}
                  onAnimationEnd={() => setFx((list) => list.filter((o) => o.id !== f.id))}
                >
                  {f.text}
                </span>
              ))}
              {breach?.prints.map((p) => (
                <span
                  key={`${breach.key}-${p.id}`}
                  role="button"
                  tabIndex={0}
                  aria-label="Footprint in the snow: cover it up"
                  className={css.print}
                  style={{ left: `${p.x}%`, top: `${p.y}%`, '--rot': `${p.r}deg` }}
                  onClick={(e) => coverPrint(e, p.id)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') coverPrint(e, p.id); }}
                >
                  <span className="material-symbols-outlined">footprint</span>
                </span>
              ))}
            </button>
            {/* Banners float over the bottom of the stage so they never push the layout around. */}
            <div className={css.banners} aria-live="polite">
              {buffOn && (
                <div className={`${css.buff} ${css[gs.buff.kind] || ''}`}>
                  <b>{gs.buff.name}!</b> {gs.buff.kind === 'frenzy' && hasPerk(gs, 'frenzy_10') ? 'snow per second x10' : BUFF_TEXT[gs.buff.kind]} <span>{Math.ceil(buffLeft / 1000)}s</span>
                </div>
              )}
              {gs.event && <div className={`${css.buff} ${css.event}`}><b>Παραμονή!</b> production x2 all day</div>}
              {beastLeft > 0 ? (
                <div className={`${css.buff} ${css.beast}`}><b>Το Θηρίο!</b> clicks x3{hasPerk(gs, 'beast_tame') ? '' : ', helpers fled'} <span>{Math.ceil(beastLeft / 1000)}s</span></div>
              ) : haltLeft > 0 && (
                <div className={`${css.buff} ${css.halt}`}><b>Breach!</b> helpers hiding <span>{Math.ceil(haltLeft / 1000)}s</span></div>
              )}
              {breach && <p className={css.breachHint}>Masquerade breach! Cover the footprints up!</p>}
            </div>
            {tut === 0 && (
              <button type="button" className={`${css.tip} ${css.tipBall}`} onClick={() => advance(1)}>
                Click the snowball! <small>tap to close</small>
              </button>
            )}
          </div>
          {tut === 2 && (
            <button type="button" className={`${css.tip} ${css.tipAway}`} onClick={() => advance(3)}>
              Helpers keep shovelling while you're away, for up to {gs.offline_hours || 8} hours. Come back and collect.
            </button>
          )}
          <p className={css.hint}>{fmtRate(gs.per_click)} per click &middot; {gs.tools[gs.tool].name}</p>
        </section>

        <section className={css.right}>
          <div className={css.tabs} role="tablist">
            {[['helpers', 'Helpers'], ['tools', 'Tools'], ['badges', 'Badges'], ['board', 'Χειμερινή Αυλή']].map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? css.tabOn : ''} onClick={() => setTab(id)}>{label}</button>
            ))}
            {skiOn && (
              <button type="button" role="tab" aria-selected={tab === 'ski'} className={`${css.skiTab} ${tab === 'ski' ? css.tabOn : ''}`} onClick={() => setTab('ski')}>
                <span className="material-symbols-outlined">downhill_skiing</span> Κατάβαση στην Πάρνηθα
              </button>
            )}
            {casinoOn && (
              <button type="button" role="tab" aria-selected={tab === 'casino'} className={`${css.casinoTab} ${tab === 'casino' ? css.tabOn : ''}`} onClick={() => setTab('casino')}>
                <span className="material-symbols-outlined">casino</span> Mike's Casino
              </button>
            )}
            {carolsOn && (
              <button type="button" role="tab" aria-selected={tab === 'carols'} className={`${css.carolTab} ${tab === 'carols' ? css.tabOn : ''}`} onClick={() => setTab('carols')}>
                <span className="material-symbols-outlined">music_note</span> Κάλαντα
              </button>
            )}
            {elyOn && (
              <button type="button" role="tab" aria-selected={tab === 'ely'} className={`${css.elyTab} ${tab === 'ely' ? css.tabOn : ''}`} onClick={() => setTab('ely')}>
                <span className="material-symbols-outlined">castle</span> Haven
              </button>
            )}
            {marketOn && (
              <button type="button" role="tab" aria-selected={tab === 'market'} className={`${css.marketTab} ${tab === 'market' ? css.tabOn : ''}`} onClick={() => setTab('market')}>
                <span className="material-symbols-outlined">candlestick_chart</span> Χρηματιστήριο
              </button>
            )}
          </div>
          {err && <p className={css.err}>{err}</p>}

          {tab === 'helpers' && upgrades.length > 0 && (
            <div className={css.upgrades}>
              {upgrades.map((u) => {
                const can = balance >= u.price && !busy;
                return (
                  <button key={u.id} type="button" className={`${css.upgrade} ${can ? css.rowCan : ''}`} disabled={!can}
                    onClick={() => buy({ kind: 'upgrade', id: u.id }, u.name)}
                    title={`${u.name}: ${helpers.find((h) => h.id === u.helper)?.name} x2 (${fmtSnow(u.price)})`}>
                    <span className={css.upIcon}><HelperIcon id={u.helper} /><b>x2</b></span>
                    <span className={css.upText}>{u.name}<em>{fmtSnow(u.price)}</em></span>
                  </button>
                );
              })}
            </div>
          )}
          {tab === 'helpers' && (
            <div className={css.qty} role="radiogroup" aria-label="How many to buy at once">
              <span>Buy</span>
              {(gs.buy_counts || [1]).map((n) => (
                <button key={n} type="button" role="radio" aria-checked={qty === n} className={qty === n ? css.qtyOn : ''} onClick={() => setQty(n)}>x{n}</button>
              ))}
            </div>
          )}
          {tab === 'helpers' && (
            <ul className={css.list}>
              {helpers.map((h, i) => {
                if (visible(i)) {
                  const price = qty > 1 && h.prices?.[qty] != null ? h.prices[qty] : h.price;
                  const n = price === h.price ? 1 : qty;
                  const can = balance >= price && !busy;
                  return (
                    <li key={h.id} className={css.tipHost}>
                      {i === tutRow && (
                        <button type="button" className={`${css.tip} ${css.tipRow}`} onClick={() => advance(2)}>
                          You can afford a helper: hire one and it shovels for you.
                        </button>
                      )}
                      <button type="button" className={`${css.row} ${can ? css.rowCan : ''}`} disabled={!can} onClick={() => buy({ kind: 'helper', id: h.id, ...(n > 1 ? { count: n } : {}) }, h.name)}>
                        <span className={css.icon}><HelperIcon id={h.id} /></span>
                        <span className={css.rowText}>
                          <b>{h.name}</b>
                          <small>{h.lore}</small>
                          <em>+{fmtRate(h.rate)}/s each &middot; {n > 1 ? `${n} for ${fmtSnow(price)}` : fmtSnow(price)}</em>
                        </span>
                        <span className={css.owned}>{h.owned}{h.mult > 1 && <small>x{h.mult}</small>}</span>
                      </button>
                    </li>
                  );
                }
                if (i !== firstHidden) return null;
                return (
                  <li key={h.id}>
                    <div className={`${css.row} ${css.rowLocked}`}>
                      <span className={css.icon}><MysteryIcon /></span>
                      <span className={css.rowText}><b>???</b><em>{fmtSnow(h.price)}</em></span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {tab === 'tools' && (
            <ul className={css.list}>
              {gs.tools.map((t, i) => {
                const next = i === gs.tool + 1;
                const can = next && balance >= t.price && !busy;
                const extra = t.share ? ` + ${Math.round(t.share * 100)}% of per-second` : '';
                return (
                  <li key={t.id}>
                    <button type="button" className={`${css.row} ${can ? css.rowCan : ''} ${i <= gs.tool ? css.rowOwned : ''} ${i > gs.tool + 1 ? css.rowLocked : ''}`} disabled={!can} onClick={() => buy({ kind: 'tool' }, t.name)}>
                      <span className={css.icon}><ToolIcon tier={i} /></span>
                      <span className={css.rowText}>
                        <b>{t.name}</b>
                        <small>{t.lore}</small>
                        <em>{t.click} per click{extra}{i > gs.tool ? ` · ${fmtSnow(t.price)}` : ''}</em>
                      </span>
                      {i === gs.tool && <span className={css.inHand}>in hand</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {tab === 'badges' && <BadgesPanel gs={gs} run={run} setGs={setGs} onToast={onToast || (() => {})} />}
          {tab === 'casino' && casinoOn && <Suspense fallback={null}><SnowCasino gs={gs} live={balance} setGs={setGs} run={run} sound={sound} onLeave={() => setTab('helpers')} /></Suspense>}
          {tab === 'carols' && carolsOn && <Suspense fallback={null}><SnowCarols gs={gs} setGs={setGs} run={run} sound={sound} onToggleSound={onToggleSound} onLeave={() => setTab('helpers')} /></Suspense>}
          {tab === 'market' && marketOn && <Suspense fallback={null}><SnowMarket gs={gs} setGs={setGs} run={run} sound={sound} onLeave={() => setTab('helpers')} /></Suspense>}
          {/* not tied to skiOn: a run that crosses midnight still gets to finish */}
          {tab === 'ski' && <Suspense fallback={null}><SnowSki gs={gs} setGs={setGs} run={run} sound={sound} onToggleSound={onToggleSound} onLeave={() => setTab('helpers')} /></Suspense>}
          {tab === 'ely' && elyOn && <Suspense fallback={null}><SnowElysium gs={gs} setGs={setGs} run={run} sound={sound} onLeave={() => setTab('helpers')} /></Suspense>}
          {tab === 'board' && <CourtPanel gs={gs} run={run} setGs={setGs} onToast={onToast || (() => {})} />}
        </section>
      </div>
    </Shell>
  );
}

// Helpers around the snowball, Cookie-Clicker style: each ring turns slowly
// and every helper in it works the ball, each kind its own way (CSS in
// SnowGame.module.css .k_<id>): ghouls dig and fling snow, retainers sweep,
// Γιαννάκης pops out of a manhole and drags snow under, Tremere circles flare,
// the Christmas Box rattles and bursts, Άδμητος's cameras pan, ΑΑΔΕ stamps.
// Every kind shows one figure per owned copy, up to SHOW_MAX, ghouls innermost,
// then the ladder outward. Rings and figure size are picked so the whole crowd
// fits: few helpers = big figures on two rings, everything owned = small
// figures on four or five. If even the smallest size can't hold them all,
// every kind is trimmed evenly (never below one). Memoised on the owned
// counts, so the counter's 100 ms tick doesn't re-render it. Pure CSS animation.
const SHOW_MAX = 10;
const BALL_R = 0.23; // the ball is 42% of the stage, plus a little air
const SIZES = [0.11, 0.095, 0.082, 0.07, 0.062]; // figure size as a share of the stage
function ringsFor(f) {
  const out = [];
  for (let r = 0.5 - f / 2 - 0.005; r - f / 2 >= BALL_R; r -= f * 1.02) out.unshift({ r, cap: Math.floor((2 * Math.PI * r) / (f * 1.08)) });
  return out;
}
function layout(want) {
  for (const f of SIZES) {
    const rings = ringsFor(f);
    if (want.reduce((t, [, n]) => t + n, 0) <= rings.reduce((t, x) => t + x.cap, 0)) return { f, rings, want };
  }
  const f = SIZES[SIZES.length - 1];
  const rings = ringsFor(f);
  const room = rings.reduce((t, x) => t + x.cap, 0);
  let k = SHOW_MAX;
  while (k > 1 && want.reduce((t, [, n]) => t + Math.min(n, k), 0) > room) k -= 1;
  return { f, rings, want: want.map(([id, n]) => [id, Math.min(n, k)]) };
}
const WORK_SECS = {
  ghoul: 1.3, thinblood: 0.9, warrens: 2.2, chantry: 2.6, rabble: 0.55, fleet: 1.7, elysium: 2.4,
  metro: 2.0, kotes: 0.6, kallikantzaroi: 0.5, rumors: 1.5, alter: 1.8, nekropoli: 2.3, triandria: 2.8, bloodhunt: 0.7, sun: 4,
  akindynos: 1.6, ministry: 2.4, logistis: 1.2, kronos: 2.6, mages: 2.2, kassifoni: 2.5, therian: 0.7,
  hades: 2.3, grigorios: 2.6, vasileios: 1.9, sanatorio: 2.8,
};

// counts: "id:n,id:n" in the server's ladder order (by id, never by position:
// new helpers get inserted mid-ladder).
const Orbit = memo(function Orbit({ counts, flurry }) {
  const owned = counts.split(',').map((x) => x.split(':')).map(([id, n]) => [id, Math.min(SHOW_MAX, Number(n) || 0)]).filter(([, n]) => n > 0);
  const { f, rings, want } = layout(owned);
  const queue = want.flatMap(([id, n]) => Array.from({ length: n }, () => id));
  let at = 0;
  return (
    <div className={css.orbit} aria-hidden="true">
      {Array.from({ length: flurry }, (_, i) => (
        <span key={`f${i}`} className={css.flurry} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${-((i * 0.53) % 3)}s`, animationDuration: `${2.4 + ((i * 0.31) % 1.6)}s` }} />
      ))}
      {rings.map((ring, ri) => {
        const items = queue.slice(at, at + ring.cap);
        at += items.length;
        if (!items.length) return null;
        return (
          <div key={ri} className={css.ring} style={{ animationDuration: `${Math.round(ring.r * 360)}s`, animationDirection: ri % 2 ? 'reverse' : 'normal' }}>
            {items.map((id, i) => (
              <span
                key={`${id}${i}`}
                className={`${css.orbiter} ${css[`k_${id}`] || ''}`}
                style={{ '--a': `${(360 / items.length) * i}deg`, '--r': ring.r, '--size': `calc(var(--s) * ${f})`, '--dur': `${WORK_SECS[id] || 2}s` }}
              >
                {/* golden-ratio offsets: a crowd that works out of step */}
                <span className={css.work} style={{ animationDelay: `${-(((i * 0.618) % 1) * (WORK_SECS[id] || 2)).toFixed(2)}s` }}><HelperIcon id={id} /></span>
              </span>
            ))}
          </div>
        );
      })}
    </div>
  );
});

const LIVE_ICON = { storm: 'storm', golden_rain: 'star', goblins: 'pest_control' };

const STRIKE_TIME = new Intl.DateTimeFormat('el-GR', { weekday: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Athens' });

// The Helpers' strike: join the union (dues, kept until it is over), watch it grow toward the pay
// tiers, then take the dues back plus the union's share. Server rules: services/snowGame.js.
function StrikeCard({ strike: k, run, setGs, onToast, practice }) {
  const act = (path, ok) => run(async () => {
    try {
      const { data } = await api.post(path);
      setGs(data);
      onToast(typeof ok === 'function' ? ok(data) : ok);
    } catch (e) { onToast(formatApiError(e, 'Not now.')); }
  });
  const pct = (x) => `${Math.round(x * 100)}%`;
  const title = k.phase === 'open' ? `Απεργία των Helpers: ${STRIKE_TIME.format(new Date(k.from_ms))}, για το Ηλύσιο του Κίωνα Φραγκαή` : k.phase === 'on' ? 'ΑΠΕΡΓΙΑ! Οι Helpers είναι στο Ηλύσιο του Κίωνα Φραγκαή' : 'Η απεργία τελείωσε';
  return (
    <div className={`${css.paper} ${css.goal}`}>
      <div className={css.goalHead}>
        <span className="material-symbols-outlined">{k.phase === 'on' ? 'front_hand' : 'groups'}</span>
        <b>{title}</b>
        <small>{k.phase === 'over' ? 'ταμείο' : `${k.members} / ${k.players} μέλη`}</small>
      </div>
      {k.phase !== 'over' && (
        <>
          <div className={css.goalBar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(k.share * 100)}><i style={{ width: `${Math.min(100, k.share * 100)}%` }} /></div>
          <small>
            Το Σωματείο έχει {pct(k.share)} των παικτών. {k.tiers.map((t) => `${pct(t.share)} μέλη: η απεργία πληρώνει ${pct(t.pay)}`).join(' · ')}.
            {' '}Τώρα πληρώνει {pct(k.pay)} της παραγωγής. Κλικ και κάλαντα δουλεύουν κανονικά.
          </small>
        </>
      )}
      {k.phase === 'open' && !k.joined && !practice && (
        <button type="button" className={css.bigBtn} onClick={() => act('/snow/strike/join', 'Γράφτηκες στο Σωματείο!')} disabled={k.dues < k.dues_min}>
          Γράψου μέλος: συνδρομή {fmtSnow(k.dues)} snow ({pct(k.dues_pct)})
        </button>
      )}
      {k.joined && k.phase !== 'over' && <small>Είσαι μέλος. Η συνδρομή σου ({fmtSnow(k.paid)} snow) γυρίζει πίσω μετά την απεργία, με πρόσθετο {pct(k.share)}.</small>}
      {k.phase === 'over' && k.joined && !k.claimed && (
        <button type="button" className={css.bigBtn} onClick={() => act('/snow/strike/claim', (d) => `Το ταμείο πλήρωσε! +${fmtSnow(d.reward)} snow`)}>
          Πάρε το ταμείο: +{fmtSnow(k.refund)} snow
        </button>
      )}
    </div>
  );
}

// The city goal: everyone's snow since it started; when it is reached each player claims a share once.
function GoalCard({ goal, run, setGs, setGoal, onToast, practice }) {
  const pct = Math.min(100, (goal.progress / goal.target) * 100);
  const over = !goal.done && Date.now() > goal.until_ms;
  const claim = () => run(async () => {
    try {
      const { data } = await api.post('/snow/goal/claim');
      setGs(data);
      setGoal((g) => g && { ...g, claimed: true });
      onToast(`Η πόλη τα κατάφερε! +${fmtSnow(data.reward)} snow`);
    } catch (e) { onToast(formatApiError(e, 'Not yet.')); }
  });
  return (
    <div className={`${css.paper} ${css.goal}`}>
      <div className={css.goalHead}>
        <span className="material-symbols-outlined">flag</span>
        <b>{goal.title}</b>
        <small>{over ? 'time is up' : goal.done ? 'done!' : `${Math.max(1, Math.ceil((goal.until_ms - Date.now()) / 3600e3))} h left`}</small>
      </div>
      <div className={css.goalBar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}><i style={{ width: `${pct}%` }} /></div>
      <small>{fmtSnow(goal.progress)} / {fmtSnow(goal.target)} snow, all of Athens together. Reward: {goal.reward_min} minutes of your helpers' work.</small>
      {goal.done && !goal.claimed && !practice && <button type="button" className={css.bigBtn} onClick={claim}>Take your share</button>}
    </div>
  );
}

function SetRow({ icon, on, onChange, title, note }) {
  return (
    <label className={css.setRow}>
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span className="material-symbols-outlined">{icon}</span>
      <span>{title}<small>{note}</small></span>
    </label>
  );
}

// Player settings behind the cog: device toggles (sound, sweeper) and the
// server-side gossip opt-out.
function Settings({ gs, setGs, run, onToast, sound, onToggleSound, autoOn, onToggleAuto }) {
  const gossip = (on) => run(async () => {
    try {
      const { data } = await api.post('/snow/settings', { no_gossip: !on });
      setGs(data);
      onToast(on ? 'You might turn up in the gossip again.' : 'Your name stays out of the gossip.');
    } catch (err) { onToast(formatApiError(err, 'Could not save that.')); }
  });
  return (
    <>
      <SetRow icon={sound ? 'volume_up' : 'volume_off'} on={sound} onChange={onToggleSound} title="Sound" note="Clicks, jingles and the Beast. This device only." />
      {onToggleAuto && (
        <SetRow icon="auto_fix_high" on={autoOn} onChange={onToggleAuto} title="Δημοτική Υπηρεσία Καθαριότητας" note="Your helpers clear the snow pile on the site. This device only." />
      )}
      {!gs.practice && (
        <SetRow icon="campaign" on={!gs.no_gossip} onChange={gossip} title="Put me in the news bar gossip" note="Made-up jokes about players. Real moments and the board still show your name." />
      )}
    </>
  );
}

function Shell({ dialogRef, onClose, advent, onAdvent, settings, children }) {
  const [menu, setMenu] = useState(false);
  return (
    <div className={`${css.backdrop} no-print`} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={dialogRef} tabIndex={-1} className={css.window} role="dialog" aria-modal="true" aria-label="Snowed-in Athens, the snow game">
        <header className={css.top}>
          <h2>Snowed-in Athens</h2>
          {advent && (
            <button type="button" className={`${css.iconBtn} ${css.present}`} onClick={onAdvent} title="Advent calendar: today's present">
              <span className="material-symbols-outlined">redeem</span>
            </button>
          )}
          <div className={css.setWrap}>
            <button type="button" className={`${css.iconBtn} ${menu ? css.iconOn : ''}`} onClick={() => setMenu((m) => !m)} aria-expanded={menu} aria-label="Settings" title="Settings">
              <span className="material-symbols-outlined">settings</span>
            </button>
            {menu && <div className={css.setMenu} role="group" aria-label="Settings">{settings}</div>}
          </div>
          <button type="button" className={css.iconBtn} onClick={onClose} aria-label="Close" title="Close">
            <span className="material-symbols-outlined">close</span>
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}
