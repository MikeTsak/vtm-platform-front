// Mike's Casino (Πάρνηθα): the snow game's gambling hall, open only on the
// casino days (Admin > Snow / the admin Calendar), first of all on 15/12, Mike's
// birthday (the birthday dressing shows that day only, c.birthday). Opening it
// takes over the whole screen: its own fonts, the hall behind (pre-rendered in
// Blender), Handro Giovanni dealing (pre-rendered 3D clips) and the tables'
// props (the roulette wheel, the Wheel, the slot cabinet, the chips), all in
// public/casino/, made in X:\Vampire Game\vampire-game\extras\mikes_casino
// (README there). Players bet the snow they hold, no cap; the server throws
// everything (routes/snow.js /api/snow/casino, services/snowCasino.js) and the
// net moves total snow both ways. "The house" is η μπάνκα, never το σπίτι.
import React, { forwardRef, lazy, Suspense, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import api, { formatApiError } from '../core/api';
import { fmtSnow } from './snowArt';
import { sfx } from './snowSynth';
import { DEFAULT_VOLUME, playCasinoMusic } from './casinoMusic';
import { symlogo, symlogoWhite } from '../data/clans';
import css from '../styles/SnowCasino.module.css';

const SnowPoker = lazy(() => import('./SnowPoker'));
const SnowBlackjackTables = lazy(() => import('./SnowBlackjackTables'));
const A = '/casino/';

// the site's own symbols: the clan marks (src/assets/clans) and the discipline diamonds (public/img/disciplines)
const CLAN = { brujah: 'Brujah', toreador: 'Toreador', ventrue: 'Ventrue', nosferatu: 'Nosferatu', malkavian: 'Malkavian', tremere: 'Tremere', lasombra: 'Lasombra', hecata: 'Hecata', gangrel: 'Gangrel' };
const symSrc = (id, light) => (CLAN[id]
  ? (light ? symlogoWhite : symlogo)(CLAN[id])
  : `/img/disciplines/${id === 'sorcery' ? 'Blood-Sorcery' : id[0].toUpperCase() + id.slice(1)}-rombo.webp`);
const Sym = ({ id, light, className }) => <img src={symSrc(id, light)} alt="" draggable="false" className={className || css.symImg} />;
const fmtRate = (n) => (n < 100 ? (Math.round(n * 10) / 10).toLocaleString('en-US') : fmtSnow(n));
const FINE = 'Τα κέρδη ανεβάζουν το συνολικό σου χιόνι στον πίνακα, οι απώλειες το κατεβάζουν.';
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// the casino's own type, loaded on entering: Noto Serif Display (headings), Bona Nova SC
// (labels), Commissioner (text), Advent Pro (the birthday neon), all with Greek;
// Monoton for the Latin sign only
function loadCasinoFont() {
  if (document.getElementById('casino-font')) return;
  const l = document.createElement('link');
  l.id = 'casino-font';
  l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Noto+Serif+Display:ital,wght@0,400;0,700;1,400&family=Bona+Nova+SC:wght@400;700&family=Commissioner:wght@400;600;800&family=Advent+Pro:wght@300;500&family=Monoton&display=swap';
  document.head.appendChild(l);
}

const GAMES = [
  { id: 'slots', name: 'Κουλοχέρης', icon: 'casino', how: 'Τρία ίδια στη χρυσή γραμμή πληρώνουν. Το σύμβολο του Πρίγκιπα και το Blood Sorcery πληρώνουν και μόνα τους.' },
  { id: 'roulette', name: 'Ρουλέτα', icon: 'trip_origin', how: 'Ένα τραπέζι για όλους: διάλεξε μάρκα, άγγιξε το τραπέζι και πάτα «Βάλε τα στοιχήματα» πριν κλείσει ο χρόνος. Μία μπίλια για όλους.' },
  { id: 'blackjack', name: 'Blackjack', icon: 'playing_cards', how: 'Πιο κοντά στο 21 από την μπάνκα, χωρίς να το περάσεις. Blackjack πληρώνει 3 προς 2.' },
  { id: 'wheel', name: 'Ο Τροχός', icon: 'track_changes', how: 'Ένας γύρος: όπου σταματήσει ο δείκτης, τόσο πολλαπλασιάζεται το ποντάρισμα, από τίποτα μέχρι x5.' },
  { id: 'poker', name: 'Πόκερ', icon: 'style', how: 'Texas Hold\'em με άλλους παίκτες. Ο Handro μοιράζει, η μπάνκα δεν παίζει: παίζετε μεταξύ σας.' },
];
const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const WHEEL_ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const OUTSIDE = {
  red: 'Κόκκινο', black: 'Μαύρο', odd: 'Μονά', even: 'Ζυγά', low: '1-18', high: '19-36',
  dozen1: '1η δωδεκάδα', dozen2: '2η δωδεκάδα', dozen3: '3η δωδεκάδα', col1: '1η στήλη', col2: '2η στήλη', col3: '3η στήλη',
};
// one colour per player at the roulette (by character id, the same on every screen)
const PALETTE = ['#4fc3f7', '#ffb74d', '#ba68c8', '#81c784', '#f06292', '#fff176', '#4db6ac', '#a1887f', '#90a4ae', '#e57373'];
const hue = (id) => PALETTE[Math.abs(Number(id) || 0) % PALETTE.length];
const colorOf = (n) => (n === 0 ? 'πράσινο' : RED.has(n) ? 'κόκκινο' : 'μαύρο');
// a bet's name: 17, 17/20, Τριάδα 13-14-15, Καρέ 1-2-4-5, Εξάδα 1-6, Κόκκινο
function spotName(k) {
  if (typeof k === 'number' || /^\d+$/.test(k)) return String(k);
  if (OUTSIDE[k]) return OUTSIDE[k];
  const ns = k.split('-');
  return ns.length === 2 ? `${ns[0]}/${ns[1]}` : ns.length === 3 ? `Τριάδα ${ns.join('-')}` : ns.length === 4 ? `Καρέ ${ns.join('-')}` : `Εξάδα ${ns[0]}-${ns[5]}`;
}
// every inside bet the server takes (services/snowCasino.js INSIDE), where it sits on
// the board: x across the three columns (0..3), y down the zero row and the twelve (0..13)
const INSIDE = (() => {
  const out = [];
  const add = (ns, x, y) => out.push({ key: ns.join('-'), x, y });
  for (let n = 1; n <= 36; n++) {
    const c = (n - 1) % 3;
    const r = Math.ceil(n / 3);
    if (c < 2) add([n, n + 1], c + 1, r + 0.5);
    if (n <= 33) add([n, n + 3], c + 0.5, r + 1);
    if (c < 2 && n <= 32) add([n, n + 1, n + 3, n + 4], c + 1, r + 1);
    if (c === 0) add([n, n + 1, n + 2], 0, r + 0.5);
    if (c === 0 && n <= 31) add([n, n + 1, n + 2, n + 3, n + 4, n + 5], 0, r + 1);
  }
  for (let c = 0; c < 3; c++) add([0, c + 1], c + 0.5, 1);
  add([0, 1, 2], 1, 1);
  add([0, 2, 3], 2, 1);
  add([0, 1, 2, 3], 0, 1);
  return out;
})();

// Chips: the 1-2.5-5 series; the rack shows six of them, scaled to what you hold.
const DENOMS = [];
for (let e = 1; e <= 20; e++) for (const m of [1, 2.5, 5]) DENOMS.push(m * 10 ** e);
function rackFor(min, have) {
  let hi = DENOMS.findIndex((d) => d > Math.max(min, have / 3)) - 1;
  if (hi === -2) hi = DENOMS.length - 1;
  hi = Math.max(0, hi);
  let lo = Math.max(0, DENOMS.findIndex((d) => d >= min));
  lo = Math.max(lo, hi - 5);
  return DENOMS.slice(lo, Math.max(lo, hi) + 1);
}
const SHORT = [[1e18, 'Qi'], [1e15, 'Qa'], [1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
function short(n) {
  for (const [v, s] of SHORT) if (n >= v) return `${+(n / v).toFixed(n / v < 10 ? 1 : 0)}${s}`;
  return String(Math.floor(n));
}
// the chip that best shows an amount on the felt: its colour by size within the rack
const chipColor = (v, rack) => {
  let k = 0;
  rack.forEach((d, i) => { if (v >= d) k = i; });
  return k;
};
function Chip({ k, label, className, style }) {
  return (
    <i className={`${css.chip} ${className || ''}`} style={{ backgroundPosition: `${k * 20}% 0`, ...style }}>
      {label != null && <b className={k === 0 || k === 5 ? css.chipInk : ''}>{label}</b>}
    </i>
  );
}

// ── Handro: what he does and says
// Each moment is a clip; at the slots he sits with his wine (g_ clips), at the
// other tables he works the felt. Named clips (deal, shuffle, roulette...) pass through.
const FELT = {
  idle: 'idle', talk: 'talk', hello: 'tip', win: 'pay', big: ['clap', 'laugh', 'tip'], lose: 'rake', push: 'shrug', bust: 'wag',
  hot: 'wag', cold: 'shrug', bets: 'point', allIn: 'laugh', poke: ['talk', 'tip', 'point', 'wag', 'laugh'],
};
const WINE = {
  idle: 'g_idle', talk: 'g_talk', hello: 'g_offer', win: 'g_offer', big: 'g_toast', lose: ['g_drink', 'g_toast'], push: 'g_talk', bust: 'g_drink',
  hot: 'g_toast', cold: 'g_drink', bets: 'g_talk', allIn: 'g_toast', poke: ['g_talk', 'g_offer'],
};
const clipOf = (game, role) => {
  const v = (game === 'slots' ? WINE : FELT)[role] ?? role;
  return Array.isArray(v) ? pick(v) : v;
};
const GAME_CLIPS = {
  slots: ['g_talk', 'g_offer', 'g_toast', 'g_drink'],
  roulette: ['talk', 'tip', 'pay', 'rake', 'roulette', 'point', 'shrug', 'clap'],
  blackjack: ['talk', 'tip', 'pay', 'rake', 'shuffle', 'deal', 'deal1', 'shrug', 'wag', 'Blackjack. Αυτό θα το πω στον ξάδελφό μου τον Francis, στην Αίγυπτο.'],
  wheel: ['talk', 'tip', 'pay', 'rake', 'wheel', 'shrug', 'clap'],
  poker: ['talk', 'tip', 'pay', 'rake', 'deal', 'deal1', 'shuffle'],
};
// left alone, he gets bored: a 7 s loop, sometimes with a word
const BORED = [
  ['b_drum', 'Ένα, δύο, τρία. Η υπομονή είναι αρετή.'], ['b_watch', 'Τέτοια ώρα κιόλας. Η νύχτα πάντως είναι ακόμα νέα.'], ['b_chips', 'Οι μάρκες δεν ανακατεύονται μόνες τους.'],
  ['b_oblivion', 'Μη φοβάσαι. Τα μάτια μου το κάνουν αυτό καμιά φορά.'], ['b_yawn', 'Συγγνώμη. Η βάρδια μου κρατάει αιώνες.'], ['b_card', 'Μια μικρή επίδειξη. Δωρεάν, για απόψε.'], ['b_card', 'Μια μικρή επίδειξη. Αυτή τη φορά, με τα μανίκια γυρισμένα.'], ['b_watch', 'Έχω δει νύχτες να περνούν ώρες. Αυτή είναι μία από αυτές.'],
];
const SAY = {
  hello: ['Καλώς ήρθες στην Πάρνηθα. Η μπάνκα σε περίμενε.', 'Κάθισε. Οι νεκροί δεν ποντάρουν, εσύ όμως μπορείς.', 'Handro Giovanni, στην υπηρεσία σου. Και της μπάνκας.', 'Καλησπέρα, τέκνον. Κάθισε, η μπάνκα έχει υπομονή.', 'Εδώ τα χρέη εξοφλούνται άμεσα. Σε χιόνι, ευτυχώς.', 'Δεύτερη Παράδοση: σέβεσαι το domain του άλλου. Το τραπέζι είναι δικό μου domain.'],
  birthday: ['Απόψε γιορτάζει ο Mike. Εμείς απλώς εισπράττουμε.', 'Χρόνια πολλά στον Mike. Το δώρο του; Το χιόνι σου.', 'Για τα γενέθλια του Mike άνοιξα το καζίνο. Και την τράπουλα. Και τον τροχό.', 'Ο Mike έχει γενέθλια και η μπάνκα κερνάει. Τίποτα, αλλά με στυλ.'],
  bday: ['Ένα κερί για κάθε χρόνο του Mike. Η τούρτα θα πάρει φωτιά.', 'Το δώρο μου στον Mike; Δουλεύω τα γενέθλιά του. Κάθε χρόνο.', 'Ο Mike σβήνει κεριά, εγώ σβήνω ελπίδες. Γιορτινά.', 'Μια πρόποση για τον Mike. Με ό,τι πίνει ο καθένας.', 'Αν κερδίσεις απόψε, πες ότι ήταν δώρο του Mike.'],
  spin: ['Rien ne va plus.', 'Τα στοιχήματα έκλεισαν.', 'Ας δούμε τι λένε οι νεκροί.', 'Κράτα την ανάσα σου. Αν έχεις.'],
  bets: ['Faites vos jeux. Ρίξε μάρκες όπου θέλεις.', 'Αριθμοί, χρώματα, γωνίες. Η μπάνκα δέχεται τα πάντα.', 'Το τραπέζι είναι ανοιχτό. Οι μάρκες σου όχι ακόμα.', 'Το γοργόν και χάριν έχει, αλλά όποιος βιάζεται σκοντάφτει. Ποντάρισε με την ησυχία σου.', 'Μην βιάζεσαι. Η μπάνκα έχει όλη τη νύχτα. Εσύ, ίσως όχι.', 'Οι μάρκες στο τραπέζι. Οι σκέψεις όπου θέλεις.'],
  deal: ['Οι κάρτες δεν λένε ψέματα. Εγώ ναι.', 'Μία για σένα, μία για την μπάνκα.', 'Προσεκτικά. Η τράπουλα θυμάται.', 'Μοιράζω. Ό,τι δεις, το είδα πρώτος.', 'Δύο κάρτες και μια συμφωνία: δεν κλαίμε.'],
  hit: ['Άλλη μία.', 'Κάρτα.', 'Τολμηρό.', 'Ας δούμε.'],
  double: ['Διπλό. Μία κάρτα, όχι παραπάνω.', 'Διπλάσιο ρίσκο. Μου αρέσει.'],
  split: ['Δύο χέρια. Διπλός μπελάς.', 'Χωρίζουμε. Σαν τις φατρίες.'],
  stand: ['Μένεις. Σειρά της μπάνκας.', 'Εντάξει. Τα φύλλα μου, λοιπόν.'],
  insure: ['Άσσος στην μπάνκα. Θέλεις ασφάλεια;'],
  win: ['Η τύχη σου χαμογελά. Προς το παρόν.', 'Πάρε τα κέρδη σου. Θα τα ξαναδούμε.', 'Μπράβο. Η μπάνκα θα το θυμάται.', 'Κέρδος. Μην το συνηθίζεις.', 'Η μπάνκα πληρώνει πάντα τα χρέη της. Και τις χάρες της, αν τις θυμάται.', 'Κέρδος καθαρό. Κρύψε το από την ΑΑΔΕ.', 'Πάρε τα. Είναι δάνειο που δεν θα ζητήσω ακόμα.'],
  big: ['Ακόμα και οι Giovanni χειροκροτούν, μία φορά τον αιώνα.', 'Αυτό... δεν ήταν στο σχέδιο.', 'Βγάζω το καπέλο. Μεταφορικά.', 'Η μπάνκα θα το ερευνήσει αυτό.', 'Η μπάνκα σου χρωστάει μια Μείζονα Χάρη. Μην την ξοδέψεις όλη μαζί.', 'Θα ζητήσω να ξαναμετρηθεί η τράπουλα. Και ο χρόνος.'],
  lose: ['Στην υγειά σου.', 'Η μπάνκα ευχαριστεί.', 'Ο Mike θα το εκτιμήσει.', 'Το χιόνι σου είναι σε καλά χέρια. Στα δικά μου.', 'Η μπάνκα κερδίζει πάντα. Σχεδόν.', 'Σημείωσα μια trivial boon υπέρ της μπάνκας. Δεν χρειάζεται να ενημερώσεις την Harpy.', 'Μην το πάρεις προσωπικά. Η μπάνκα δεν παίρνει τίποτα προσωπικά, μόνο χιόνι.', 'Σε ενημερώνω ευγενικά: αυτό ήταν δικό μου πια.', 'Δεν είναι απαραίτητο να με ευχαριστήσεις. Το χιόνι το έκανε ήδη.'],
  push: ['Ισοπαλία. Κανείς δεν πεθαίνει απόψε.', 'Ούτε εσύ, ούτε η μπάνκα. Βαρετό.', 'Ισοπαλία. Σαν διπλωματία: κανείς δεν είναι ευχαριστημένος.', 'Ούτε νίκη, ούτε ήττα. Σαν την πολιτική της Αθήνας.'],
  hot: ['Τρίτη νίκη στη σειρά. Αρχίζω να μετράω τις κάρτες σου.', 'Η Πάρνηθα σε συμπαθεί απόψε. Ύποπτο.', 'Κι άλλη; Θα ζητήσω να δω τα μανίκια σου.', 'Τρεις νίκες. Έφερες πρόβατο στον ώμο σου; Κάποιος σε ευνοεί.', 'Αρχίζω να υποψιάζομαι ότι έχεις φίλους στη μπάνκα.'],
  cold: ['Η τύχη γυρίζει. Κάποια στιγμή. Μάλλον.', 'Το χιόνι ξαναπέφτει. Οι απώλειες μένουν.', 'Ένα ποτήρι ακόμα; Κερνάει η μπάνκα. Το χιόνι όχι.', 'Κάτσε, πιες κάτι. Η τύχη δεν τρέχει, περπατάει.', 'Οι νεκροί έχουν υπομονή. Η τύχη σου, ακόμα όχι.'],
  allIn: ['Όλα μέσα; Τώρα μιλάμε σοβαρά.', 'Όλο το χιόνι σε μία ρίψη. Ο Mike θα το λατρέψει.', 'Θάρρος ή απελπισία; Στο τραπέζι δεν έχει διαφορά.', 'Όλα μέσα; Τα ίδια έλεγε κι ένας Lasombra. Δεν τον ξαναείδαμε.', 'Όλο το χιόνι. Ο Αλέξανδρος, το τέκνο μου, θα έλεγε να το ξανασκεφτείς. Εγώ λέω: καλή τύχη.'],
  blackjack: ['Blackjack. Η μπάνκα υποκλίνεται.', 'Άσσος και φιγούρα. Ποιος σου έμαθε αυτό το κόλπο;'],
  dealerBj: ['Blackjack της μπάνκας. Λυπάμαι. Όχι πολύ.', 'Blackjack της μπάνκας. Έκανα αποποίηση ευθυνών εκ των προτέρων.'],
  bust: ['Πάνω από 21. Η απληστία έχει αριθμό.', 'Κάηκες. Συμβαίνει και στους καλύτερους.', 'Πάνω από 21. Η βιασύνη κοστίζει, τέκνον.', 'Κάηκες. Σαν το δείπνο που ξέχασα στη φωτιά.'],
  zero: ['Μηδέν. Η Πάρνηθα κρατάει τα πάντα.', 'Το πράσινο. Το αγαπημένο χρώμα της μπάνκας.', 'Μηδέν. Το πράσινο κερδίζει ξανά. Δεν είναι προσωπικό.', 'Μηδέν. Η μπάνκα μόλις είπε ευχαριστώ.'],
  idle: ['Στην Πάρνηθα η μπάνκα δεν κοιμάται ποτέ. Ούτε εγώ.', 'Κάποτε έχασα ένα παλάτι σε αυτό το τραπέζι. Το ξαναπήρα την επόμενη νύχτα.', 'Οι Giovanni δεν τζογάρουν. Επενδύουν.', 'Το χιόνι σου πέφτει όσο κάθεσαι εδώ. Το ξέρω, το μετράω.', 'Ποντάρεις ή θαυμάζεις το γείσο μου;', 'Οι κανόνες είναι στο κουμπί «Κανόνες». Εγώ τους ξέρω απ\' έξω.', 'Την τελευταία φορά που βιάστηκα, το πλοίο μου βρέθηκε σε άλλο λιμάνι.', 'Ο ξάδελφός μου ο Francis με περιμένει στην Αίγυπτο. Η μπάνκα όμως περιμένει εσένα.', 'Μέτρησα τα πνεύματα του Σανατορίου ένα ένα. Τα ποντάρισμά σου τα μετράω πιο εύκολα.', 'Η κόρη μου ρωτάει αν έχω κανονικό επάγγελμα. Της απάντησα: μπάνκα.', 'Στο Μαυροβούνιο οι χειμερινές νύχτες είναι ήσυχες. Εδώ έχει και κίνηση.'],
  slotsIdle: ['Το ποτήρι; Κρασί. Βεβαίως.', 'Οι κουλοχέρηδες δεν χρειάζονται croupier. Εγώ χρειάζομαι το ποτήρι.', 'Τράβα τον μοχλό. Εγώ θα πιω στην υγειά σου, ό,τι κι αν βγει.', 'Το κρασί; Ποιότητας. Δεν αγοράστηκε στον κάτω δρόμο της κοιλάδας.', 'Τράβα τον μοχλό. Δεν βιάζομαι τόσο.'],
  wheel: ['Κανονικά αυτό το κάνει η Κασσιφώνη. Απόψε έχει ρεπό. Τυχερή.', 'Η Κασσιφώνη τον γυρνάει με ένα χαμόγελο. Εγώ με μια κατάρα.', 'Αν ρωτήσει η Κασσιφώνη, τον γύρισα καλύτερα από εκείνη.', 'Croupier, μπάνκα, και τώρα και τροχός. Η Κασσιφώνη πληρώνεται περισσότερο.'],
  shuffle: ['Ανακατεύω. Τίμια. Σχεδόν.', 'Μια καινούργια τράπουλα για καινούργια λάθη.', 'Κάθισε. Η τράπουλα ζεσταίνεται.', 'Ανακατεύω όπως μαγειρεύω: με υπομονή, και χωρίς να βιάζομαι.', 'Η τράπουλα ζεσταίνεται. Η φωτιά είναι ήδη αναμμένη.'],
  poke: ['Τα χέρια μου είναι ασφαλισμένα. Το ποτήρι επίσης.', 'Ναι;', 'Παράπονα στον Mike. Έχει γενέθλια, θα συγχωρέσει.', 'Ο croupier δεν δέχεται φιλοδωρήματα. Δέχεται χιόνι.', 'Μη με κοιτάς έτσι. Το γείσο είναι της δουλειάς.', 'Με ενοχλείς ή ποντάρεις;', 'Ναι, τέκνον;', 'Δεν είμαι μεσολαβητής. Είμαι croupier.', 'Αν θες χάρη, δήλωσέ την. Αν θες χιόνι, ποντάρισε.', 'Άφησέ με. Έχω υποχρέωση στην Αίγυπτο.'],
};

// ── the rules, one sheet per table
const pct = (x) => `${(Math.round(x * 1000) / 10).toLocaleString('el-GR')}%`;
function Rules({ game, tables, onClose }) {
  const wheelRules = () => {
    const n = tables.wheel.length;
    const counts = {};
    tables.wheel.forEach((x) => { counts[x] = (counts[x] || 0) + 1; });
    const ev = tables.wheel.reduce((t, x) => t + x, 0) / n;
    return (
      <>
        <p>Βάζεις ποντάρισμα και ο Handro τραβάει τον Τροχό της Πάρνηθας (κανονικά δουλειά της Κασσιφώνης). Όπου σταματήσει ο δείκτης στην κορυφή, τόσο πολλαπλασιάζεται το ποντάρισμά σου.</p>
        <table className={css.payTable}>
          <thead><tr><th>Θέση</th><th>Στον τροχό</th><th>Παίρνεις</th></tr></thead>
          <tbody>
            {Object.keys(counts).map(Number).sort((a, b) => b - a).map((x) => (
              <tr key={x}><td>{x ? `x${x.toLocaleString('el-GR')}` : 'Κενό'}</td><td>{counts[x]} από {n}</td><td>{x ? `${x.toLocaleString('el-GR')} φορές το ποντάρισμα` : 'τίποτα'}</td></tr>
            ))}
          </tbody>
        </table>
        <p className={css.ruleNote}>Κατά μέσο όρο ο Τροχός επιστρέφει {pct(ev)} όσων ποντάρονται. Είναι το πιο απλό παιχνίδι του καζίνο, και το πιο ακριβό.</p>
      </>
    );
  };
  const T = {
    slots: tables && (
      <>
        <p>Διάλεξε μηχανή, βάλε ποντάρισμα και τράβα τον μοχλό. Οι τρεις τροχοί σταματούν και μετράει μόνο η χρυσή γραμμή στη μέση.</p>
        {Object.entries(tables.slots).map(([id, m]) => {
          const sp = m.syms.find((x) => x.id === m.special);
          return (
            <div key={id} className={css.ruleBlock}>
              <h4>{m.name}</h4>
              <table className={css.payTable}>
                <tbody>
                  {[...m.syms].sort((a, b) => b.x3 - a.x3).map((x) => (
                    <tr key={x.id}><td><span className={css.three}><Sym id={x.id} light /><Sym id={x.id} light /><Sym id={x.id} light /></span> {x.name}</td><td>x{x.x3}</td></tr>
                  ))}
                  <tr><td>Δύο {sp.name} οπουδήποτε στη γραμμή</td><td>x{m.two}</td></tr>
                  <tr><td>Ένα {sp.name} οπουδήποτε στη γραμμή</td><td>x{m.one}</td></tr>
                  {m.group && <tr><td>Τρεις Πειθαρχίες του ίδιου είδους (Σωματικές, Νοητικές ή Κοινωνικές)</td><td>x{m.group}</td></tr>}
                </tbody>
              </table>
            </div>
          );
        })}
        <p className={css.ruleNote}>Το «x» είναι όσα παίρνεις πίσω μαζί με το ποντάρισμα: x2 σε 100 σημαίνει 200 στο χέρι, 100 καθαρό κέρδος. Οι μηχανές επιστρέφουν κατά μέσο όρο περίπου 97% όσων ποντάρονται.</p>
      </>
    ),
    roulette: (
      <>
        <p>Ευρωπαϊκή ρουλέτα, ένα μηδέν. Διάλεξε την αξία της μάρκας από τη θήκη και άγγιξε το τραπέζι: κάθε άγγιγμα αφήνει μία μάρκα. Βάλε όσες θέλεις, όπου θέλεις. Πάτα «Βάλε τα στοιχήματα» και οι μάρκες μπαίνουν στο κοινό τραπέζι, όπου τις βλέπουν όλοι. Ο πρώτος που ποντάρει ανοίγει τον γύρο: έχετε 30 δευτερόλεπτα. Μετά ο Handro ρίχνει μία μπίλια για όλους και πληρώνει κάθε στοίχημα που κέρδισε.</p>
        <table className={css.payTable}>
          <thead><tr><th>Στοίχημα</th><th>Πού ακουμπάς</th><th>Πληρώνει</th></tr></thead>
          <tbody>
            <tr><td>Ένας αριθμός</td><td>πάνω στον αριθμό</td><td>x36</td></tr>
            <tr><td>Δύο γειτονικοί (σεβάλ)</td><td>στη γραμμή ανάμεσά τους</td><td>x18</td></tr>
            <tr><td>Τριάδα: μια σειρά, ή 0-1-2 και 0-2-3</td><td>στην αριστερή άκρη της σειράς</td><td>x12</td></tr>
            <tr><td>Καρέ: τέσσερις αριθμοί, και 0-1-2-3</td><td>στη γωνία όπου ακουμπούν</td><td>x9</td></tr>
            <tr><td>Εξάδα: δύο σειρές</td><td>στην αριστερή άκρη, ανάμεσα στις σειρές</td><td>x6</td></tr>
            <tr><td>Δωδεκάδα ή στήλη (2:1)</td><td>αριστερά και κάτω</td><td>x3</td></tr>
            <tr><td>Κόκκινο / Μαύρο, Μονά / Ζυγά, 1-18 / 19-36</td><td>δεξιά</td><td>x2</td></tr>
          </tbody>
        </table>
        <p className={css.ruleNote}>Το μηδέν δεν είναι ούτε κόκκινο ούτε μαύρο, ούτε μονό ούτε ζυγό: όταν βγει, χάνουν όλα τα εξωτερικά στοιχήματα. Γι&apos; αυτό η μπάνκα κρατάει κατά μέσο όρο 2,7% από κάθε στοίχημα. Το «x» είναι όσα παίρνεις πίσω μαζί με τη μάρκα.</p>
      </>
    ),
    blackjack: (
      <>
        <p>Παίζεις ένα χέρι απέναντι στην μπάνκα. Οι αριθμοί μετράνε όσο γράφουν, οι φιγούρες 10, ο Άσσος 1 ή 11. Στόχος: πιο κοντά στο 21 από τον Handro, χωρίς να το ξεπεράσεις.</p>
        <ul className={css.ruleList}>
          <li><b>Κάρτα</b>: παίρνεις ένα ακόμα φύλλο. Αν περάσεις το 21, κάηκες και χάνεις.</li>
          <li><b>Μένω</b>: σταματάς. Ο Handro ανοίγει το κρυφό του φύλλο και τραβάει μέχρι να φτάσει 17 ή παραπάνω.</li>
          <li><b>Διπλό</b>: στα δύο πρώτα φύλλα διπλασιάζεις το ποντάρισμα και παίρνεις ακριβώς ένα φύλλο ακόμα.</li>
          <li><b>Χώρισμα</b> (split): με δύο φύλλα ίδιας αξίας τα χωρίζεις σε δύο χέρια, με ίσο ποντάρισμα στο καθένα. Μία φορά ανά μοιρασιά. Χωρισμένοι Άσσοι παίρνουν από ένα φύλλο μόνο.</li>
          <li><b>Ασφάλεια</b>: όταν ο Handro δείχνει Άσσο, μπορείς να ποντάρεις το μισό σου ποντάρισμα ότι έχει blackjack. Αν έχει, η ασφάλεια πληρώνει 2 προς 1.</li>
        </ul>
        <table className={css.payTable}>
          <tbody>
            <tr><td>Blackjack (Άσσος και δεκάρι στα δύο πρώτα)</td><td>x2,5 (3 προς 2)</td></tr>
            <tr><td>Νίκη</td><td>x2 (1 προς 1)</td></tr>
            <tr><td>Ισοπαλία</td><td>πίσω το ποντάρισμα</td></tr>
            <tr><td>Ασφάλεια, όταν η μπάνκα έχει blackjack</td><td>x3 (2 προς 1)</td></tr>
          </tbody>
        </table>
        <p className={css.ruleNote}>Ο Handro κοιτάζει κρυφά για blackjack όταν δείχνει Άσσο ή δεκάρι. Αν έχει, το χέρι τελειώνει αμέσως.</p>
      </>
    ),
    wheel: tables && wheelRules(),
    poker: (
      <>
        <p>Texas Hold&apos;em χωρίς όριο, έως 6 παίκτες στο τραπέζι. Κάθεσαι με όσο χιόνι θέλεις (buy-in), παίζεις με μάρκες και όταν σηκωθείς ό,τι έχεις μπροστά σου γυρίζει στο χιόνι σου.</p>
        <ul className={css.ruleList}>
          <li>Ο καθένας παίρνει δύο κρυφά φύλλα. Στο κέντρο ανοίγουν πέντε κοινά: τρία (flop), ένα (turn), ένα (river).</li>
          <li>Σε κάθε γύρο: <b>Check</b> (περνάς χωρίς να ποντάρεις), <b>Πληρώνω</b> (βάζεις όσο το μεγαλύτερο ποντάρισμα), <b>Ανεβάζω</b>, <b>All in</b>, ή <b>Πάσο</b> (εγκαταλείπεις το χέρι).</li>
          <li>Κερδίζει το καλύτερο πεντάφυλλο από τα δύο δικά σου και τα πέντε κοινά, ή όποιος μείνει τελευταίος στο χέρι.</li>
          <li>Από το δυνατότερο: Φλος ρουαγιάλ, Κέντα χρώμα, Καρέ, Φουλ, Χρώμα, Κέντα, Τρία ίδια, Δύο ζευγάρια, Ζευγάρι, Ψηλό φύλλο.</li>
        </ul>
        <p className={css.ruleNote}>Η μπάνκα δεν κρατάει τίποτα στο πόκερ: το pot πηγαίνει ολόκληρο στον νικητή. Αν αργήσεις να παίξεις, το τραπέζι σε βάζει στην άκρη.</p>
      </>
    ),
  };
  return (
    <div className={css.sheetBack} onClick={onClose} role="presentation">
      <section className={css.sheet} role="dialog" aria-modal="true" aria-label="Κανόνες" onClick={(e) => e.stopPropagation()}>
        <header>
          <h3>{GAMES.find((x) => x.id === game)?.name}<small>Κανόνες και πληρωμές</small></h3>
          <button type="button" onClick={onClose} aria-label="Κλείσιμο"><span className="material-symbols-outlined">close</span></button>
        </header>
        <div className={css.sheetBody}>{T[game] || <p>...</p>}</div>
      </section>
    </div>
  );
}

// ── what happened, in words, under the result
function explain(p, tables) {
  if (!p) return [];
  if (p.game === 'slots' && tables && p.reels) {
    const m = tables.slots[p.machine];
    if (!m) return [];
    const nm = (id) => m.syms.find((s) => s.id === id)?.name.split(' (')[0];
    const [a, b, c] = p.reels;
    if (!p.x) return [`Στη γραμμή: ${p.reels.map(nm).join(', ')}. Τίποτα δεν πληρώνει.`];
    if (a === b && b === c) return [`Τρία ${nm(a)} στη γραμμή: x${p.x}.`];
    const sp = p.reels.filter((r) => r === m.special).length;
    if (sp) return [`${sp === 2 ? 'Δύο' : 'Ένα'} ${nm(m.special)} στη γραμμή: x${p.x}.`];
    return [`Τρεις ${{ physical: 'Σωματικές', mental: 'Νοητικές', social: 'Κοινωνικές' }[m.syms.find((s) => s.id === a)?.g] || ''} Πειθαρχίες: x${p.x}.`];
  }
  if (p.game === 'wheel') return [p.x ? `Ο δείκτης σταμάτησε στο x${p.x.toLocaleString('el-GR')}: παίρνεις ${fmtSnow(p.payout)}.` : 'Ο δείκτης σταμάτησε σε κενό: το ποντάρισμα μένει στην μπάνκα.'];
  if (p.game === 'roulette') {
    const won = (p.bets || []).filter((x) => x.x > 0);
    const lost = (p.bets || []).filter((x) => !(x.x > 0));
    return [
      `Η μπίλια έπεσε στο ${p.n} (${colorOf(p.n)}).`,
      ...won.map((x) => `${spotName(x.pick)}: x${x.x} = ${fmtSnow(x.bet * x.x)}`),
      ...(lost.length ? [`${lost.length === 1 ? 'Ένα στοίχημα χάθηκε' : `${lost.length} στοιχήματα χάθηκαν`}: ${fmtSnow(lost.reduce((t, x) => t + x.bet, 0))}`] : []),
    ];
  }
  if (p.game === 'blackjack' && p.hand) {
    const h = p.hand;
    const d = h.dbj ? 'blackjack' : h.dv > 21 ? `${h.dv}, κάηκε` : String(h.dv);
    const lines = [`Η μπάνκα: ${d}.`];
    const hands = h.hands || [{ c: h.p, pv: h.pv, x: p.x }];
    hands.forEach((x, i) => {
      const v = x.pv > 21 ? `${x.pv}, κάηκες` : String(x.pv);
      const res = x.x == null ? '' : x.x >= 2.5 ? 'blackjack, x2,5' : x.x >= 2 ? 'κέρδος, x2' : x.x === 1 ? 'ισοπαλία, πίσω το ποντάρισμα' : 'χάνεις';
      lines.push(`${hands.length > 1 ? `Χέρι ${i + 1}` : 'Εσύ'}: ${v}${x.dbl ? ' (διπλό)' : ''}${res ? ` · ${res}` : ''}.`);
    });
    if (h.ins) lines.push(h.dbj ? `Η ασφάλεια (${fmtSnow(h.ins)}) πλήρωσε 2 προς 1.` : `Η ασφάλεια (${fmtSnow(h.ins)}) χάθηκε: η μπάνκα δεν είχε blackjack.`);
    return lines;
  }
  return [];
}

// ── the cards: corner indices, the suit pips, the court cards with their letter in a frame
const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
// pip layouts on a 3 x 7 grid (column, row; a half row sits between two)
const PIPS = {
  1: [[2, 4]], 2: [[2, 1], [2, 7]], 3: [[2, 1], [2, 4], [2, 7]], 4: [[1, 1], [3, 1], [1, 7], [3, 7]], 5: [[1, 1], [3, 1], [2, 4], [1, 7], [3, 7]],
  6: [[1, 1], [3, 1], [1, 4], [3, 4], [1, 7], [3, 7]], 7: [[1, 1], [3, 1], [2, 2.5], [1, 4], [3, 4], [1, 7], [3, 7]],
  8: [[1, 1], [3, 1], [2, 2.5], [1, 4], [3, 4], [2, 5.5], [1, 7], [3, 7]], 9: [[1, 1], [3, 1], [1, 3], [3, 3], [2, 4], [1, 5], [3, 5], [1, 7], [3, 7]],
  10: [[1, 1], [3, 1], [2, 2], [1, 3], [3, 3], [1, 5], [3, 5], [2, 6], [1, 7], [3, 7]],
};
function Card({ c, hidden, i = 0 }) {
  const suit = Math.floor(c / 13);
  const r = c % 13;
  const red = suit === 1 || suit === 2;
  return (
    <span className={`${css.card} ${hidden ? css.cardDown : ''}`} style={{ animationDelay: `${i * 0.12}s` }} aria-label={hidden ? 'κρυφό φύλλο' : `${RANKS[r]}${SUITS[suit]}`}>
      <span className={`${css.cardFace} ${red ? css.cardRed : ''}`}>
        <b className={css.idx}>{RANKS[r]}<i>{SUITS[suit]}</i></b>
        {r >= 10
          ? <span className={css.court}><b>{RANKS[r]}</b><i>{SUITS[suit]}</i></span>
          : (
            <span className={css.pips}>
              {PIPS[r + 1].map(([x, y], k) => (
                <i key={k} className={r === 0 ? css.ace : ''}
                  style={{ gridColumn: x, gridRow: Math.floor(y), transform: `${y % 1 ? 'translateY(50%) ' : ''}${y > 4 ? 'rotate(180deg)' : ''}` }}>{SUITS[suit]}</i>
              ))}
            </span>
          )}
        <b className={`${css.idx} ${css.idxFlip}`}>{RANKS[r]}<i>{SUITS[suit]}</i></b>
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
  return layers.filter((l) => l.src).map((l, i, all) => {
    const top = i === all.length - 1;
    return (
      <img key={l.n} src={l.src} alt={top ? 'Handro Giovanni, ο croupier' : ''}
        className={top && ready !== l.n && all.length > 1 ? css.clipIn : ''}
        onLoad={top ? () => setReady(l.n) : undefined}
        onTransitionEnd={top ? () => setLayers([l]) : undefined} />
    );
  });
}

// animated AVIF where the browser has it (a quarter of the WebP's weight), else WebP
const AVIF_PROBE = 'data:image/avif;base64,AAAALGZ0eXBhdmlzAAAAAGF2aXNhdmlmbXNmMWlzbzhtaWYxbWlhZk1BMUIAAAD5bWV0YQAAAAAAAAAvaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAFBpY3R1cmVIYW5kbGVyAAAAAA5waXRtAAAAAAABAAAAHmlsb2MAAAAARAAAAQABAAAAAQAAA+gAAAAbAAAAKGlpbmYAAAAAAAEAAAAaaW5mZQIAAAAAAQAAYXYwMUNvbG9yAAAAAGppcHJwAAAAS2lwY28AAAAUaXNwZQAAAAAAAAAIAAAACAAAABBwaXhpAAAAAAMICAgAAAAMYXYxQ4EADAAAAAATY29scm5jbHgAAgACAAIAAAAAF2lwbWEAAAAAAAAAAQABBAECgwQAAAK7bW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAA+gAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAkd0cmFrAAAAaHRraGQBAAADAAAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAf/////////8AAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAgAAAAIAAAAAAAkZWR0cwAAABxlbHN0AAAAAQAAAAEAAAPoAAAAAAABAAAAAAGzbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAABAAAAAQABVxAAAAAAAL2hkbHIAAAAAAAAAAHBpY3QAAAAAAAAAAAAAAABQaWN0dXJlSGFuZGxlcgAAAAFcbWluZgAAABR2bWhkAAAAAQAAAAAAAAAAAAAAJGRpbmYAAAAcZHJlZgAAAAAAAAABAAAADHVybCAAAAABAAABHHN0YmwAAACcc3RzZAAAAAAAAAABAAAAjGF2MDEAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAACAAIAEgAAABIAAAAAAAAAAEYTGF2YzYyLjI4LjEwMCBsaWJhb20tYXYxAAAAAAAAAAAY//8AAAAMYXYxQ4EADAAAAAAKZmllbAEAAAAAEHBhc3AAAAABAAAAAQAAABBjY3N0AAAAAHwAAAAAAAAYc3R0cwAAAAAAAAABAAAAAgAAIAAAAAAUc3RzcwAAAAAAAAABAAAAAQAAABxzdHNjAAAAAAAAAAEAAAABAAAAAgAAAAEAAAAcc3RzegAAAAAAAAAAAAAAAgAAABsAAAAUAAAAFHN0Y28AAAAAAAAAAQAAA+gAAAA3bWRhdAoJAAAAARfm18wCMg4QAPsAAALAAAAArKZ5QDISMAPAgAAABv+AAALAAACAAJGQ'; // 8x8, 2 frames (ffmpeg libaom): animated AVIF or nothing
let extP = null;
const clipExt = () => extP || (extP = new Promise((res) => {
  const im = new Image();
  im.onload = () => res(im.naturalWidth > 0 ? 'avif' : 'webp');
  im.onerror = () => res('webp');
  im.src = AVIF_PROBE;
}));
let infoP = null; // clips.json: { clip: { ms, loop, marks } }, written by encode_web.py
const clipInfo = () => infoP || (infoP = fetch(`${A}clips.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({})));

// ── the roulette wheel: the bowl still, the rotor turning (always, slowly),
// the ball thrown against it when his hand lets go, round the track, down
// into the pocket the server threw. Geometry from roulette.json (props.py).
const RW = { track: 0.86, pocket: 0.412, seg: 360 / 37, idle: 14 };
const RouletteWheel = forwardRef(function RouletteWheel(_, ref) {
  const rotor = useRef(null);
  const ball = useRef(null);
  const st = useRef({ base: Math.random() * 360, t0: performance.now(), kick: null, spin: null, rest: null });
  const rotorAt = (t) => {
    const s = st.current;
    let a = s.base + ((t - s.t0) / 1000) * RW.idle;
    if (s.kick != null && t > s.kick) a += 520 * (1 - Math.exp(-(t - s.kick) / 2200));
    return a;
  };
  const pocketAt = (t, n) => rotorAt(t) + WHEEL_ORDER.indexOf(n) * RW.seg;
  useImperativeHandle(ref, () => ({
    // the rotor kicks at kickAt, the ball leaves his hand at ballAt; resolves when it lies in n
    spin(n, kickAt, ballAt) {
      const s = st.current;
      if (s.kick != null) { // fold the last kick into the base, so the rotor never jumps
        const t = performance.now();
        const was = rotorAt(t);
        s.kick = null;
        s.base += was - rotorAt(t);
      }
      s.kick = kickAt;
      const D = reduced() ? 300 : 3600;
      const DROP = reduced() ? 100 : 1100;
      s.spin = { n, at: ballAt, D, DROP, end: pocketAt(ballAt + D, n) + 46 };
      s.rest = null;
      return wait(Math.max(0, ballAt + D + DROP - performance.now()));
    },
    rest(n) { st.current.spin = null; st.current.rest = n; }, // the ball already lies in n (joined late, or came back to the table)
  }), []); // eslint-disable-line react-hooks/exhaustive-deps -- reads its own refs
  useEffect(() => {
    let raf;
    const frame = () => {
      const t = performance.now(); // the clock spin() was given, not the frame stamp
      const s = st.current;
      if (rotor.current) rotor.current.style.transform = `rotate(${rotorAt(t)}deg)`;
      let r = null;
      let a = 0;
      const sp = s.spin;
      if (sp && t >= sp.at) {
        const u = (t - sp.at) / sp.D;
        if (u < 1) { // round the track, against the rotor, slowing
          a = sp.end + 360 * 5 * (1 - u) ** 2 + 260 * (1 - u);
          r = RW.track - (0.03 * Math.max(0, u - 0.7)) / 0.3;
        } else { // off the track, over the frets, into the pocket
          const v = Math.min(1, (t - sp.at - sp.D) / sp.DROP);
          const e = 1 - (1 - v) ** 3;
          a = pocketAt(t, sp.n) + 46 * (1 - e) + 9 * Math.sin(v * Math.PI * 3) * (1 - v);
          r = RW.track - 0.03 - (RW.track - 0.03 - RW.pocket) * e + 0.05 * Math.abs(Math.sin(v * Math.PI * 2.5)) * (1 - v);
          if (v >= 1) { s.rest = sp.n; s.spin = null; }
        }
      } else if (s.rest != null) {
        a = pocketAt(t, s.rest);
        r = RW.pocket;
      }
      if (ball.current) {
        ball.current.style.opacity = r == null ? 0 : 1;
        if (r != null) {
          const rad = (a * Math.PI) / 180;
          ball.current.style.left = `${50 + 50 * r * Math.sin(rad)}%`;
          ball.current.style.top = `${50 - 50 * r * Math.cos(rad)}%`;
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- one loop for the wheel's life
  return (
    <div className={css.rWheel} aria-hidden="true">
      <img src={`${A}roulette_bowl.webp`} alt="" className={css.rBowl} draggable="false" />
      <img ref={rotor} src={`${A}roulette_rotor.webp`} alt="" className={css.rRotor} draggable="false" />
      <img ref={ball} src={`${A}roulette_ball.webp`} alt="" className={css.rBall} draggable="false" />
    </div>
  );
});

// ── the Wheel of Parnitha: the face turns, the leather flapper at the top
// ticks over every peg. Geometry from wheel.json (props.py): label i sits at
// i segments clockwise from twelve.
const LuckWheel = forwardRef(function LuckWheel({ n, sound }, ref) {
  const face = useRef(null);
  const flap = useRef(null);
  const st = useRef({ a: 0, from: 0, to: 0, t0: 0, dur: 0, peg: 0 });
  const seg = 360 / n;
  useImperativeHandle(ref, () => ({
    spin(i, at) {
      const s = st.current;
      const jitter = (Math.random() - 0.5) * seg * 0.6;
      s.from = s.a;
      s.to = s.a - (s.a % 360) + 360 * 5 + (360 - i * seg) + jitter;
      s.t0 = at;
      s.dur = reduced() ? 400 : 5200;
      return wait(Math.max(0, at + s.dur - performance.now()));
    },
  }), [seg]);
  useEffect(() => {
    let raf;
    const frame = () => {
      const t = performance.now(); // the clock spin() was given, not the frame stamp
      const s = st.current;
      if (s.dur && t >= s.t0) {
        const u = Math.min(1, (t - s.t0) / s.dur);
        s.a = s.from + (s.to - s.from) * (1 - (1 - u) ** 4);
        if (u >= 1) s.dur = 0;
      }
      if (face.current) face.current.style.transform = `rotate(${s.a}deg)`;
      // the next peg coming up to twelve o'clock bends the flapper, then slips past
      const before = (((-(s.a - seg / 2)) % seg) + seg) % seg;
      const bend = before < seg * 0.45 ? (1 - before / (seg * 0.45)) * 24 : 0;
      if (flap.current) flap.current.style.transform = `rotate(${-bend}deg)`;
      const peg = Math.floor((s.a - seg / 2) / seg);
      if (peg !== s.peg) { s.peg = peg; if (s.dur) sfx('chip', sound); }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [seg, sound]);
  return (
    <div className={css.lWheel} aria-hidden="true">
      <img ref={face} src={`${A}wheel_face.webp`} alt="" className={css.lFace} draggable="false" />
      <img src={`${A}wheel_frame.webp`} alt="" className={css.lFrame} draggable="false" />
      <img ref={flap} src={`${A}wheel_flapper.webp`} alt="" className={css.lFlap} draggable="false" />
    </div>
  );
});

// ── the slot cabinet: the reels run in its three windows (slots.json)
const WINDOWS = [[0.1457, 0.4657, 0.2223, 0.1863], [0.3888, 0.4657, 0.2223, 0.1863], [0.6320, 0.4657, 0.2223, 0.1863]];
const REEL_MS = [1600, 2150, 2700]; // each reel runs as fast as the others and stops after the one before it
const Q_IN = 'cubic-bezier(0.33, 0, 0.67, 0.33)'; // t²: speeds up into the run
const Q_OUT = 'cubic-bezier(0.33, 0.67, 0.67, 1)'; // brakes out of it at the same speed

// a strip is [result, ...blur, the symbol showing before the pull]: it runs downward, from its
// last symbol to its first. Keyframes in symbols: a kick back as the lever lets go, up to
// speed, a constant run, the brake a little past the result, and back onto it.
function reelFrames(n, ms) {
  const y = (s) => `translateY(${(-s / n) * 100}%)`;
  if (reduced()) return [{ transform: y(n - 1), easing: 'ease-out' }, { transform: y(0) }];
  const [a, b, c, d] = [0.07, 0.17, 0.88, 0.95];
  const kick = n - 1 + 0.22, over = -0.18;
  const v = (kick - over) / ((b - a) / 2 + (c - b) + (d - c) / 2);
  const sb = kick - (v * (b - a)) / 2, sc = sb - v * (c - b);
  const blur = Math.min(3, (v / (ms / 1000)) * 0.2); // symbols a second, smeared
  return [
    { offset: 0, transform: y(n - 1), filter: 'blur(0px)', easing: 'ease-out' },
    { offset: a, transform: y(kick), filter: 'blur(0px)', easing: Q_IN },
    { offset: b, transform: y(sb), filter: `blur(${blur}px)`, easing: 'linear' },
    { offset: c, transform: y(sc), filter: `blur(${blur}px)`, easing: Q_OUT },
    { offset: d, transform: y(over), filter: 'blur(0px)', easing: 'ease-in-out' },
    { offset: 1, transform: y(0), filter: 'blur(0px)' },
  ];
}

// the lever: the 8 frames of lever.webp, the knob at the top in the first. Pull it down by
// hand (past halfway it catches) or tap it; it falls to the stop and springs back.
const Lever = forwardRef(function Lever({ onPull, disabled }, ref) {
  const el = useRef(null);
  const st = useRef({ f: 0, raf: 0, swing: null, drag: null, skipClick: 0 });
  const show = (f) => {
    st.current.f = f;
    if (el.current) el.current.style.backgroundPosition = `${(Math.round(f) / 7) * 100}% 0`;
  };
  const animate = (dur, fn, done) => {
    const s = st.current;
    cancelAnimationFrame(s.raf);
    const t0 = performance.now();
    const step = () => {
      const t = performance.now() - t0;
      fn(t);
      if (t < dur) s.raf = requestAnimationFrame(step); else done?.();
    };
    step();
  };
  const back = () => { // let go above the catch: it rises back up on its spring
    const from = st.current.f;
    animate(from * 45, (t) => show(from * (1 - Math.min(1, t / (from * 45 || 1))) ** 2));
  };
  // down to the stop from wherever it is; resolves there, then it springs back
  const pull = () => {
    const s = st.current;
    if (s.swing) return s.swing;
    const from = s.f, down = reduced() ? 0 : (7 - from) * 34, hold = 110, up = reduced() ? 0 : 560;
    s.swing = new Promise((atBottom) => {
      let hit = false;
      animate(down + hold + up, (t) => {
        if (t < down) { show(from + (7 - from) * (t / down) ** 2); return; } // gravity: quicker as it falls
        if (!hit) { hit = true; atBottom(); }
        const u = Math.min(1, Math.max(0, (t - down - hold) / (up || 1)));
        show(7 * (1 - u) ** 3); // the spring takes it most of the way at once
      }, () => { show(0); s.swing = null; if (!hit) atBottom(); });
    });
    return s.swing;
  };
  useImperativeHandle(ref, () => ({ pull }), []); // eslint-disable-line react-hooks/exhaustive-deps -- reads its own refs
  useEffect(() => () => cancelAnimationFrame(st.current.raf), []);
  const down = (e) => {
    const s = st.current;
    if (disabled || s.swing || e.button > 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    cancelAnimationFrame(s.raf);
    s.drag = { y: e.clientY, h: e.currentTarget.getBoundingClientRect().height, from: s.f, moved: false };
  };
  const move = (e) => {
    const d = st.current.drag;
    if (!d) return;
    const dy = e.clientY - d.y;
    if (Math.abs(dy) > 5) d.moved = true;
    show(Math.max(0, Math.min(7, d.from + (dy / (d.h * 0.6)) * 7)));
  };
  const up = (e) => {
    const s = st.current;
    const d = s.drag;
    s.drag = null;
    if (!d) return;
    s.skipClick = performance.now() + 500; // the click that follows: already handled here
    if (e.type === 'pointercancel' || (d.moved && s.f < 3.5)) back();
    else onPull();
  };
  return (
    <button ref={el} type="button" className={css.lever} disabled={disabled} aria-label="Τράβα τον μοχλό"
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onClick={() => { if (performance.now() > st.current.skipClick) onPull(); }} />
  );
});

const SlotMachine = forwardRef(function SlotMachine({ m, win, onPull, disabled, sound }, ref) {
  const [spin, setSpin] = useState(() => ({ n: 0, strips: [0, 1, 2].map((i) => [m.syms[(i * 3) % m.syms.length].id]) }));
  const els = useRef([]);
  const lever = useRef(null);
  const pending = useRef(null);
  useImperativeHandle(ref, () => ({
    pull: () => lever.current?.pull() || Promise.resolve(),
    // the reels run and stop on ends; resolves when the last one stops
    spin: (ends) => new Promise((resolve) => {
      const ids = m.syms.map((s) => s.id);
      pending.current = resolve;
      setSpin((o) => ({
        n: o.n + 1,
        strips: ends.map((end, i) => [end, ...Array.from({ length: reduced() ? 1 : 22 + i * 8 }, () => pick(ids)), o.strips[i][0]]),
      }));
    }),
  }), [m]);
  useLayoutEffect(() => { // before the paint: the strips would show their results for a frame
    const done = pending.current;
    if (!done) return;
    pending.current = null;
    Promise.all(spin.strips.map((s, i) => {
      const el = els.current[i];
      if (!el) return null;
      const ms = reduced() ? 300 + i * 120 : REEL_MS[i];
      const a = el.animate(reelFrames(s.length, ms), { duration: ms, fill: 'forwards' });
      return a.finished.then(() => sfx('thunk', sound), () => {});
    })).then(done);
  }, [spin]); // eslint-disable-line react-hooks/exhaustive-deps -- once a spin
  return (
    <div className={css.cabinet}>
      <img src={`${A}slots_cabinet.webp`} alt="" className={css.cabinetArt} draggable="false" />
      {WINDOWS.map(([x, y, w, h], i) => {
        const strip = spin.strips[i];
        return (
          <div key={i} className={`${css.window} ${win ? css.windowWin : ''}`} style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` }}>
            <div key={spin.n} ref={(e) => { els.current[i] = e; }} className={css.strip} style={{ height: `${strip.length * 100}%` }}>
              {strip.map((id, k) => <span key={k} className={css.sym}><Sym id={id} /></span>)}
            </div>
          </div>
        );
      })}
      <span className={`${css.payline} ${win ? css.paylineWin : ''}`} />
      <Lever ref={lever} onPull={onPull} disabled={disabled} />
    </div>
  );
});

// ── who is at the table (a colour each), what the clock says, the last numbers
function RouletteLive({ rt, closeIn, nextIn, canCancel, onCancel, auto, onAuto, canAuto, busy }) {
  const [who, setWho] = useState(null);
  if (!rt) return <div className={css.rLive}><span className={css.rClock}>Το τραπέζι φορτώνει…</span></div>;
  const text = rt.phase === 'betting' ? <>Στοιχηματίστε · <b>0:{String(closeIn).padStart(2, '0')}</b></>
    : rt.phase === 'spin' ? <>Rien ne va plus</>
      : rt.phase === 'result' ? <>Βγήκε το <b>{rt.n}</b> · νέος γύρος σε <b>{nextIn}</b></>
        : <>Το τραπέζι περιμένει το πρώτο στοίχημα</>;
  const picked = rt.players.find((p) => p.id === who);
  return (
    <div className={css.rLive}>
      <div className={css.rHead}>
        <span className={`${css.rClock} ${rt.phase === 'betting' && closeIn <= 5 ? css.rHurry : ''}`} role="timer">{text}</span>
        {rt.history.length > 0 && (
          <span className={css.rHist} aria-label="Τελευταίοι αριθμοί">
            {rt.history.slice(0, 10).map((n, i) => <i key={i} className={n === 0 ? css.green : RED.has(n) ? css.red : css.black}>{n}</i>)}
          </span>
        )}
      </div>
      {rt.players.length > 0 && (
        <ul className={css.rPlayers} aria-label="Στο τραπέζι">
          {rt.players.map((p) => (
            <li key={p.id} className={`${p.me ? css.rMe : ''} ${who === p.id ? css.rOpen : ''}`}>
              <button type="button" onClick={() => setWho(who === p.id ? null : p.id)} aria-pressed={who === p.id}>
                <i style={{ background: hue(p.id) }} aria-hidden="true" /><b>{p.name}</b><span>{fmtSnow(p.total)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {picked && (
        <p className={css.rDetail}>
          <b>{picked.name}</b>: {Object.entries(picked.lines).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${spotName(k)} ${fmtSnow(v)}`).join(' · ')}
        </p>
      )}
      {rt.phase === 'betting' && rt.feed.length > 0 && (
        <ul className={css.rFeed} aria-label="Τελευταία στοιχήματα">
          {rt.feed.slice(-3).reverse().map((f, i) => <li key={i}><b>{f.name}</b> {fmtSnow(f.amount)} στο {spotName(f.pick)}{f.more ? ` +${f.more}` : ''}</li>)}
        </ul>
      )}
      {rt.phase === 'result' && rt.board?.length > 0 && (
        <ul className={css.rPlayers} aria-label="Αποτελέσματα">
          {rt.board.map((p, i) => <li key={i} className={`${css.rRes} ${p.net > 0 ? css.rWon : p.net < 0 ? css.rLost : ''}`}><b>{p.name}</b><span>{p.net > 0 ? '+' : p.net < 0 ? '-' : ''}{fmtSnow(Math.abs(p.net))}</span></li>)}
        </ul>
      )}
      <div className={css.rTools}>
        <button type="button" disabled={busy || !canCancel} onClick={onCancel}><span className="material-symbols-outlined">cancel</span>Πάρε πίσω τις μάρκες</button>
        <button type="button" disabled={!canAuto && !auto} aria-pressed={auto} className={auto ? css.rAutoOn : ''} onClick={onAuto}>
          <span className="material-symbols-outlined">autorenew</span>Αυτόματη επανάληψη
        </button>
      </div>
    </div>
  );
}

// ── the roulette layout, upright for phones: zero on top, twelve rows of three,
// the dozens down the left, the even chances down the right, the columns (2:1) below
// chips: what everyone has put down this round (the server's totals per spot); draft: yours, not placed yet
function RouletteBoard({ chips, draft, mine, by, place, busy, ball, wins, rack }) {
  const tot = (k) => (chips[k] || 0) + (draft[k] || 0);
  const on = (k, dots = true) => tot(k) > 0 && (
    <>
      <Chip k={chipColor(tot(k), rack)} label={short(tot(k))} className={`${css.chipOnBoard} ${draft[k] ? css.chipDraft : ''}`} />
      {dots && by[k] && <span className={css.dots} aria-hidden="true">{by[k].slice(0, 5).map((d) => <i key={d.id} style={{ background: hue(d.id) }} />)}</span>}
    </>
  );
  const cls = (k, extra = '') => `${extra} ${draft[k] || mine[k] ? css.picked : ''} ${wins.has(k) ? css.hit : ''}`;
  const even = [['low', '1-18'], ['even', 'Ζυγά'], ['red', ''], ['black', ''], ['odd', 'Μονά'], ['high', '19-36']];
  return (
    <div className={css.rBoard}>
      <button type="button" disabled={busy} className={cls('0', `${css.num} ${css.green} ${css.zero} ${ball === 0 ? css.ballHere : ''}`)} onClick={() => place('0')}><span>0</span>{on('0')}</button>
      {Array.from({ length: 36 }, (_, i) => {
        const n = i + 1;
        return (
          <button key={n} type="button" disabled={busy} style={{ gridRow: Math.ceil(n / 3) + 1, gridColumn: ((n - 1) % 3) + 2 }}
            className={cls(String(n), `${css.num} ${RED.has(n) ? css.red : css.black} ${ball === n ? css.ballHere : ''}`)} onClick={() => place(String(n))}
            aria-label={`${n}${tot(String(n)) ? `, ${fmtSnow(tot(String(n)))}` : ''}`}>
            <span>{n}</span>{on(String(n))}
          </button>
        );
      })}
      {[1, 2, 3].map((d) => (
        <button key={d} type="button" disabled={busy} className={cls(`dozen${d}`, css.dozen)} style={{ gridRow: `${(d - 1) * 4 + 2} / span 4` }} onClick={() => place(`dozen${d}`)} aria-label={OUTSIDE[`dozen${d}`]}>
          <span>{`${(d - 1) * 12 + 1} – ${d * 12}`}</span>{on(`dozen${d}`)}
        </button>
      ))}
      {even.map(([k, label], i) => (
        <button key={k} type="button" disabled={busy} className={cls(k, `${css.evenBet} ${k === 'red' ? css.diamondRed : k === 'black' ? css.diamondBlack : ''}`)}
          style={{ gridRow: `${i * 2 + 2} / span 2` }} onClick={() => place(k)} aria-label={OUTSIDE[k]}>
          <span>{label}</span>{on(k)}
        </button>
      ))}
      {[1, 2, 3].map((c) => (
        <button key={c} type="button" disabled={busy} className={cls(`col${c}`, css.colBet)} style={{ gridColumn: c + 1 }} onClick={() => place(`col${c}`)} aria-label={OUTSIDE[`col${c}`]}>
          <span>2:1</span>{on(`col${c}`)}
        </button>
      ))}
      <div className={css.inside}>
        {INSIDE.map((s) => (
          <button key={s.key} type="button" disabled={busy} className={cls(s.key, css.spot)} style={{ left: `${(s.x / 3) * 100}%`, top: `${(s.y / 13) * 100}%` }}
            onClick={() => place(s.key)} aria-label={spotName(s.key)}>
            {on(s.key, false)}
          </button>
        ))}
      </div>
    </div>
  );
}

// how a hand of blackjack looks right now: live (c.bj, the dealer's hole card
// hidden) or the one just played
function bjView(live, done) {
  const v = live || done;
  if (!v) return null;
  return {
    live: !!live, d: v.d, dv: live ? null : v.dv, at: live ? v.at ?? 0 : -1, phase: live ? v.phase || 'play' : null, ins: v.ins || 0, dbj: !live && !!v.dbj,
    can: live ? v.can || { split: false, double: v.p?.length === 2 } : null, bet: v.bet,
    hands: v.hands || [{ c: v.p, pv: v.pv, dbl: v.dbl, bet: v.bet }],
  };
}

export { Card, Chip, rackFor, short, chipColor };

export default function SnowCasino({ gs, live: liveBal = gs.balance, setGs, run, sound, onLeave }) {
  const c = gs.casino || {};
  const [game, setGame] = useState('slots');
  const [tables, setTables] = useState(null);
  const [bet, setBet] = useState(0);
  const [lastBet, setLastBet] = useState(0);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState(null); // the round just played (played, from the server)
  const [ext, setExt] = useState(null);
  const [clip, setClip] = useState({ name: 'idle', src: null, n: 0 });
  const [line, setLine] = useState('');
  const [machine, setMachine] = useState('clans');
  const [chips, setChips] = useState({}); // roulette: spot -> snow on it ('17', '17-20', 'red', ...)
  const [chipLog, setChipLog] = useState([]);
  const [lastChips, setLastChipsState] = useState(null);
  const setLastChips = (m) => { lastRef.current = m; setLastChipsState(m); };
  const [chipV, setChipV] = useState(null); // roulette: the chip in your hand
  const [ball, setBall] = useState(null);
  const [rt, setRt] = useState(null); // roulette: the one table everybody shares, as the server last sent it
  const [landed, setLanded] = useState(0); // the round whose ball has stopped on this screen
  const [, setClock] = useState(0); // ticks the countdown
  const skew = useRef(0); // server clock minus ours
  const rtSeen = useRef({ round: 0, anim: 0, ran: 0, settled: 0, rested: false });
  const [auto, setAuto] = useState(false); // roulette: put the same chips down again every round
  const autoRef = useRef(false);
  const lastRef = useRef(null);
  const [dealt, setDealt] = useState(null);
  const [rules, setRules] = useState(false);
  const [bjTables, setBjTables] = useState(() => localStorage.getItem('casino-bj') === 'tables'); // blackjack: solo with the bank, or the shared tables
  const [music, setMusic] = useState(() => localStorage.getItem('casino-music') === '1'); // the band: off until a player turns it on, then remembered
  const [vol, setVol] = useState(() => { const v = parseFloat(localStorage.getItem('casino-volume')); return v >= 0 && v <= 1 ? v : DEFAULT_VOLUME; }); // the band's volume, remembered; the game's sound effects keep following the snow window's sound switch
  const [volOpen, setVolOpen] = useState(false);
  const [track, setTrack] = useState('');
  const bandRef = useRef(null); // the live band: the slider talks to it, so moving it never restarts the tune
  const [intro, setIntro] = useState(() => !!c.birthday && !sessionStorage.getItem('casino-bday'));
  const clipTimer = useRef(null);
  const clipBlobs = useRef({}); // clip -> Promise<Blob|null>, fetched once, when a table first needs it
  const clipUrl = useRef(null);
  const actN = useRef(0);
  const gameRef = useRef('slots');
  gameRef.current = game;
  const busyRef = useRef(false);
  const streak = useRef(0); // +n wins in a row, -n losses
  const quiet = useRef(Date.now()); // the last time he did anything
  const wheelRef = useRef(null);
  const luckRef = useRef(null);
  const slotRef = useRef(null);

  const minBet = c.min_bet || 10;
  const have = Math.floor(liveBal); // the snow keeps falling while you play: bets read the live count
  const rack = rackFor(minBet, have);
  const amount = Math.max(minBet, Math.min(bet || rack[Math.min(2, rack.length - 1)], have));
  const onTable = Object.values(chips).reduce((t, v) => t + v, 0);
  const betOk = amount >= minBet && amount <= have;
  const chipNow = chipV && rack.includes(chipV) ? chipV : rack[0];

  const blobOf = (n) => {
    if (!clipBlobs.current[n]) {
      clipBlobs.current[n] = clipExt().then((x) => fetch(`${A}handro_${n}.${x}`)).then((r) => (r.ok ? r.blob() : null)).catch(() => null);
    }
    return clipBlobs.current[n];
  };
  const idleSrc = (g, x = ext) => (x ? `${A}handro_${clipOf(g, 'idle')}.${x}` : null); // the idles loop forever: one URL is fine
  // Handro does `role` (a moment: talk, hello, win, big, lose, push, ...) or a named
  // clip (deal, shuffle, roulette, wheel, b_watch, ...), and says `words`. Resolves
  // with the moment the clip starts, so the table can time itself to his hand.
  // Browsers share one animation timeline per image URL: every showing gets its own object URL.
  const act = useCallback((role, words) => {
    if (words != null) setLine(words);
    quiet.current = Date.now();
    if (role == null) return Promise.resolve(performance.now());
    const g = gameRef.current;
    const name = clipOf(g, role);
    const n = ++actN.current;
    return Promise.all([blobOf(name), clipInfo(), clipExt()]).then(([blob, info, x]) => {
      if (n !== actN.current) return performance.now(); // something newer took over
      clearTimeout(clipTimer.current);
      const old = clipUrl.current;
      if (old) setTimeout(() => URL.revokeObjectURL(old), 2000); // still showing while the next fades in
      clipUrl.current = blob ? URL.createObjectURL(blob) : null;
      setClip((c0) => ({ name: clipUrl.current ? name : 'idle', src: clipUrl.current || idleSrc(g, x), n: c0.n + 1 }));
      const ms = info[name]?.ms;
      if (blob && ms) clipTimer.current = setTimeout(() => setClip((c0) => ({ name: 'idle', src: idleSrc(gameRef.current, x), n: c0.n + 1 })), ms);
      return performance.now();
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- reads the game through gameRef

  useEffect(() => {
    let alive = true;
    loadCasinoFont();
    clipExt().then((x) => { if (!alive) return; setExt(x); setClip((c0) => (c0.src ? c0 : { ...c0, src: idleSrc(gameRef.current, x), n: c0.n + 1 })); });
    clipInfo();
    api.get('/snow/casino').then(({ data }) => { if (alive) setTables(data); }).catch(() => {});
    act('hello', pick(c.birthday ? SAY.birthday : SAY.hello));
    const onKey = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onLeave(); } };
    window.addEventListener('keydown', onKey, true);
    return () => {
      alive = false; clearTimeout(clipTimer.current); window.removeEventListener('keydown', onKey, true);
      if (clipUrl.current) URL.revokeObjectURL(clipUrl.current);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, on entering

  // left alone he fidgets: a line now and then, and every so often one of his bored loops
  useEffect(() => {
    const t = setInterval(() => {
      if (busyRef.current || document.hidden || Date.now() - quiet.current < 26000) return;
      const g = gameRef.current;
      const bday = c.birthday && Math.random() < 0.4;
      if (g === 'slots' || g === 'poker') act(g === 'slots' ? pick(['talk', 'lose']) : 'talk', pick(bday ? SAY.bday : g === 'slots' ? SAY.slotsIdle : SAY.idle));
      else if (Math.random() < 0.6) {
        const [b, w] = pick(BORED);
        act(b, w && Math.random() < 0.6 ? w : undefined);
      } else act(Math.random() < 0.3 ? 'poke' : 'talk', pick(bday ? SAY.bday : SAY.idle));
    }, 4000);
    return () => clearInterval(t);
  }, [act, c.birthday]);

  // a new table: fetch its clips, swap his idle (wine at the slots only), a word for the table
  useEffect(() => {
    for (const n of GAME_CLIPS[game] || []) blobOf(n);
    setClip((c0) => (c0.name === 'idle' ? { ...c0, src: idleSrc(game), n: c0.n + 1 } : c0));
    if (game === 'blackjack' && !c.bj) act('shuffle', pick(SAY.shuffle));
    else if (game === 'roulette') act('bets', pick(SAY.bets));
  }, [game]); // eslint-disable-line react-hooks/exhaustive-deps -- on switching tables

  // switching tables: Handro walks to his side of the new table (View Transitions, where the browser has them)

  const pickGame = (id) => {
    const go = () => { setGame(id); setLast(null); };
    const flip = (id === 'roulette') !== (game === 'roulette');
    if (flip && document.startViewTransition && !reduced()) document.startViewTransition(() => flushSync(go));
    else go();
  };

  const onlyHand = !c.open && !!c.bj; // the casino closed mid-hand: finish it
  useEffect(() => { if (onlyHand) setGame('blackjack'); }, [onlyHand]);

  // after the table's animation: show the result and let Handro react
  const settle = (p) => {
    if (!p?.stake) return;
    setLast(p);
    const st = streak.current;
    streak.current = p.net > 0 ? Math.max(0, st) + 1 : p.net < 0 ? Math.min(0, st) - 1 : st;
    const bjx = p.game === 'blackjack' && p.hand;
    if (p.net > 0) {
      const big = p.payout >= p.stake * 10;
      if (big) act('big', pick(SAY.big));
      else if (streak.current >= 3) act('hot', pick(SAY.hot));
      else act('win', pick(bjx && p.x === 2.5 ? SAY.blackjack : SAY.win));
      sfx(big ? 'jingle' : 'chime', sound);
    } else if (p.net < 0) {
      if (bjx && p.hand.dbj) act('lose', pick(SAY.dealerBj));
      else if (bjx && (p.hand.hands || [p.hand]).every((h) => h.pv > 21)) act('bust', pick(SAY.bust));
      else if (p.game === 'roulette' && p.n === 0) act('lose', pick(SAY.zero));
      else if (streak.current <= -3) act('cold', pick(SAY.cold));
      else act('lose', pick(SAY.lose));
    } else act('push', pick(SAY.push));
  };

  // move is what Handro does; anim(p, at, t0, marks) runs the table's animation and
  // resolves when it is over. at(mark, ms) waits until that mark of his clip
  // (clips.json), so the ball leaves when his hand lets go, whenever the server answered.
  // sync false: anim(p) runs as soon as the server answers, not timed to his clip
  const play = (body, anim, move = 'talk', words = SAY.spin, sync = true) => {
    if (busyRef.current) return; // a second tap before the first is through: one bet
    busyRef.current = true;
    run(async () => {
      setBusy(true);
      setLast(null);
      const clipName = clipOf(gameRef.current, move);
      const started = act(clipName, words ? pick(words) : undefined);
      try {
        const { data } = await api.post('/snow/casino', body);
        const p = data.played;
        if (!sync) { if (anim) await anim(p); } else {
          const [t0, info] = await Promise.all([started, clipInfo()]);
          const marks = info[clipName]?.marks || {};
          const at = (mark, ms) => wait(Math.max(0, t0 + (marks[mark] ?? ms) - performance.now()));
          if (anim) await anim(p, at, t0, marks);
        }
        setGs(data);
        settle(p);
      } catch (e) {
        if (e?.response?.data?.helpers) setGs(e.response.data);
        act('talk', formatApiError(e, 'Ο Handro κοιτάει αλλού. Ξαναδοκίμασε.')); // the snow toast sits under the casino: he says it
      } finally { setBusy(false); busyRef.current = false; }
    });
  };

  const spinSlots = () => {
    if (busyRef.current || !betOk || !tables) return;
    setLastBet(amount);
    const mach = machine;
    const bottom = slotRef.current?.pull(); // the reels go when the lever hits its stop, or the answer comes, whichever is later
    play({ game: 'slots', machine: mach, bet: amount }, async (p) => {
      p.machine = mach;
      await bottom;
      await slotRef.current?.spin(p.reels);
      await wait(reduced() ? 0 : 200);
    }, 'talk', SAY.spin, false);
  };
  // roulette chips: every tap puts the chip in your hand on that spot
  const placeChip = (key) => {
    if (busy) return;
    if (onTable + chipNow > have) { act(null, 'Δεν έχεις τόσο χιόνι για άλλη μάρκα.'); return; }
    setChips((m) => ({ ...m, [key]: (m[key] || 0) + chipNow }));
    setChipLog((l) => [...l, [key, chipNow]]);
    if (last?.game === 'roulette') setLast(null);
    sfx('chip', sound);
  };
  const undoChip = () => {
    const lc = chipLog[chipLog.length - 1];
    if (!lc) return;
    const [key, v] = lc;
    setChips((m) => { const n = { ...m, [key]: m[key] - v }; if (n[key] <= 0) delete n[key]; return n; });
    setChipLog((l) => l.slice(0, -1));
  };
  const clearChips = () => { setChips({}); setChipLog([]); };
  const doubleChips = () => {
    if (onTable * 2 > have) { act(null, 'Δεν έχεις τόσο χιόνι για να τα διπλασιάσεις.'); return; }
    setChipLog((l) => [...l, ...Object.entries(chips)]);
    setChips((m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v * 2])));
    sfx('chip', sound);
  };
  const repeatChips = () => {
    const sum = Object.values(lastChips || {}).reduce((t, v) => t + v, 0);
    if (!sum) return;
    if (sum > have) { act(null, 'Δεν έχεις τόσο χιόνι για τα ίδια στοιχήματα.'); return; }
    if (!shut) { placeMap({ ...lastChips }); return; } // betting is open: one tap puts them down
    setChips({ ...lastChips });
    setChipLog(Object.entries(lastChips));
    setLast(null);
    sfx('chip', sound);
  };
  // ── the shared table: polled once a second; every screen runs the same spin from the server's clock
  const rtNow = () => Date.now() + skew.current;
  const applyRt = useCallback((v) => { if (!v) return; skew.current = v.now - Date.now(); setRt(v); }, []);
  useEffect(() => {
    if (game !== 'roulette') return undefined;
    let alive = true;
    let timer;
    const poll = async () => {
      if (!document.hidden) {
        try { const { data } = await api.get('/snow/roulette'); if (alive) applyRt(data.roulette); } catch { /* the next poll tries again */ }
      }
      if (alive) timer = setTimeout(poll, 1000);
    };
    poll();
    return () => { alive = false; clearTimeout(timer); rtSeen.current = { round: 0, anim: 0, ran: 0, settled: 0, rested: false }; };
  }, [game, applyRt]);
  const counting = game === 'roulette' && (rt?.phase === 'betting' || rt?.phase === 'result');
  useEffect(() => {
    if (!counting) return undefined;
    const t = setInterval(() => setClock((n) => n + 1), 250);
    return () => clearInterval(t);
  }, [counting]);
  // a new round opens, the ball is thrown, the round is paid: react once each
  useEffect(() => {
    if (!rt || game !== 'roulette') return;
    const seen = rtSeen.current;
    if (!seen.rested && rt.history.length && (rt.phase === 'betting' || rt.phase === 'idle')) { // between spins: the last ball still lies in its pocket
      if (wheelRef.current) { wheelRef.current.rest(rt.history[0]); seen.rested = true; }
    }
    if (rt.phase === 'betting' && seen.round !== rt.round) {
      seen.round = rt.round;
      setBall(null);
      setLast(null);
      act(null, pick(SAY.bets));
      const again = lastRef.current;
      if (autoRef.current && again && !Object.keys(rt.mine).length) { // auto-repeat: the same chips, if you still have the snow
        const sum = Object.values(again).reduce((t, v) => t + v, 0);
        if (c.open && sum <= Math.floor(liveBal)) placeMap({ ...again });
        else { autoRef.current = false; setAuto(false); act(null, 'Δεν έχεις τόσο χιόνι: έκλεισε η αυτόματη επανάληψη.'); }
      }
    }
    if ((rt.phase === 'spin' || rt.phase === 'result') && seen.anim !== rt.round) {
      seen.anim = rt.round;
      seen.round = rt.round;
      seen.rested = true;
      const { round, n } = rt;
      const elapsed = rtNow() - rt.spin_ms;
      if (rt.phase === 'result' || elapsed > 6600) { wheelRef.current?.rest(n); setBall(n); setLanded(round); return; }
      seen.ran = round;
      (async () => {
        setBall(null);
        let base = performance.now() - elapsed;
        let marks = {};
        if (elapsed < 400) { // on time: his hand lets the ball go
          base = await act('roulette', pick(SAY.spin));
          marks = (await clipInfo()).roulette?.marks || {};
        }
        await wheelRef.current?.spin(n, base + 500, base + (marks.ball ?? 1820));
        setBall(n);
        setLanded(round);
      })();
    }
  }, [rt]); // eslint-disable-line react-hooks/exhaustive-deps -- once per change of the table
  useEffect(() => { // the ball has stopped and the round is paid: my result, Handro's reaction, my new balance
    if (!rt || rt.phase !== 'result' || landed !== rt.round) return;
    const seen = rtSeen.current;
    if (seen.settled === rt.round || seen.ran !== rt.round) return;
    seen.settled = rt.round;
    if (Object.keys(rt.mine).length) setLastChips({ ...rt.mine }); // "same as before" repeats what you put down
    if (!rt.result) return;
    const p = { game: 'roulette', n: rt.n, ...rt.result };
    setLast(p);
    settle(p);
    api.get('/snow/roulette', { params: { gs: 1 } }).then(({ data }) => setGs(data)).catch(() => {});
  }, [rt, landed]); // eslint-disable-line react-hooks/exhaustive-deps -- settle is recreated every render
  const closeIn = rt?.phase === 'betting' ? Math.max(0, Math.ceil((rt.close_ms - rtNow()) / 1000)) : 0;
  const nextIn = rt?.phase === 'result' ? Math.max(0, Math.ceil((rt.next_ms - rtNow()) / 1000)) : 0;
  const shut = !c.open || rt?.phase === 'spin' || rt?.phase === 'result' || (rt?.phase === 'betting' && closeIn === 0);
  const committed = Object.values(rt?.mine || {}).reduce((t, v) => t + v, 0);
  const placeMap = (placed) => {
    if (busyRef.current || shut || !Object.keys(placed).length) return;
    busyRef.current = true;
    run(async () => {
      setBusy(true);
      try {
        const { data } = await api.post('/snow/roulette', { bets: Object.entries(placed).map(([k, v]) => ({ pick: /^\d+$/.test(k) ? Number(k) : k, bet: v })) });
        applyRt(data.roulette);
        setGs(data);
        if (placed === chips) clearChips();
        sfx('chip', sound);
        act('talk', pick(['Σημειώθηκε.', 'Καλή τύχη.', 'Η μπάνκα το σημείωσε.', 'Οι μάρκες στο τραπέζι.']));
      } catch (e) {
        if (e?.response?.data?.helpers) setGs(e.response.data);
        if (autoRef.current) { autoRef.current = false; setAuto(false); }
        act('talk', formatApiError(e, 'Ο Handro κοιτάει αλλού. Ξαναδοκίμασε.'));
      } finally { setBusy(false); busyRef.current = false; }
    });
  };
  const placeBets = () => { if (onTable && onTable <= have) placeMap(chips); };
  const cancelBets = () => {
    if (busyRef.current || !committed) return;
    busyRef.current = true;
    run(async () => {
      setBusy(true);
      try {
        const { data } = await api.post('/snow/roulette', { action: 'cancel' });
        applyRt(data.roulette);
        setGs(data);
        act('talk', pick(['Πήρες τις μάρκες σου πίσω.', 'Όπως θες. Οι μάρκες σου.', 'Δεν πειράζει. Ξαναδιάλεξε.']));
      } catch (e) {
        if (e?.response?.data?.helpers) setGs(e.response.data);
        act('talk', formatApiError(e, 'Ο Handro κοιτάει αλλού. Ξαναδοκίμασε.'));
      } finally { setBusy(false); busyRef.current = false; }
    });
  };
  const toggleAuto = () => { autoRef.current = !auto; setAuto(!auto); if (!auto) act(null, 'Θα βάζω τις ίδιες μάρκες κάθε γύρο, μέχρι να μου πεις να σταματήσω.'); };
  const spinWheel = () => {
    setLastBet(amount);
    play({ game: 'wheel', bet: amount }, async (p, at, t0, marks) => {
      await luckRef.current?.spin(p.i, t0 + (marks.peg ?? 1250));
      await wait(300);
    }, 'wheel', SAY.wheel);
  };
  const BJ_MOVE = { deal: ['deal', SAY.deal], hit: ['deal1', SAY.hit], double: ['deal1', SAY.double], split: ['deal', SAY.split], stand: ['talk', SAY.stand], insure: ['talk', null], noinsure: ['talk', null] };
  const bj = (action) => {
    if (action === 'deal') setLastBet(amount);
    const [move, words] = BJ_MOVE[action];
    play(action === 'deal' ? { game: 'blackjack', action, bet: amount } : { game: 'blackjack', action }, async (p, at) => {
      if (['deal', 'hit', 'double', 'split'].includes(action)) await at(action === 'deal' || action === 'split' ? 'card1' : 'card0', 1350);
      setDealt(p?.hand || null);
      if (p?.hand) await wait(900); // the hand is over: a beat before he reacts
    }, move, words);
  };
  // the dealer shows an Ace: he offers insurance, once a hand
  const insureOffered = useRef(null);
  useEffect(() => {
    const k = c.bj && `${c.bj.d?.[0]}:${c.bj.bet}:${c.bj.hands?.[0]?.c?.join(',')}`;
    if (c.bj?.phase === 'insure' && insureOffered.current !== k) {
      insureOffered.current = k;
      act(null, pick(SAY.insure));
    }
  }, [c.bj?.phase]); // eslint-disable-line react-hooks/exhaustive-deps -- when the phase opens

  const setAmount = (v) => setBet(Math.max(minBet, Math.min(have, Math.floor(v))));
  const addChip = (d) => { setAmount((bet >= minBet ? Math.min(bet, have) : 0) + d); sfx('chip', sound); };
  const allIn = () => { setBet(have); if (!busy) act('allIn', pick(SAY.allIn)); };
  const poke = () => { if (!busy) act('poke', pick(c.birthday && Math.random() < 0.35 ? SAY.bday : SAY.poke)); };
  const pickBj = (on) => { localStorage.setItem('casino-bj', on ? 'tables' : 'solo'); setBjTables(on); };
  const toggleMusic = () => {
    localStorage.setItem('casino-music', music ? '0' : '1');
    if (!music) act(null, 'Μαέστρο!'); // he calls the band in
    setMusic(!music);
    setVolOpen(false);
  };
  const changeVol = (v) => { setVol(v); localStorage.setItem('casino-volume', String(v)); bandRef.current?.setVolume(v); };
  useEffect(() => { // starts the band, stops it on leaving; the volume is read once here, the slider then drives the live band
    if (!music) return undefined;
    const band = playCasinoMusic({ volume: vol, onTrack: setTrack });
    bandRef.current = band;
    return () => { bandRef.current = null; band.stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [music]);
  const closeIntro = () => { setIntro(false); sessionStorage.setItem('casino-bday', '1'); };

  const tablesOn = game === 'blackjack' && bjTables && !c.bj;
  const g = GAMES.find((x) => x.id === game);
  const view = bjView(c.bj, dealt);
  const liveHand = !!c.bj;
  const lockBet = liveHand && game === 'blackjack'; // the stake is on the table until the hand ends
  const shown = lockBet ? view?.bet || amount : amount;
  const by = {}; // roulette: spot -> who has chips on it
  for (const p of rt?.players || []) for (const k of Object.keys(p.lines)) (by[k] ||= []).push({ id: p.id });
  const wins = new Set(last?.game === 'roulette' ? (last.bets || []).filter((x) => x.x > 0).map((x) => String(x.pick)) : []);
  const why = last && last.game === game ? explain(last, tables) : [];
  const result = last && last.game === game && (
    <div className={`${css.result} ${last.net > 0 ? css.win : last.net < 0 ? css.lose : css.push}`} role="status">
      <strong>{last.net > 0 ? <>Κέρδισες <b>+{fmtSnow(last.net)}</b></> : last.net < 0 ? <>Η μπάνκα κερδίζει <b>-{fmtSnow(-last.net)}</b></> : <>Ισοπαλία</>}</strong>
      {why.length > 0 && <ul className={css.why}>{why.map((w, i) => <li key={i}>{w}</li>)}</ul>}
    </div>
  );
  const dealer = (
    <div className={css.dealer}>
      <button type="button" className={css.dealerArt} onClick={poke} aria-label="Μίλα στον Handro">
        <DealerClip clip={clip} />
      </button>
      {line && <p className={css.bubble} key={line}>{line}</p>}
      <small className={css.dealerName}>Handro Giovanni · croupier</small>
    </div>
  );
  const chipRack = (forRoulette) => (
    <div className={css.rack} role="group" aria-label={forRoulette ? 'Η μάρκα στο χέρι σου' : 'Πρόσθεσε μάρκες στο ποντάρισμα'}>
      {rack.map((d, k) => (
        <button key={d} type="button" disabled={busy || (!forRoulette && lockBet) || d > have} aria-pressed={forRoulette ? chipNow === d : undefined}
          className={forRoulette && chipNow === d ? css.rackOn : ''} onClick={() => (forRoulette ? setChipV(d) : addChip(d))} title={fmtSnow(d)}>
          <Chip k={k} label={short(d)} />
        </button>
      ))}
    </div>
  );
  // the bet as a little stack of chips
  const stack = (v) => {
    const out = [];
    let left = v;
    for (let k = rack.length - 1; k >= 0 && out.length < 9; k--) while (left >= rack[k] && out.length < 9) { out.push(k); left -= rack[k]; }
    return out.reverse();
  };

  // a portal: the snow window animates with transforms, which would trap a fixed layer inside it
  return createPortal(
    <div className={`${css.hall} ${c.birthday ? css.bday : ''}`} lang="el" role="dialog" aria-modal="true" aria-label="Mike's Casino">
      <div className={css.room} aria-hidden="true" style={{ backgroundImage: `url(${A}${c.birthday ? 'hall_bday' : 'hall'}.webp)` }} />
      {c.birthday && <div className={css.bunting} aria-hidden="true">{Array.from({ length: 24 }, (_, i) => <i key={i} />)}</div>}
      <header className={css.top}>
        <div className={css.topLeft}>
          <button type="button" className={css.back} onClick={onLeave}>
            <span className="material-symbols-outlined">arrow_back</span><span>Πίσω στο χιόνι</span>
          </button>
          <button type="button" className={`${css.musicBtn} ${music ? css.musicOn : ''}`} aria-pressed={music} onClick={toggleMusic}
            title={`${music ? 'Σταμάτα' : 'Βάλε'} τη μουσική`}
            aria-label={music ? 'Σταμάτα τη μουσική' : 'Βάλε μουσική'}>
            <span className="material-symbols-outlined">{music ? 'music_note' : 'music_off'}</span>
            {music && <i className={css.eq} aria-hidden="true"><b /><b /><b /></i>}
          </button>
          {music && (
            <div className={css.volWrap}>
              <button type="button" className={`${css.musicBtn} ${volOpen ? css.volOpen : ''}`} aria-expanded={volOpen} aria-controls="casino-vol"
                onClick={() => setVolOpen((o) => !o)} title="Ένταση μουσικής" aria-label="Ένταση μουσικής">
                <span className="material-symbols-outlined">{vol === 0 ? 'volume_off' : vol < 0.4 ? 'volume_down' : 'volume_up'}</span>
              </button>
              {volOpen && (
                <div id="casino-vol" className={css.volPop} role="group" aria-label="Ένταση μουσικής">
                  <input type="range" min="0" max="1" step="0.01" value={vol} className={css.volRange}
                    onChange={(e) => changeVol(Number(e.target.value))} aria-label="Ένταση μουσικής" aria-valuetext={`${Math.round(vol * 100)}%`} />
                  <small>{track && <span>{track}</span>}<b>{Math.round(vol * 100)}%</b></small>
                </div>
              )}
            </div>
          )}
        </div>
        <div className={css.sign}>
          <span className={css.neon}>Mike&apos;s Casino</span>
          {c.birthday ? <small className={css.bdayLine}>Χρόνια Πολλά, Mike!</small> : <small>Πάρνηθα<span> · 1.000 μέτρα πάνω από την Αθήνα</span></small>}
        </div>
        <div className={css.purse} title="Το χιόνι που κρατάς: συνεχίζει να πέφτει όσο παίζεις">
          <span className="material-symbols-outlined">ac_unit</span>
          <b>{fmtSnow(liveBal)}</b>
          <small>+{fmtRate(gs.per_sec)}/s</small>
        </div>
      </header>
      {c.birthday && <p className={css.birthday}>Απόψε γιορτάζει ο Mike: το καζίνο άνοιξε για τα γενέθλιά του, <b>μόνο απόψε</b>.</p>}

      <div className={`${css.floor} ${game === 'roulette' ? css.floorFlip : ''} ${game === 'poker' ? css.floorPoker : ''} ${tablesOn ? css.floorTables : ''}`}>
        {game !== 'poker' && <aside className={css.dealerSide}>{dealer}</aside>}

        <div className={css.head}>
          <nav className={css.games} role="tablist">
            {GAMES.map((x) => (
              <button key={x.id} type="button" role="tab" aria-selected={game === x.id} className={game === x.id ? css.on : ''}
                disabled={busy || (onlyHand && x.id !== 'blackjack')} onClick={() => pickGame(x.id)}>
                <span className="material-symbols-outlined">{x.icon}</span><span>{x.name}</span>
              </button>
            ))}
          </nav>
          <div className={css.how}>
            <span className="material-symbols-outlined">info</span>
            <p>{g.how}</p>
            <button type="button" onClick={() => setRules(true)}><span className="material-symbols-outlined">menu_book</span>Κανόνες</button>
          </div>
        </div>

        <main className={`${css.table} ${css[`t_${game}`] || ''}`}>
          {game === 'slots' && tables && (
            <>
              <div className={css.machines}>
                {Object.entries(tables.slots).map(([id, m]) => (
                  <button key={id} type="button" disabled={busy} className={machine === id ? css.on : ''} onClick={() => { setMachine(id); setLast(null); }}>{m.name}</button>
                ))}
              </div>
              <SlotMachine key={machine} ref={slotRef} m={tables.slots[machine]} sound={sound} win={last?.game === 'slots' && last.net > 0} onPull={spinSlots} disabled={busy || !betOk} />
              <Paytable m={tables.slots[machine]} />
            </>
          )}

          {game === 'roulette' && (
            <>
              <div className={css.rTop}>
                <RouletteWheel ref={wheelRef} />
                {ball != null && <span className={`${css.landed} ${ball === 0 ? css.green : RED.has(ball) ? css.red : css.black}`}>{ball}</span>}
              </div>
              <RouletteBoard chips={rt?.spots || {}} draft={chips} mine={rt?.mine || {}} by={by} place={placeChip} busy={busy} ball={ball} wins={wins} rack={rack} />
              <div className={css.tableBar}>
                <span>
                  {committed > 0 && <>Έχεις ποντάρει: <b>{fmtSnow(committed)}</b>{onTable ? ' · ' : ''}</>}
                  {(onTable > 0 || !committed) && <>Έτοιμα να μπουν: <b>{fmtSnow(onTable)}</b>{onTable ? ` σε ${Object.keys(chips).length} ${Object.keys(chips).length === 1 ? 'θέση' : 'θέσεις'}` : ''}</>}
                </span>
                <button type="button" disabled={busy || !chipLog.length} onClick={undoChip}><span className="material-symbols-outlined">undo</span>Αναίρεση</button>
                <button type="button" disabled={busy || !onTable} onClick={doubleChips}><span className="material-symbols-outlined">exposure_plus_2</span>Διπλασίασε</button>
                <button type="button" disabled={busy || !lastChips || !!onTable} onClick={repeatChips}><span className="material-symbols-outlined">replay</span>Ίδια με πριν</button>
                <button type="button" disabled={busy || !onTable} onClick={clearChips}><span className="material-symbols-outlined">delete_sweep</span>Καθάρισμα</button>
              </div>
            </>
          )}

          {game === 'blackjack' && tablesOn && (
            <Suspense fallback={<p className={css.note}>...</p>}>
              <SnowBlackjackTables setGs={setGs} live={liveBal} act={act} sound={sound} Card={Card} onSolo={() => pickBj(false)} />
            </Suspense>
          )}
          {game === 'blackjack' && !tablesOn && (
            <div className={css.bjTable}>
              {!liveHand && (
                <div className={css.machines}>
                  <button type="button" className={css.on}>Μόνος με τη μπάνκα</button>
                  <button type="button" disabled={busy} onClick={() => pickBj(true)}>Τραπέζια</button>
                </div>
              )}
              <div className={css.hand}>
                <b>Η μπάνκα{view && !view.live && view.dv ? ` · ${view.dbj ? 'Blackjack' : view.dv}` : ''}</b>
                <div className={css.cards}>
                  {view ? <>{view.d.map((x, i) => <Card key={`d${i}`} c={x} i={i} />)}{view.live && <Card c={0} hidden i={1} />}</> : <span className={css.empty}>Άδειο τραπέζι</span>}
                </div>
              </div>
              <div className={css.feltText}>
                <span>BLACKJACK ΠΛΗΡΩΝΕΙ 3 ΠΡΟΣ 2</span>
                <small>Η μπάνκα σταματά στο 17 · Η ασφάλεια πληρώνει 2 προς 1</small>
              </div>
              <div className={css.hands}>
                {view ? view.hands.map((h, i) => (
                  <div key={i} className={`${css.hand} ${view.live && view.hands.length > 1 && view.at === i ? css.handOn : ''} ${h.x != null ? (h.x > 1 ? css.handWon : h.x === 1 ? '' : css.handLost) : ''}`}>
                    <b>{view.hands.length > 1 ? `Χέρι ${i + 1}` : 'Εσύ'} · {h.pv}{h.dbl ? ' · διπλό' : ''}</b>
                    <div className={css.cards}>{h.c.map((x, k) => <Card key={`p${i}${k}`} c={x} i={k} />)}</div>
                    {(h.bet || view.bet) ? <span className={css.handBet}><Chip k={chipColor((h.bet || view.bet) * (h.dbl ? 2 : 1), rack)} />{fmtSnow((h.bet || view.bet) * (h.dbl ? 2 : 1))}</span> : null /* a doubled hand carries twice its bet */}
                  </div>
                )) : <div className={css.hand}><b>Εσύ</b><span className={css.empty}>Διάλεξε ποντάρισμα και πάτα «Μοίρασε»</span></div>}
              </div>
              {view?.ins > 0 && <small className={css.insNote}>Ασφάλεια: {fmtSnow(view.ins)}</small>}
            </div>
          )}

          {game === 'wheel' && tables && (
            <div className={css.lWrap}>
              <LuckWheel ref={luckRef} n={tables.wheel.length} sound={sound} />
            </div>
          )}

          {game === 'poker' && (
            <Suspense fallback={<p className={css.note}>...</p>}>
              <SnowPoker gs={gs} setGs={setGs} live={liveBal} act={act} clips={clipInfo} sound={sound} Card={Card} dealer={dealer} />
            </Suspense>
          )}
          {game === 'poker' && <p className={css.tableFine}>{FINE}</p>}
        </main>

        {game !== 'poker' && !tablesOn && (
          <footer className={css.betBar}>
            {result}
            {game === 'roulette' ? (
              <>
                <RouletteLive rt={rt} closeIn={closeIn} nextIn={nextIn} canCancel={committed > 0 && !shut} onCancel={cancelBets} auto={auto} onAuto={toggleAuto} canAuto={!!lastChips} busy={busy} />
                <div className={css.betRow}><label>Η μάρκα στο χέρι σου</label><b className={css.betAmount}>{fmtSnow(chipNow)}</b><small>άγγιξε το τραπέζι για να την αφήσεις</small></div>
                {chipRack(true)}
              </>
            ) : (
              <>
                <div className={css.betRow}>
                  <label htmlFor="casino-bet">Ποντάρισμα</label>
                  <span className={css.betStack} aria-hidden="true">{stack(shown).map((k, i) => <Chip key={i} k={k} style={{ '--i': i }} />)}</span>
                  <b className={css.betAmount}>{fmtSnow(shown)}</b>
                  <small>από {fmtSnow(liveBal)}</small>
                </div>
                {chipRack(false)}
                <div className={css.betTools}>
                  <button type="button" disabled={busy || lockBet} onClick={() => setBet(minBet)}>Ελάχιστο</button>
                  <button type="button" disabled={busy || lockBet} onClick={() => setAmount(amount / 2)}>½</button>
                  <button type="button" disabled={busy || lockBet} onClick={() => setAmount(amount * 2)}>x2</button>
                  <button type="button" disabled={busy || lockBet || !lastBet || lastBet > have} onClick={() => setAmount(lastBet)}>Ίδιο με πριν</button>
                  <button type="button" disabled={busy || lockBet} className={css.allIn} onClick={allIn}>Όλα μέσα</button>
                </div>
                <details className={css.exact}>
                  <summary>Ακριβές ποσό</summary>
                  <input id="casino-bet" type="range" min={0} max={1000} step={1} className={css.slider}
                    value={have <= minBet ? 1000 : Math.round((Math.log(amount / minBet) / Math.log(have / minBet)) * 1000)}
                    onChange={(e) => setAmount(minBet * (Math.max(minBet, have) / minBet) ** (Number(e.target.value) / 1000))}
                    aria-valuetext={`${fmtSnow(amount)} χιόνι`} disabled={busy || lockBet} />
                </details>
              </>
            )}
            {!betOk && !lockBet && game !== 'roulette' && <small className={css.warn}>{have < minBet ? `Χρειάζεσαι τουλάχιστον ${minBet} χιόνι.` : 'Δεν έχεις τόσο χιόνι.'}</small>}
            <div className={css.go}>
              {game === 'slots' && <button type="button" disabled={busy || !betOk || !tables} onClick={spinSlots}>Τράβα τον μοχλό</button>}
              {game === 'roulette' && (
                <button type="button" disabled={busy || !onTable || onTable > have || shut} onClick={placeBets}>
                  {shut ? (!c.open ? 'Το καζίνο έκλεισε' : rt?.phase === 'result' ? 'Ο επόμενος γύρος ανοίγει σε λίγο' : 'Rien ne va plus') : onTable ? `Βάλε τα στοιχήματα · ${fmtSnow(onTable)}` : 'Ρίξε μάρκες στο τραπέζι'}
                </button>
              )}
              {game === 'wheel' && <button type="button" disabled={busy || !betOk || !tables} onClick={spinWheel}>Γύρνα τον Τροχό</button>}
              {game === 'blackjack' && (liveHand ? (view.phase === 'insure' ? (
                <>
                  <button type="button" disabled={busy || view.bet / 2 > have} onClick={() => bj('insure')}>Ασφάλεια {fmtSnow(view.bet / 2)}</button>
                  <button type="button" className={css.quiet} disabled={busy} onClick={() => bj('noinsure')}>Χωρίς ασφάλεια</button>
                </>
              ) : (
                <>
                  <button type="button" disabled={busy} onClick={() => bj('hit')}>Κάρτα</button>
                  <button type="button" disabled={busy} onClick={() => bj('stand')}>Μένω</button>
                  {view.can?.double && <button type="button" disabled={busy || view.hands[view.at].bet > have} onClick={() => bj('double')}>Διπλό</button>}
                  {view.can?.split && <button type="button" disabled={busy || view.hands[view.at].bet > have} onClick={() => bj('split')}>Χώρισμα</button>}
                </>
              )) : <button type="button" disabled={busy || !betOk || !c.open} onClick={() => bj('deal')}>Μοίρασε</button>)}
            </div>
            {c.net ? <p className={css.fine}>Απόψε: <b className={c.net > 0 ? css.winText : css.loseText}>{c.net > 0 ? '+' : '-'}{fmtSnow(Math.abs(c.net))}</b></p> : null}
            <p className={css.tableFine}>{FINE}</p>
          </footer>
        )}
      </div>

      {rules && <Rules game={game} tables={tables} onClose={() => setRules(false)} />}
      {intro && (
        <div className={css.sheetBack} role="presentation" onClick={closeIntro}>
          <section className={css.intro} role="dialog" aria-modal="true" aria-label="Χρόνια Πολλά, Mike" onClick={(e) => e.stopPropagation()}>
            <div className={css.confetti} aria-hidden="true">{Array.from({ length: 26 }, (_, i) => <i key={i} style={{ '--k': i }} />)}</div>
            <small>15 Δεκεμβρίου · Πάρνηθα</small>
            <h2>Χρόνια Πολλά, Mike!</h2>
            <p>Απόψε το <b>Mike&apos;s Casino</b> ανοίγει τις πόρτες του στην Πάρνηθα για έναν λόγο: τα γενέθλια του Mike. Μία νύχτα μόνο.</p>
            <p>Ο Handro Giovanni μοιράζει. Παίζεις με το χιόνι που κρατάς: τα κέρδη ανεβάζουν το συνολικό σου χιόνι στον πίνακα, οι απώλειες το κατεβάζουν.</p>
            <p className={css.introHouse}>Η μπάνκα κερδίζει πάντα. Σχεδόν.</p>
            <button type="button" onClick={closeIntro}>Μπες στο καζίνο</button>
          </section>
        </div>
      )}
    </div>,
    document.body,
  );
}

function Paytable({ m }) {
  const sp = m.syms.find((x) => x.id === m.special);
  return (
    <div className={css.pays}>
      {[...m.syms].sort((a, b) => b.x3 - a.x3).map((x) => (
        <span key={x.id} className={x.id === m.special ? css.paySpecial : ''}><Sym id={x.id} light className={css.payImg} /><i>×3</i><b>x{x.x3}</b></span>
      ))}
      <span className={css.paySpecial}><Sym id={sp.id} light className={css.payImg} /><i>×2</i><b>x{m.two}</b></span>
      <span className={css.paySpecial}><Sym id={sp.id} light className={css.payImg} /><i>×1</i><b>x{m.one}</b></span>
      {m.group && <span><i>3 ίδιου είδους</i><b>x{m.group}</b></span>}
    </div>
  );
}
