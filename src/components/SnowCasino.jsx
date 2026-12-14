// Mike's Casino (Πάρνηθα): the snow game's gambling hall, shown only on the
// casino days (Admin > Snow / the admin Calendar). Opening it takes over the
// whole screen: its own fonts, felt and brass, and Handro Giovanni dealing
// (pre-rendered 3D clips in public/casino/, rendered from the Parnitha 1937
// model: X:\Vampire Game\vampire-game\extras\mikes_casino). Players bet the
// snow they hold, no cap; the server throws everything (routes/snow.js
// /api/snow/casino, services/snowCasino.js) and the net moves total snow both ways.
import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import api, { formatApiError } from '../core/api';
import { fmtSnow } from './snowArt';
import { sfx } from './snowSynth';
import { symlogo, symlogoWhite } from '../data/clans';
import css from '../styles/SnowCasino.module.css';

const SnowPoker = lazy(() => import('./SnowPoker'));

// the site's own symbols: the clan marks (src/assets/clans) and the discipline diamonds (public/img/disciplines)
const CLAN = { brujah: 'Brujah', toreador: 'Toreador', ventrue: 'Ventrue', nosferatu: 'Nosferatu', malkavian: 'Malkavian', tremere: 'Tremere', lasombra: 'Lasombra', hecata: 'Hecata', gangrel: 'Gangrel' };
const symSrc = (id, light) => (CLAN[id]
  ? (light ? symlogoWhite : symlogo)(CLAN[id])
  : `/img/disciplines/${id === 'sorcery' ? 'Blood-Sorcery' : id[0].toUpperCase() + id.slice(1)}-rombo.webp`);
const Sym = ({ id, light, className }) => <img src={symSrc(id, light)} alt="" draggable="false" className={className || css.symImg} />;
const fmtRate = (n) => (n < 100 ? (Math.round(n * 10) / 10).toLocaleString('en-US') : fmtSnow(n));
const GAMES = [
  { id: 'slots', name: 'Κουλοχέρηδες', icon: 'casino', how: 'Τράβα τον μοχλό. Τρία ίδια σύμβολα στη χρυσή γραμμή πληρώνουν. Το ειδικό σύμβολο πληρώνει ακόμα και μόνο του.' },
  { id: 'roulette', name: 'Ρουλέτα', icon: 'trip_origin', how: 'Ρίξε μάρκες όπου θέλεις, όσες θέλεις: αριθμός x36, χρώμα, μονά/ζυγά, μισά x2, δωδεκάδα ή στήλη x3. Το ρυθμιστικό ορίζει την αξία κάθε μάρκας. Μία μπίλια για όλες.' },
  { id: 'blackjack', name: 'Blackjack', icon: 'playing_cards', how: 'Φτάσε πιο κοντά στο 21 από τον Handro χωρίς να το ξεπεράσεις. Ο Άσσος μετράει 1 ή 11, οι φιγούρες 10. Blackjack πληρώνει 3:2.' },
  { id: 'wheel', name: 'Ο Τροχός', icon: 'track_changes', how: 'Ο Handro γυρνάει τον Τροχό της Πάρνηθας (κανονικά δουλειά της Κασσιφώνης). Όπου σταματήσει ο δείκτης, τόσο πολλαπλασιάζεται το ποντάρισμα: από τίποτα μέχρι x5.' },
  { id: 'poker', name: 'Πόκερ', icon: 'style', how: 'Texas Hold\'em με άλλους παίκτες. Κάθισε σε ένα τραπέζι με όσο χιόνι θέλεις, ο Handro μοιράζει. Το καλύτερο πεντάφυλλο παίρνει το pot. Όταν σηκωθείς, οι μάρκες σου γυρίζουν στο χιόνι.' },
];
const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const WHEEL_ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const OUTSIDE = [
  ['red', 'Κόκκινο', 'x2'], ['black', 'Μαύρο', 'x2'], ['odd', 'Μονά', 'x2'], ['even', 'Ζυγά', 'x2'], ['low', '1-18', 'x2'], ['high', '19-36', 'x2'],
  ['dozen1', '1-12', 'x3'], ['dozen2', '13-24', 'x3'], ['dozen3', '25-36', 'x3'], ['col1', '1, 4, 7…', 'x3'], ['col2', '2, 5, 8…', 'x3'], ['col3', '3, 6, 9…', 'x3'],
];
const spotName = (k) => (typeof k === 'number' ? String(k) : OUTSIDE.find((o) => o[0] === k)?.[1] || k);
const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

// Handro's clips (public/casino/handro_<clip>.webp, rendered by extras/mikes_casino/render_dealer.gd)
// and how long each plays before his idle loop returns. He has his wine at the
// slots only ("g_" clips); at the other tables both hands work the felt.
const CLIP_MS = { talk: 2500, tip: 2000, pay: 2400, rake: 2400, shuffle: 3600, deal: 2800, roulette: 3000, wheel: 3600, g_talk: 2500, g_offer: 3000, g_toast: 3600, g_drink: 3750 };
const WINE = { idle: 'g_idle', talk: 'g_talk', tip: 'g_offer', win: 'g_offer', big: 'g_offer', spin: 'g_toast' };
const FELT = { idle: 'idle', talk: 'talk', tip: 'tip', win: 'pay', big: 'tip', spin: 'talk' };
const clipOf = (game, role) => (role === 'lose'
  ? (game === 'slots' ? pick(['g_drink', 'g_toast']) : 'rake')
  : (game === 'slots' ? WINE : FELT)[role] || role);
const GAME_CLIPS = {
  slots: ['g_talk', 'g_offer', 'g_toast', 'g_drink'], roulette: ['talk', 'tip', 'pay', 'rake', 'roulette'],
  blackjack: ['talk', 'tip', 'pay', 'rake', 'shuffle', 'deal'], wheel: ['talk', 'tip', 'pay', 'rake', 'wheel'], poker: ['talk', 'tip', 'pay', 'rake', 'deal', 'shuffle'],
};
const SAY = {
  hello: ['Καλώς ήρθες στην Πάρνηθα. Το σπίτι σε περίμενε.', 'Κάθισε. Οι νεκροί δεν ποντάρουν, εσύ όμως μπορείς.', 'Handro Giovanni, στην υπηρεσία σου. Και του Mike.'],
  birthday: ['Απόψε γιορτάζει ο Mike. Εμείς απλώς εισπράττουμε.', 'Χρόνια πολλά στον Mike. Το δώρο του; Το χιόνι σου.'],
  spin: ['Rien ne va plus.', 'Τα στοιχήματα έκλεισαν.', 'Ας δούμε τι λένε οι νεκροί.', 'Κράτα την ανάσα σου. Αν έχεις.'],
  deal: ['Οι κάρτες δεν λένε ψέματα. Εγώ ναι.', 'Μία για σένα, μία για το σπίτι.', 'Προσεκτικά. Η τράπουλα θυμάται.'],
  win: ['Η τύχη σου χαμογελά. Προς το παρόν.', 'Πάρε τα κέρδη σου. Θα τα ξαναδούμε.', 'Μπράβο. Το σπίτι θα το θυμάται.', 'Κέρδος. Μην το συνηθίζεις.'],
  big: ['Ακόμα και οι Giovanni χειροκροτούν, μία φορά τον αιώνα.', 'Αυτό... δεν ήταν στο σχέδιο.', 'Βγάζω το καπέλο. Μεταφορικά.'],
  lose: ['Στην υγειά σου.', 'Το σπίτι ευχαριστεί.', 'Ο Mike θα το εκτιμήσει.', 'Το χιόνι σου είναι σε καλά χέρια. Στα δικά μου.'],
  push: ['Ισοπαλία. Κανείς δεν πεθαίνει απόψε.'],
  hot: ['Τρίτη νίκη στη σειρά. Αρχίζω να μετράω τις κάρτες σου.', 'Η Πάρνηθα σε συμπαθεί απόψε. Ύποπτο.', 'Κι άλλη; Θα ζητήσω να δω τα μανίκια σου.'],
  cold: ['Η τύχη γυρίζει. Κάποια στιγμή. Μάλλον.', 'Το χιόνι ξαναπέφτει. Οι απώλειες μένουν.', 'Ένα ποτήρι ακόμα; Κερνάει το σπίτι. Το χιόνι όχι.'],
  allIn: ['Όλα μέσα; Τώρα μιλάμε σοβαρά.', 'Όλο το χιόνι σε μία ρίψη. Ο Mike θα το λατρέψει.', 'Θάρρος ή απελπισία; Στο τραπέζι δεν έχει διαφορά.'],
  blackjack: ['Blackjack. Το σπίτι υποκλίνεται.', 'Άσσος και φιγούρα. Ποιος σου έμαθε αυτό το κόλπο;'],
  bust: ['Πάνω από 21. Η απληστία έχει αριθμό.', 'Σκάσατε. Συμβαίνει και στους καλύτερους.'],
  zero: ['Μηδέν. Η Πάρνηθα κρατάει τα πάντα.', 'Το πράσινο. Το αγαπημένο χρώμα του σπιτιού.'],
  idle: ['Στην Πάρνηθα το σπίτι δεν κοιμάται ποτέ. Ούτε εγώ.', 'Το 1937 έχασα ένα παλάτι σε αυτό το τραπέζι. Το ξαναπήρα το 1938.', 'Οι Giovanni δεν τζογάρουν. Επενδύουν.', 'Το ποτήρι; Κρασί. Βεβαίως.', 'Το χιόνι σου πέφτει όσο κάθεσαι εδώ. Το ξέρω, το μετράω.', 'Ποντάρεις ή θαυμάζεις το καπέλο μου;', 'Ο Mike έχει γιορτή κι εγώ δουλεύω. Οικογενειακή παράδοση.'],
  wheel: ['Κανονικά αυτό το κάνει η Κασσιφώνη. Απόψε έχει ρεπό. Τυχερή.', 'Η Κασσιφώνη τον γυρνάει με ένα χαμόγελο. Εγώ με μια κατάρα.', 'Αν ρωτήσει η Κασσιφώνη, τον γύρισα καλύτερα από εκείνη.', 'Της Κασσιφώνης τη χειροκροτούν. Εμένα απλώς με κοιτάνε.', 'Croupier, τράπεζα, και τώρα και τροχός. Η Κασσιφώνη πληρώνεται περισσότερο.'],
  shuffle: ['Ανακατεύω. Τίμια. Σχεδόν.', 'Μια καινούργια τράπουλα για καινούργια λάθη.', 'Κάθισε. Η τράπουλα ζεσταίνεται.'],
  poke: ['Τα χέρια μου είναι ασφαλισμένα. Το ποτήρι επίσης.', 'Ναι;', 'Παράπονα στον Mike. Έχει γιορτή, θα συγχωρέσει.', 'Ο croupier δεν δέχεται φιλοδωρήματα. Δέχεται χιόνι.', 'Μη με κοιτάς έτσι. Το καπέλο είναι της δουλειάς.'],
};
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const FONT_ID = 'casino-font';
function loadCasinoFont() {
  if (document.getElementById(FONT_ID)) return;
  const l = document.createElement('link');
  l.id = FONT_ID;
  l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=GFS+Didot&family=Ysabeau:wght@400;600;800&family=Tilt+Neon&display=swap';
  document.head.appendChild(l);
}

// Bets run from the minimum to everything you hold on a log scale, so the
// slider is as useful at a thousand snow as at a quadrillion.
const SLIDER_MAX = 1000;
const toSlider = (bet, min, max) => (max <= min ? SLIDER_MAX : Math.round((Math.log(bet / min) / Math.log(max / min)) * SLIDER_MAX));
const fromSlider = (t, min, max) => (max <= min ? min : Math.floor(min * (max / min) ** (t / SLIDER_MAX)));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function Card({ c, hidden, i = 0 }) {
  const suit = Math.floor(c / 13);
  return (
    <span className={`${css.card} ${hidden ? css.cardDown : ''}`} style={{ animationDelay: `${i * 0.12}s` }}>
      <span className={`${css.cardFace} ${suit === 1 || suit === 2 ? css.cardRed : ''}`}>
        <b>{RANKS[c % 13]}</b><i>{SUITS[suit]}</i><b className={css.cardFlip}>{RANKS[c % 13]}</b>
      </span>
      <span className={css.cardBack} />
    </span>
  );
}

// Handro's clips crossfade: the new one waits, invisible, until it has a frame,
// fades in over the old (which keeps moving underneath), then the old goes.
function DealerClip({ clip }) {
  const [layers, setLayers] = useState([clip]);
  const [ready, setReady] = useState(clip.n);
  useEffect(() => { setLayers((l) => (l[l.length - 1].n === clip.n ? l : [...l.slice(-1), clip])); }, [clip]);
  return layers.map((l, i) => {
    const top = i === layers.length - 1;
    return (
      <img key={l.n} src={l.src} alt={top ? 'Handro Giovanni, the croupier' : ''}
        className={top && ready !== l.n && layers.length > 1 ? css.clipIn : ''}
        onLoad={top ? () => setReady(l.n) : undefined}
        onTransitionEnd={top ? () => setLayers([l]) : undefined} />
    );
  });
}

export default function SnowCasino({ gs, live: liveBal = gs.balance, setGs, run, sound, onLeave }) {
  const [game, setGame] = useState('slots');
  const [tables, setTables] = useState(null);
  const [bet, setBet] = useState(100);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState(null); // { game, net, payout, stake }
  const [clip, setClip] = useState({ name: 'idle', src: '/casino/handro_g_idle.webp', n: 0 });
  const [line, setLine] = useState('');
  const [machine, setMachine] = useState('clans');
  const [reels, setReels] = useState(null); // { strips: [[id...] x3], key }
  const [chips, setChips] = useState({}); // roulette: spot -> snow on it ('17', 'red', ...)
  const [chipLog, setChipLog] = useState([]); // spots in the order chips went down, for undo
  const [wheelTurn, setWheelTurn] = useState(0);
  const [ball, setBall] = useState(null);
  const [luckTurn, setLuckTurn] = useState(0);
  const [ballLive, setBallLive] = useState(false); // the ball is round the rim: from the moment he lets go
  const [dealt, setDealt] = useState(null);
  const clipTimer = useRef(null);
  const clipBlobs = useRef({}); // clip -> Promise<Blob|null>, fetched once, when a table first needs it
  const clipUrl = useRef(null);
  const actN = useRef(0);
  const gameRef = useRef('slots');
  gameRef.current = game;
  const busyRef = useRef(false);
  const streak = useRef(0); // +n wins in a row, -n losses

  const c = gs.casino || {};
  const minBet = c.min_bet || 10;
  const have = Math.floor(liveBal); // the snow keeps falling while you play: bets read the live count
  const maxBet = Math.max(minBet, have);
  const amount = Math.min(bet, maxBet);
  const onTable = Object.values(chips).reduce((t, v) => t + v, 0);
  const betOk = amount >= minBet && amount <= have;

  const blobOf = (n) => {
    if (!clipBlobs.current[n]) clipBlobs.current[n] = fetch(`/casino/handro_${n}.webp`).then((r) => (r.ok ? r.blob() : null)).catch(() => null);
    return clipBlobs.current[n];
  };
  const idleSrc = (g) => `/casino/handro_${clipOf(g, 'idle')}.webp`; // the idles loop forever: one URL is fine
  // Handro does `role` (talk, tip, win, big, lose, spin) or a named clip (deal, shuffle,
  // roulette, wheel, pay, rake), and says `words`. Resolves with the moment the clip starts,
  // so the table can time itself to his hand. Browsers share one animation
  // timeline per image URL, so every showing gets its own object URL of the blob.
  const act = useCallback((role, words) => {
    if (words != null) setLine(words);
    if (role == null) return Promise.resolve(performance.now());
    const g = gameRef.current;
    const name = clipOf(g, role);
    const n = ++actN.current;
    return blobOf(name).then((blob) => {
      if (n !== actN.current) return performance.now(); // something newer took over
      clearTimeout(clipTimer.current);
      const old = clipUrl.current;
      if (old) setTimeout(() => URL.revokeObjectURL(old), 2000); // still showing while the next fades in
      clipUrl.current = blob ? URL.createObjectURL(blob) : null;
      setClip((c0) => ({ name: clipUrl.current ? name : 'idle', src: clipUrl.current || idleSrc(g), n: c0.n + 1 }));
      if (CLIP_MS[name]) clipTimer.current = setTimeout(() => setClip((c0) => ({ name: 'idle', src: idleSrc(gameRef.current), n: c0.n + 1 })), CLIP_MS[name]);
      return performance.now();
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- reads the game through gameRef

  useEffect(() => {
    loadCasinoFont();
    let alive = true;
    api.get('/snow/casino').then(({ data }) => { if (alive) setTables(data); }).catch(() => {});
    act('tip', pick(c.birthday ? SAY.birthday : SAY.hello)); // a raised glass to say hello
    const onKey = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onLeave(); } };
    window.addEventListener('keydown', onKey, true);
    return () => {
      alive = false; clearTimeout(clipTimer.current); window.removeEventListener('keydown', onKey, true);
      if (clipUrl.current) URL.revokeObjectURL(clipUrl.current);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, on entering

  // left alone for a while, he talks (each new line resets the wait)
  useEffect(() => {
    const t = setTimeout(() => { if (!busyRef.current) act(Math.random() < 0.3 ? 'tip' : 'talk', pick(SAY.idle)); }, 32000);
    return () => clearTimeout(t);
  }, [line, act]);

  // a new table: fetch its clips, swap his idle (wine at the slots only), and a riffle at the card tables
  useEffect(() => {
    for (const n of GAME_CLIPS[game] || []) blobOf(n);
    setClip((c0) => (c0.name === 'idle' ? { ...c0, src: idleSrc(game), n: c0.n + 1 } : c0));
    if (game === 'blackjack' && !c.bj) act('shuffle', pick(SAY.shuffle));
  }, [game]); // eslint-disable-line react-hooks/exhaustive-deps -- on switching tables

  // switching tables: Handro walks to his side of the new table (View Transitions, where the browser has them)
  const pickGame = (id) => {
    const go = () => { setGame(id); setLast(null); };
    const flip = (id === 'roulette') !== (game === 'roulette');
    if (flip && document.startViewTransition && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.startViewTransition(() => flushSync(go));
    } else go();
  };

  const onlyHand = !c.open && !!c.bj; // the casino closed mid-hand: finish it
  useEffect(() => { if (onlyHand) setGame('blackjack'); }, [onlyHand]);

  // after the table's animation: show the result and let Handro react
  const settle = (p) => {
    if (!p?.stake) return;
    setLast({ game: p.game, net: p.net, payout: p.payout, stake: p.stake, bets: p.bets });
    const st = streak.current;
    streak.current = p.net > 0 ? Math.max(0, st) + 1 : p.net < 0 ? Math.min(0, st) - 1 : st;
    const bjx = p.game === 'blackjack' && p.hand;
    if (p.net > 0) {
      const big = p.payout >= p.stake * 10;
      if (big) act('big', pick(SAY.big));
      else act('win', pick(bjx && p.x === 2.5 ? SAY.blackjack : streak.current >= 3 ? SAY.hot : SAY.win));
      sfx(big ? 'jingle' : 'chime', sound);
    } else if (p.net < 0) {
      const say = bjx && p.hand.pv > 21 ? SAY.bust : p.game === 'roulette' && p.n === 0 ? SAY.zero : streak.current <= -3 ? SAY.cold : SAY.lose;
      act('lose', pick(say));
    } else act('talk', pick(SAY.push));
  };

  // move is what Handro does; anim(p, at) runs the table's animation and
  // resolves when it is over. at(ms) waits until ms into his clip, so the ball
  // leaves when his hand lets go, whenever the server answered.
  const play = (body, anim, move = 'talk', words = move === 'deal' ? SAY.deal : move === 'wheel' ? SAY.wheel : SAY.spin) => run(async () => {
    setBusy(true);
    busyRef.current = true;
    setLast(null);
    const started = act(move, pick(words));
    try {
      const { data } = await api.post('/snow/casino', body);
      const p = data.played;
      const t0 = await started;
      const at = (ms) => wait(Math.max(0, t0 + ms - performance.now()));
      if (anim) await anim(p, at);
      setGs(data);
      settle(p);
    } catch (e) {
      if (e?.response?.data?.helpers) setGs(e.response.data);
      act('talk', formatApiError(e, 'Ο Handro κοιτάει αλλού. Ξαναδοκίμασε.')); // the snow toast sits under the casino: he says it
    } finally { setBusy(false); busyRef.current = false; setBallLive(false); }
  });

  const spinSlots = () => play({ game: 'slots', machine, bet: amount }, async (p) => {
    const syms = tables.slots[machine].syms.map((s) => s.id);
    setReels({ strips: p.reels.map((end, i) => [...Array.from({ length: 14 + i * 5 }, () => pick(syms)), end]), key: Date.now() });
    await wait(2300);
  }, 'spin');
  // chips: every tap puts one chip of the slider's value on that spot
  const placeChip = (key) => {
    if (busy) return;
    if (onTable + amount > have) { act('talk', 'Δεν έχεις τόσο χιόνι για άλλη μάρκα.'); return; }
    setChips((m) => ({ ...m, [key]: (m[key] || 0) + amount }));
    setChipLog((l) => [...l, [key, amount]]);
    setBall(null);
    sfx('chip', sound);
  };
  const undoChip = () => {
    const lastChip = chipLog[chipLog.length - 1];
    if (!lastChip) return;
    const [key, v] = lastChip;
    setChips((m) => { const n = { ...m, [key]: m[key] - v }; if (n[key] <= 0) delete n[key]; return n; });
    setChipLog((l) => l.slice(0, -1));
  };
  const clearChips = () => { setChips({}); setChipLog([]); };
  const spinRoulette = () => play({
    game: 'roulette', bets: Object.entries(chips).map(([k, v]) => ({ pick: /^\d+$/.test(k) ? Number(k) : k, bet: v })),
  }, async (p, at) => {
    const seg = 360 / 37;
    setBall(null);
    // he spins the rotor first (0.5 s in), then sends the ball round as his left hand lets go (1.8 s)
    await at(500);
    setWheelTurn((t) => t - (t % 360) + 360 * 6 - WHEEL_ORDER.indexOf(p.n) * seg);
    await at(1800);
    setBallLive(true);
    await at(4700);
    setBallLive(false);
    setBall(p.n);
  }, 'roulette');
  const spinWheel = () => play({ game: 'wheel', bet: amount }, async (p, at) => {
    const seg = 360 / tables.wheel.length;
    await at(1000); // his hand hauls the peg down
    setLuckTurn((t) => t - (t % 360) + 360 * 5 + (360 - (p.i * seg + seg / 2)));
    await wait(3300);
  }, 'wheel');
  const bj = (action) => play(action === 'deal' ? { game: 'blackjack', action, bet: amount } : { game: 'blackjack', action }, async (p, at) => {
    if (action !== 'stand') await at(1350); // the cards show once his card lands on the felt
    setDealt(p?.hand || null);
    if (p?.hand) await wait(900); // the hand is over: a beat before he reacts
  }, action === 'stand' ? 'talk' : 'deal');
  const allIn = () => { setBet(maxBet); if (!busy) act('talk', pick(SAY.allIn)); };
  const poke = () => { if (!busy) act(Math.random() < 0.25 ? 'tip' : 'talk', pick(SAY.poke)); };

  const g = GAMES.find((x) => x.id === game);
  const hand = c.bj || dealt;
  const live = !!c.bj;
  const lockBet = live && game === 'blackjack'; // the stake is on the table until the hand ends
  const result = last && last.game === game && (
    <div className={`${css.result} ${last.net > 0 ? css.win : last.net < 0 ? css.lose : css.push}`} role="status">
      {last.net > 0 ? <>ΚΕΡΔΙΣΕΣ <b>+{fmtSnow(last.net)}</b></> : last.net < 0 ? <>Το σπίτι κερδίζει <b>-{fmtSnow(-last.net)}</b></> : <>Ισοπαλία</>}
      {last.bets?.some((x) => x.x > 0) && (
        <small className={css.winners}>
          {last.bets.filter((x) => x.x > 0).map((x) => <span key={x.pick}>{spotName(x.pick)} x{x.x}: +{fmtSnow(x.bet * x.x)}</span>)}
        </small>
      )}
    </div>
  );

  // a portal: the snow window animates with transforms, which would trap a fixed layer inside it
  return createPortal(
    <div className={css.hall} role="dialog" aria-modal="true" aria-label="Mike's Casino">
      <div className={css.lights} aria-hidden="true" />
      <header className={css.top}>
        <button type="button" className={css.back} onClick={onLeave}>
          <span className="material-symbols-outlined">arrow_back</span><span>Πίσω στο χιόνι</span>
        </button>
        <div className={css.sign}>
          <span className={css.neon}>Mike&apos;s Casino</span>
          <small>Πάρνηθα<span> · 1.000 μέτρα πάνω από την Αθήνα</span></small>
        </div>
        <div className={css.purse} title="Το χιόνι που κρατάς: συνεχίζει να πέφτει όσο παίζεις">
          <span className="material-symbols-outlined">ac_unit</span>
          <b>{fmtSnow(liveBal)}</b>
          <small>+{fmtRate(gs.per_sec)}/s</small>
        </div>
      </header>
      {c.birthday && <p className={css.birthday}>Χρόνια πολλά, Mike!</p>}

      <div className={`${css.floor} ${game === 'roulette' ? css.floorFlip : ''}`}>
        <aside className={css.dealer}>
          <button type="button" className={css.dealerArt} onClick={poke} aria-label="Μίλα στον Handro">
            <DealerClip clip={clip} />
          </button>
          {line && <p className={css.bubble} key={line}>{line}</p>}
          <small className={css.dealerName}>Handro Giovanni · croupier</small>
        </aside>

        <main className={css.main}>
          <nav className={css.games} role="tablist">
            {GAMES.map((x) => (
              <button key={x.id} type="button" role="tab" aria-selected={game === x.id} className={game === x.id ? css.on : ''}
                disabled={busy || (onlyHand && x.id !== 'blackjack')} onClick={() => pickGame(x.id)}>
                <span className="material-symbols-outlined">{x.icon}</span>{x.name}
              </button>
            ))}
          </nav>
          <p className={css.how}><span className="material-symbols-outlined">help</span>{g.how}</p>

          <section className={css.table}>
            {game === 'slots' && tables && (
              <>
                <div className={css.machines}>
                  {Object.entries(tables.slots).map(([id, m]) => (
                    <button key={id} type="button" disabled={busy} className={machine === id ? css.on : ''} onClick={() => { setMachine(id); setReels(null); }}>{m.name}</button>
                  ))}
                </div>
                <div className={css.slot}>
                  <div className={css.slotTop}>{tables.slots[machine].name}</div>
                  <div className={css.reels}>
                    {[0, 1, 2].map((i) => {
                      const strip = reels?.strips[i] || [tables.slots[machine].syms[i * 2].id];
                      return (
                        <div key={i} className={css.reel}>
                          <div key={reels?.key || 0} className={css.strip} style={{ '--n': strip.length - 1, '--d': `${1.2 + i * 0.45}s` }}>
                            {strip.map((id, k) => (
                              <span key={k} className={css.sym}>
                                <Sym id={id} />
                                <small>{tables.slots[machine].syms.find((s) => s.id === id)?.name.split(' ')[0]}</small>
                              </span>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                    <span className={`${css.payline} ${last?.game === 'slots' && last.net > 0 ? css.paylineWin : ''}`} />
                  </div>
                  <button type="button" className={`${css.lever} ${busy ? css.leverPulled : ''}`} disabled={busy || !betOk} onClick={spinSlots} aria-label="Pull the lever">
                    <span />
                  </button>
                </div>
                <Paytable m={tables.slots[machine]} />
              </>
            )}

            {game === 'roulette' && (
              <>
                <div className={css.rouletteWrap}>
                  <svg viewBox="-110 -110 220 220" className={css.roulette} style={{ transform: `rotate(${wheelTurn}deg)` }} aria-hidden="true">
                    <circle r="108" fill="#4a2a12" stroke="#d4af37" strokeWidth="3" />
                    {WHEEL_ORDER.map((n, i) => {
                      const s = (2 * Math.PI) / 37; const a0 = i * s - Math.PI / 2 - s / 2; const a1 = a0 + s; const mid = a0 + s / 2;
                      const fill = n === 0 ? '#1f7a3f' : RED.has(n) ? '#b3122e' : '#141414';
                      return (
                        <g key={n}>
                          <path d={`M${60 * Math.cos(a0)} ${60 * Math.sin(a0)} L${98 * Math.cos(a0)} ${98 * Math.sin(a0)} A98 98 0 0 1 ${98 * Math.cos(a1)} ${98 * Math.sin(a1)} L${60 * Math.cos(a1)} ${60 * Math.sin(a1)} A60 60 0 0 0 ${60 * Math.cos(a0)} ${60 * Math.sin(a0)} Z`} fill={fill} stroke="#d4af37" strokeWidth="0.6" />
                          <text x={88 * Math.cos(mid)} y={88 * Math.sin(mid)} fill="#fff" fontSize="8" textAnchor="middle" dominantBaseline="middle" transform={`rotate(${(mid * 180) / Math.PI + 90} ${88 * Math.cos(mid)} ${88 * Math.sin(mid)})`}>{n}</text>
                        </g>
                      );
                    })}
                    <circle r="58" fill="#5b3416" stroke="#d4af37" strokeWidth="2" />
                    <circle r="18" fill="#d4af37" />
                    {[0, 1, 2, 3].map((k) => <rect key={k} x="-3" y="-48" width="6" height="34" rx="3" fill="#d4af37" transform={`rotate(${k * 90})`} />)}
                  </svg>
                  <span className={`${css.ball} ${ballLive ? css.ballSpin : ''}`} aria-hidden="true" />
                  {ball != null && <span className={`${css.landed} ${ball === 0 ? css.green : RED.has(ball) ? css.red : css.black}`}>{ball}</span>}
                </div>
                <div className={css.board}>
                  {Array.from({ length: 37 }, (_, n) => (
                    <button key={n} type="button" disabled={busy} aria-label={`${n}${chips[n] ? `, ${fmtSnow(chips[n])} on it` : ''}`}
                      className={`${css.num} ${n === 0 ? `${css.green} ${css.zero}` : RED.has(n) ? css.red : css.black} ${chips[n] ? css.picked : ''} ${ball === n ? css.hit : ''}`}
                      onClick={() => placeChip(String(n))}>
                      {n}{chips[n] ? <i className={css.chipOn}>{fmtSnow(chips[n])}</i> : null}
                    </button>
                  ))}
                </div>
                <div className={css.outside}>
                  {OUTSIDE.map(([id, label, x]) => (
                    <button key={id} type="button" disabled={busy}
                      className={`${chips[id] ? css.picked : ''} ${id === 'red' ? css.red : id === 'black' ? css.black : ''} ${ball != null && last?.bets?.some((b) => b.pick === id && b.x > 0) ? css.hit : ''}`}
                      onClick={() => placeChip(id)}>
                      {label} <small>{x}</small>{chips[id] ? <i className={css.chipOn}>{fmtSnow(chips[id])}</i> : null}
                    </button>
                  ))}
                </div>
                <div className={css.tableBar}>
                  <span>Στο τραπέζι: <b>{fmtSnow(onTable)}</b>{onTable ? ` σε ${Object.keys(chips).length} θέσεις` : ''}</span>
                  <button type="button" disabled={busy || !chipLog.length} onClick={undoChip}><span className="material-symbols-outlined">undo</span>Αναίρεση</button>
                  <button type="button" disabled={busy || !onTable} onClick={clearChips}><span className="material-symbols-outlined">delete_sweep</span>Καθάρισμα</button>
                </div>
              </>
            )}

            {game === 'blackjack' && (
              <div className={css.bjTable}>
                <div className={css.hand}>
                  <b>Handro{hand && !live && hand.dv ? ` · ${hand.dv}` : ''}</b>
                  <div className={css.cards}>
                    {hand ? <>{hand.d.map((x, i) => <Card key={`d${i}`} c={x} i={i} />)}{live && <Card c={0} hidden i={1} />}</> : <span className={css.empty}>Άδειο τραπέζι</span>}
                  </div>
                </div>
                <div className={css.feltText}>BLACKJACK PAYS 3 TO 2 · HANDRO STANDS ON 17</div>
                <div className={css.hand}>
                  <b>Εσύ{hand ? ` · ${hand.pv}` : ''}{hand?.dbl ? ' (διπλό)' : ''}</b>
                  <div className={css.cards}>{hand ? hand.p.map((x, i) => <Card key={`p${i}`} c={x} i={i} />) : <span className={css.empty}>Βάλε ποντάρισμα και μοίρασε</span>}</div>
                </div>
              </div>
            )}

            {game === 'wheel' && tables && (
              <div className={css.wheelWrap}>
                <span className={css.pointer} aria-hidden="true" />
                <svg viewBox="-100 -100 200 200" className={css.wheel} style={{ transform: `rotate(${luckTurn}deg)` }} aria-hidden="true">
                  {tables.wheel.map((x, i) => {
                    const seg = (2 * Math.PI) / tables.wheel.length;
                    const a0 = i * seg - Math.PI / 2; const a1 = a0 + seg; const mid = (a0 + a1) / 2;
                    const fill = x === 0 ? '#2b1d2f' : x >= 5 ? '#d4af37' : x >= 3 ? '#b3122e' : x >= 2 ? '#7a1424' : '#14532d';
                    return (
                      <g key={i}>
                        <path d={`M0 0 L${95 * Math.cos(a0)} ${95 * Math.sin(a0)} A95 95 0 0 1 ${95 * Math.cos(a1)} ${95 * Math.sin(a1)} Z`} fill={fill} stroke="#d4af37" strokeWidth="0.8" />
                        <text x={72 * Math.cos(mid)} y={72 * Math.sin(mid)} fill={x >= 5 ? '#140d1c' : '#fff7d6'} fontSize="10" fontWeight="700" textAnchor="middle" dominantBaseline="middle" transform={`rotate(${(mid * 180) / Math.PI + 90} ${72 * Math.cos(mid)} ${72 * Math.sin(mid)})`}>{x ? `x${x}` : '·'}</text>
                      </g>
                    );
                  })}
                  {Array.from({ length: tables.wheel.length }, (_, i) => {
                    const a = (i / tables.wheel.length) * 2 * Math.PI;
                    return <circle key={`l${i}`} cx={97 * Math.cos(a)} cy={97 * Math.sin(a)} r="2.2" className={css.bulb} style={{ animationDelay: `${(i % 4) * 0.2}s` }} />;
                  })}
                  <circle r="16" fill="#d4af37" stroke="#140d1c" strokeWidth="3" />
                </svg>
              </div>
            )}

            {game === 'poker' && (
              <Suspense fallback={<p className={css.note}>...</p>}>
                <SnowPoker gs={gs} setGs={setGs} live={liveBal} act={act} sound={sound} Card={Card} />
              </Suspense>
            )}
            {result}
            <p className={css.tableFine}>Τα κέρδη ανεβάζουν το συνολικό σου χιόνι στον πίνακα, οι απώλειες το κατεβάζουν.</p>
          </section>

          {game !== 'poker' && <footer className={css.betBar}>
            <div className={css.betRow}>
              <label htmlFor="casino-bet">{game === 'roulette' ? 'Αξία μάρκας' : 'Ποντάρισμα'}</label>
              <b className={css.betAmount}>{fmtSnow(amount)}</b>
              <small>από {fmtSnow(liveBal)}</small>
            </div>
            <input id="casino-bet" type="range" min={0} max={SLIDER_MAX} step={1} className={css.slider}
              value={toSlider(amount, minBet, maxBet)} onChange={(e) => setBet(fromSlider(Number(e.target.value), minBet, maxBet))}
              aria-valuetext={`${fmtSnow(amount)} snow`} disabled={busy || lockBet} />
            <div className={css.chips}>
              <button type="button" disabled={busy || lockBet} onClick={() => setBet(minBet)}>Min</button>
              <button type="button" disabled={busy || lockBet} onClick={() => setBet(Math.max(minBet, Math.floor(amount / 2)))}>½</button>
              <button type="button" disabled={busy || lockBet} onClick={() => setBet(Math.min(maxBet, amount * 2))}>x2</button>
              <button type="button" disabled={busy || lockBet} onClick={() => setBet(Math.max(minBet, Math.floor(have * 0.1)))}>10%</button>
              <button type="button" disabled={busy || lockBet} className={css.allIn} onClick={allIn}>Όλα μέσα</button>
            </div>
            {!betOk && !lockBet && <small className={css.warn}>{have < minBet ? `Χρειάζεσαι τουλάχιστον ${minBet} χιόνι.` : 'Δεν έχεις τόσο χιόνι.'}</small>}
            <div className={css.go}>
              {game === 'slots' && <button type="button" disabled={busy || !betOk || !tables} onClick={spinSlots}>Τράβα τον μοχλό</button>}
              {game === 'roulette' && (
                <button type="button" disabled={busy || !onTable || onTable > have} onClick={spinRoulette}>
                  {onTable ? `Rien ne va plus · ${fmtSnow(onTable)}` : 'Ρίξε μάρκες στο τραπέζι'}
                </button>
              )}
              {game === 'wheel' && <button type="button" disabled={busy || !betOk || !tables} onClick={spinWheel}>Γύρνα τον τροχό</button>}
              {game === 'blackjack' && (live ? (
                <>
                  <button type="button" disabled={busy} onClick={() => bj('hit')}>Κάρτα</button>
                  <button type="button" disabled={busy} onClick={() => bj('stand')}>Μένω</button>
                  {c.bj.p.length === 2 && <button type="button" disabled={busy || c.bj.bet > have} onClick={() => bj('double')}>Διπλό</button>}
                </>
              ) : <button type="button" disabled={busy || !betOk || !c.open} onClick={() => bj('deal')}>Μοίρασε</button>)}
            </div>
            <p className={css.fine}>
              {c.net ? <>Μέχρι τώρα: <b className={c.net > 0 ? css.winText : css.loseText}>{c.net > 0 ? '+' : '-'}{fmtSnow(Math.abs(c.net))}</b></> : null}
            </p>
          </footer>}
        </main>
      </div>
    </div>,
    document.body,
  );
}

function Paytable({ m }) {
  const sp = m.syms.find((x) => x.id === m.special);
  const three = (id) => [0, 1, 2].map((k) => <Sym key={k} id={id} light className={css.payImg} />);
  return (
    <div className={css.pays}>
      {[...m.syms].sort((a, b) => b.x3 - a.x3).map((x) => (
        <span key={x.id} className={x.id === m.special ? css.paySpecial : ''}>{three(x.id)}<b>x{x.x3}</b></span>
      ))}
      <span className={css.paySpecial}>{three(sp.id).slice(0, 2)} οπουδήποτε <b>x{m.two}</b></span>
      <span className={css.paySpecial}>{three(sp.id).slice(0, 1)} οπουδήποτε <b>x{m.one}</b></span>
      {m.group && <span>3 ίδιου είδους (Physical / Mental / Social) <b>x{m.group}</b></span>}
    </div>
  );
}
