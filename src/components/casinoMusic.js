// src/components/casinoMusic.js
//
// Mike's Casino's soundtrack: a small WebAudio band (like snowSynth.js: no audio files) playing a
// playlist that loops. Every tune is this file's own writing:
//  - "Snowbound Stomp" and "Lucky Streak": hot-jazz swing (triplet eighths, ride cymbal, walking bass,
//    Charleston piano, sax-section stabs, a clarinet/sax-ish lead), written in the spirit of big-band
//    casino jazz. They quote no existing melody.
//  - the funk groove "When you are high on funk" (104 bpm, E minor), kept from the first version. Its
//    title is the user's; the notes are not taken from any score.
// createBand() schedules onto any AudioContext (the real one, or an OfflineAudioContext for a render);
// playBand() is the live one: it starts the band and hands back { stop, setVolume }. The ski run plays its
// own tune with it (skiMusic.js).
const VOL = 0.45; // master gain with the slider full; it is squared, so the default 0.7 sits at the old 0.22
export const DEFAULT_VOLUME = 0.7;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const fold = (m, lo, hi) => { while (m < lo) m += 12; while (m > hi) m -= 12; return m; };

// ── chords, for the swing tunes: pitch class over C + quality ────────────────────────────────
const IV = { m7: [0, 3, 7, 10], 7: [0, 4, 7, 10], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9], m7b5: [0, 3, 6, 10] };
// the chord as four notes inside one octave from lo; skipRoot leaves the bass to the bass
const voice = (pc, q, lo, skipRoot) => (skipRoot ? IV[q].slice(1) : IV[q]).map((i) => fold(lo + pc + i, lo, lo + 11)).sort((a, b) => a - b);

// one swing tune: 16 bars of 4/4, 12 steps (triplet eighths) a bar; chords[bar] = [pc, quality];
// melody[bar] = { step: [MIDI, steps long] }. Step 0, 3, 6, 9 are the beats; 2 and 5 and 8 and 11 the swung "ands".
function swingTune({ title, bpm, laps, chords, melody }) {
  return {
    title, bpm, div: 3, swing: 0, laps, lap: 192, trim: 0.67, // trim: the swing kit is hotter than the funk one
    play(n, t, i) {
      const s = n % 12;
      const beat = s / 3 | 0;
      const bar = Math.floor(n / 12) % 16;
      const lap = Math.floor(n / 192);
      const [pc, q] = chords[bar];
      const npc = chords[(bar + 1) % 16][0];
      const tones = IV[q];
      // drums: spang-a-lang on the ride, the foot chick on 2 and 4, a feathered kick, a roll to close each half
      if (s % 3 === 0) { i.ride(t, beat % 2 ? 0.8 : 1); i.kick(t, 0.2); }
      if (s === 5 || s === 11) i.ride(t, 0.6);
      if (s === 3 || s === 9) i.hat(t, 0.9, false);
      if (s === 8 && bar % 2) i.snare(t, 0.1); // a ghost
      if (bar % 8 === 7 && s >= 6 && s !== 7) i.snare(t, 0.28 + (s - 6) * 0.08);
      if (s === 0 && (bar === 8 || (bar === 0 && lap > 0))) i.crash(t);
      // walking bass: root, third, fifth, then a half step into the next chord
      if (s % 3 === 0) {
        const root = 36 + pc;
        const approach = 36 + npc + (bar % 2 ? 1 : -1);
        const walk = [root, root + (bar % 2 ? tones[2] : tones[1]), root + (bar % 2 ? tones[1] : tones[2]), approach];
        i.upright(t, fold(walk[beat], 33, 50), 3);
      }
      // piano: the Charleston, on 1 and the "and" of 2
      if (s === 0 || s === 5) i.piano(t, voice(pc, q, 53, true), s === 0 ? 0.8 : 1);
      // the sax section: stabs over the first half, long swells under the second, a shout into each turn
      const sec = voice(pc, q, 60);
      if (bar < 8 && bar % 2 && s === 5) i.horns(t, sec, 1);
      if (bar === 7 && s === 11) i.horns(t, sec, 1);
      if (bar >= 8 && bar % 2 === 0 && s === 0) i.horns(t, sec, lap ? 9 : 10);
      if (bar >= 8 && lap && bar % 2 && s === 5) i.horns(t, sec, 1);
      if (bar === 15 && (s === 9 || s === 11)) i.horns(t, sec, 1);
      // the tune
      const note = melody[bar]?.[s];
      if (note) i.sax(t, note[0], note[1]);
    },
  };
}

// C minor, ragtime-ish: a minor-key A (i, iv, ii-half-dim, V) and a brighter B (bIII, bVI)
const STOMP = swingTune({
  title: '«Snowbound Stomp»', bpm: 160, laps: 3,
  chords: [
    [0, 'm7'], [0, 'm7'], [5, 'm7'], [5, 'm7'], [0, 'm7'], [2, 'm7b5'], [7, '7'], [7, '7'],
    [3, '6'], [3, '6'], [8, '6'], [8, '6'], [2, 'm7b5'], [7, '7'], [0, 'm7'], [7, '7'],
  ],
  melody: [
    { 0: [67, 2], 2: [72, 1], 3: [75, 2], 5: [74, 1], 6: [72, 3], 9: [71, 3] },
    { 0: [72, 6], 9: [67, 2], 11: [71, 1] },
    { 0: [77, 2], 2: [75, 1], 3: [72, 2], 5: [68, 1], 6: [72, 3], 9: [77, 3] },
    { 0: [77, 3], 3: [76, 3], 6: [75, 3], 9: [74, 3] }, // the chromatic crawl
    { 0: [67, 2], 2: [72, 1], 3: [75, 2], 5: [74, 1], 6: [79, 3], 9: [77, 3] },
    { 0: [77, 2], 2: [74, 1], 3: [72, 2], 5: [69, 1], 6: [72, 3], 9: [69, 3] },
    { 0: [71, 2], 2: [74, 1], 3: [77, 2], 5: [74, 1], 6: [71, 3], 9: [68, 3] },
    { 0: [67, 5], 6: [71, 2], 8: [74, 1], 9: [77, 2], 11: [74, 1] },
    { 0: [79, 3], 3: [82, 2], 5: [79, 1], 6: [75, 3], 9: [79, 3] },
    { 0: [82, 3], 3: [79, 3], 6: [75, 2], 8: [77, 1], 9: [79, 3] },
    { 0: [80, 3], 3: [84, 2], 5: [80, 1], 6: [77, 3], 9: [80, 3] },
    { 0: [84, 3], 3: [80, 3], 6: [77, 2], 8: [75, 1], 9: [77, 3] },
    { 0: [77, 2], 2: [74, 1], 3: [77, 2], 5: [74, 1], 6: [72, 3], 9: [74, 3] },
    { 0: [74, 3], 3: [77, 3], 6: [79, 3], 9: [80, 3] },
    { 0: [79, 6], 6: [75, 2], 8: [74, 1], 9: [72, 3] },
    { 8: [67, 1], 9: [71, 1], 10: [74, 1] }, // the triplet run back to the top
  ],
});

// F major, lighter: a bouncing A, then a B that borrows the minor four
const LUCKY = swingTune({
  title: '«Lucky Streak»', bpm: 138, laps: 3,
  chords: [
    [5, '6'], [2, '7'], [7, 'm7'], [0, '7'], [5, '6'], [2, 'm7'], [7, 'm7'], [0, '7'],
    [10, '6'], [10, 'm6'], [5, '6'], [2, '7'], [7, 'm7'], [0, '7'], [5, '6'], [0, '7'],
  ],
  melody: [
    { 0: [72, 2], 2: [77, 1], 3: [81, 2], 5: [77, 1], 6: [79, 3], 9: [77, 3] },
    { 0: [74, 2], 2: [78, 1], 3: [81, 2], 5: [78, 1], 6: [81, 3], 9: [78, 3] },
    { 0: [79, 2], 2: [82, 1], 3: [79, 2], 5: [77, 1], 6: [74, 3], 9: [70, 3] },
    { 0: [72, 3], 3: [76, 3], 6: [79, 3], 9: [82, 3] },
    { 0: [81, 3], 3: [84, 3], 6: [81, 2], 8: [79, 1], 9: [77, 3] },
    { 3: [81, 3], 6: [77, 3], 9: [74, 3] },
    { 0: [74, 2], 2: [77, 1], 3: [79, 2], 5: [82, 1], 6: [79, 3], 9: [77, 3] },
    { 0: [76, 5], 6: [72, 3], 9: [70, 3] },
    { 0: [82, 3], 3: [86, 2], 5: [82, 1], 6: [79, 3], 9: [82, 3] },
    { 0: [82, 3], 3: [85, 2], 5: [82, 1], 6: [79, 3], 9: [77, 3] },
    { 0: [77, 2], 2: [81, 1], 3: [84, 3], 6: [81, 3], 9: [77, 3] },
    { 0: [78, 2], 2: [81, 1], 3: [84, 2], 5: [81, 1], 6: [78, 3], 9: [74, 3] },
    { 0: [79, 3], 3: [82, 3], 6: [86, 3], 9: [82, 3] },
    { 0: [84, 3], 3: [82, 3], 6: [79, 3], 9: [76, 3] },
    { 0: [77, 6], 6: [81, 2], 8: [79, 1], 9: [77, 3] },
    { 8: [72, 1], 9: [76, 1], 10: [79, 1], 11: [82, 1] },
  ],
});

// ── the funk groove (104 bpm, swung sixteenths, E minor) ──────────────────────────────────────
// the chords: bass root (MIDI) and the clav/horn voicing
const CH = {
  Em: [40, [67, 71, 74]], // Em9 without the root: G B D
  A: [45, [67, 71, 73]], // A9: G B C#
  C: [36, [64, 67, 71]], // Cmaj7: E G B
  Bm: [47, [62, 66, 69]], // D F# A
  B7: [47, [63, 69, 74]], // B7#9: D# A D
};
const FORM = ['Em', 'Em', 'Em', 'Em', 'A', 'A', 'Em', 'Em', 'C', 'C', 'Bm', 'Bm', 'C', 'C', 'B7', 'B7'];
// one bar of bass, step -> [semitones over the root, sixteenths long, 1 = popped, 2 = dead note]
const BASS = { 0: [0, 2], 2: [0, 1, 2], 3: [12, 1, 1], 6: [0, 1], 7: [3, 1], 8: [5, 2], 10: [0, 1], 11: [0, 1, 2], 13: [10, 1], 14: [12, 1, 1], 15: [7, 1] };
const CLAV = [2, 5, 7, 10, 13];
// the hook over the bridge, bar of the bridge -> step -> [MIDI, sixteenths]
const HOOK = [
  { 0: [71, 2], 2: [74, 1], 3: [76, 3], 6: [74, 1], 7: [71, 3], 12: [67, 2], 14: [69, 2] },
  { 0: [71, 6], 8: [64, 2], 10: [67, 2], 12: [69, 2], 14: [71, 2] },
  { 0: [74, 2], 2: [71, 1], 3: [74, 3], 6: [76, 2], 8: [78, 6], 14: [76, 2] },
  { 0: [74, 4], 4: [71, 2], 6: [69, 2], 8: [66, 8] },
  null, null, // the first two bars again
  { 0: [75, 2], 2: [78, 2], 4: [81, 4], 8: [78, 2], 10: [75, 2], 12: [71, 4] },
  { 0: [69, 2], 2: [71, 2], 4: [75, 4], 8: [71, 8] },
];
const FUNK = {
  title: '«Mike\'s Cazino: When you are high on funk», του Michail Tsakiroglou',
  bpm: 104, div: 4, swing: 0.14, laps: 2, lap: 256, trim: 1, // the lead hook joins from the second lap
  play(n, t, i) {
    const { kick, snare, hat, bass, clav, horns, lead } = i;
    const s = n % 16;
    const bar = Math.floor(n / 16) % 16;
    const lap = Math.floor(n / 256);
    const [root, voicing] = CH[FORM[bar]];
    const fill = bar % 8 === 7 && s >= 12; // the last beat of each half: the snare rolls in
    // drums
    if (s === 0 || s === 10 || (s === 3 && bar % 2) || (s === 7 && bar % 4 === 3)) kick(t, s === 0 ? 0.95 : 0.75);
    if (fill) snare(t, 0.35 + (s - 12) * 0.15);
    else if (s === 4 || s === 12) snare(t, 1);
    else if (s === 7 || s === 9 || s === 15) snare(t, 0.18); // ghost notes
    if (!fill) hat(t, s % 4 === 2 ? 1 : s % 2 ? 0.45 : 0.75, s === 14 && bar % 2 === 1);
    // bass
    const b = BASS[s];
    if (b && !(fill && s > 12)) bass(t, root + b[0], b[1], b[2]);
    if (fill && s === 14) bass(t, root + 7, 1, 1);
    // clav: the A section always, the bridge on the second lap
    if (CLAV.includes(s) && (bar < 8 || lap % 2)) clav(t, voicing, s === 2 || s === 10 ? 1 : 0.7);
    // horns: hits that close the vamp, swells over the bridge
    if (bar === 3 && (s === 12 || s === 14)) horns(t, CH.A[1], 1);
    if (bar === 7 && (s === 10 || s === 12 || s === 14)) horns(t, CH.Em[1], 1);
    if (bar >= 8 && bar % 2 === 0 && s === 0) horns(t, voicing, lap ? 3 : 6);
    if (bar === 15 && s === 8) horns(t, voicing, 6);
    // the hook, from the second lap on
    if (lap > 0 && bar >= 8) {
      const h = HOOK[bar - 8] || HOOK[bar - 12];
      const note = h?.[s];
      if (note) lead(t, note[0], note[1]);
    }
  },
};

export const TRACKS = [STOMP, LUCKY, FUNK];

// ── the band ──────────────────────────────────────────────────────────────────────────────────
// createBand(ac, { volume, onTrack, track, tracks }): schedule(horizon) plays everything that starts before
// `horizon` (seconds on ac's clock) and moves on to the next tune once a tune has had its laps.
export function createBand(ac, { volume = DEFAULT_VOLUME, onTrack, track = 0, tracks = TRACKS } = {}) {
  const vol = ac.createGain(); // the slider
  const master = ac.createGain(); // everything plays into this one: each tune's own level trim
  const comp = ac.createDynamicsCompressor();
  vol.gain.value = 0;
  const setVolume = (v, fast) => vol.gain.setTargetAtTime(VOL * Math.max(0, Math.min(1, v)) ** 2, ac.currentTime, fast ? 0.03 : 0.4);
  setVolume(volume);
  master.connect(vol).connect(comp).connect(ac.destination);
  let STEP = 0.1; // a step of the tune now playing: set by setTrack
  // a dotted-eighth slapback for the clav, the piano and the leads
  const delay = ac.createDelay(1);
  const fb = ac.createGain();
  const dlp = ac.createBiquadFilter();
  const send = ac.createGain();
  fb.gain.value = 0.28;
  dlp.type = 'lowpass'; dlp.frequency.value = 2400;
  send.gain.value = 0.35;
  send.connect(delay).connect(dlp).connect(fb).connect(delay);
  dlp.connect(master);
  const noise = ac.createBuffer(1, ac.sampleRate * 0.6, ac.sampleRate);
  const nd = noise.getChannelData(0);
  for (let k = 0; k < nd.length; k++) nd[k] = Math.random() * 2 - 1;

  const env = (g, t, peak, attack, hold, release) => {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.setValueAtTime(peak, t + attack + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
    return t + attack + hold + release + 0.02;
  };
  const osc = (type, f, t, end, dest) => {
    const o = ac.createOscillator();
    o.type = type; o.frequency.setValueAtTime(f, t);
    o.connect(dest); o.start(t); o.stop(end);
    return o;
  };
  const filter = (type, f, q, dest) => {
    const b = ac.createBiquadFilter();
    b.type = type; b.frequency.value = f; b.Q.value = q;
    b.connect(dest);
    return b;
  };
  const hiss = (t, len, dest) => {
    const s = ac.createBufferSource();
    s.buffer = noise; s.connect(dest); s.start(t, Math.random() * 0.2, len);
  };
  const out = (...to) => { const g = ac.createGain(); for (const d of [master, ...to]) g.connect(d); return g; };

  // the kit
  const kick = (t, v) => {
    const g = out();
    const end = env(g, t, v, 0.002, 0.02, 0.26);
    const o = osc('sine', 150, t, end, g);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.12);
  };
  const snare = (t, v) => {
    const g = out();
    env(g, t, v * 0.5, 0.001, 0.01, 0.15);
    hiss(t, 0.2, filter('bandpass', 1900, 0.7, g));
    const b = out();
    osc('triangle', 190, t, env(b, t, v * 0.32, 0.001, 0.005, 0.07), b);
  };
  let openHat = null;
  const hat = (t, v, open) => {
    if (openHat) { openHat.gain.cancelScheduledValues(t); openHat.gain.setTargetAtTime(0.0001, t, 0.008); openHat = null; } // the closed hat chokes the open one
    const g = out();
    env(g, t, v * 0.16, 0.001, 0, open ? 0.28 : 0.035);
    hiss(t, open ? 0.32 : 0.06, filter('highpass', 7200, 0.5, g));
    if (open) openHat = g;
  };
  const ride = (t, v) => { // a ride cymbal: bright noise with a long, soft tail
    const g = out();
    env(g, t, v * 0.1, 0.001, 0.01, 0.4);
    hiss(t, 0.42, filter('highpass', 5200, 0.6, g));
  };
  const crash = (t) => {
    const g = out();
    env(g, t, 0.22, 0.002, 0.05, 0.55);
    hiss(t, 0.58, filter('highpass', 3600, 0.5, g));
  };
  // the funk bass: a sawtooth through a plucked filter; popped notes brighter, dead notes a thud
  const bass = (t, m, len, kind) => {
    const g = out();
    const dead = kind === 2;
    const end = env(g, t, dead ? 0.12 : 0.34, 0.004, dead ? 0.01 : len * STEP * 0.8, 0.05);
    const lp = filter('lowpass', 300, dead ? 1 : 7, g);
    lp.frequency.setValueAtTime(dead ? 500 : kind === 1 ? 3400 : 1700, t);
    lp.frequency.exponentialRampToValueAtTime(dead ? 200 : 320, t + 0.13);
    osc('sawtooth', hz(m), t, end, lp);
    osc('square', hz(m - 12), t, end, filter('lowpass', 220, 0.5, g)); // the weight under it
  };
  // the upright: a round, short pluck, mostly fundamental
  const upright = (t, m, len) => {
    const g = out();
    const end = env(g, t, 0.46, 0.006, len * STEP * 0.5, 0.12);
    const lp = filter('lowpass', 900, 0.8, g);
    lp.frequency.setValueAtTime(1300, t);
    lp.frequency.exponentialRampToValueAtTime(420, t + 0.14);
    osc('triangle', hz(m), t, end, lp);
    osc('sine', hz(m), t, end, g);
  };
  // the funk clav: bright, quick, choppy
  const clav = (t, notes, v) => {
    for (const m of notes) {
      const g = out(send);
      const end = env(g, t, 0.05 * v, 0.002, 0.03, 0.09);
      const lp = filter('lowpass', 900, 5, g);
      lp.frequency.setValueAtTime(4200, t);
      lp.frequency.exponentialRampToValueAtTime(900, t + 0.09);
      osc('square', hz(m), t, end, lp);
    }
  };
  // the piano: a struck, mellow chord that dies away
  const piano = (t, notes, v) => {
    for (const m of notes) {
      const g = out(send);
      const end = env(g, t, 0.05 * v, 0.003, 0.02, 0.34);
      const lp = filter('lowpass', 3400, 0.7, g);
      lp.frequency.setValueAtTime(3400, t);
      lp.frequency.exponentialRampToValueAtTime(1100, t + 0.25);
      osc('triangle', hz(m), t, end, lp);
      osc('sine', hz(m) * 2, t, end, lp);
    }
  };
  // the horns: two detuned saws a voice, the filter opening as they swell
  const horns = (t, notes, len) => {
    for (const m of [...notes, notes[0] - 12]) {
      const g = out();
      const end = env(g, t, 0.045, 0.025, len * STEP * 0.7, 0.09);
      const lp = filter('lowpass', 700, 1.5, g);
      lp.frequency.setValueAtTime(700, t);
      lp.frequency.exponentialRampToValueAtTime(3000, t + 0.06);
      lp.frequency.exponentialRampToValueAtTime(1500, t + 0.06 + len * STEP);
      for (const d of [-7, 7]) osc('sawtooth', hz(m), t, end, lp).detune.value = d;
    }
  };
  const vibrato = (o, t, end, len) => {
    if (len < 3) return;
    const lfo = ac.createOscillator();
    const depth = ac.createGain();
    lfo.frequency.value = 5.6; depth.gain.value = 0;
    depth.gain.setValueAtTime(0, t + 0.15);
    depth.gain.linearRampToValueAtTime(9, t + 0.35);
    lfo.connect(depth).connect(o.detune); lfo.start(t); lfo.stop(end);
  };
  // the funk lead: a saw with a little vibrato once the note settles
  const lead = (t, m, len) => {
    const g = out(send);
    const end = env(g, t, 0.07, 0.01, len * STEP * 0.85, 0.08);
    vibrato(osc('sawtooth', hz(m), t, end, filter('lowpass', 2600, 2, g)), t, end, len);
  };
  // the swing lead: a reedy saw and square pair, a breath of air on the attack, a late vibrato
  const sax = (t, m, len) => {
    const g = out(send);
    const end = env(g, t, 0.075, 0.012, len * STEP * 0.8, 0.07);
    const lp = filter('lowpass', 2300, 1.4, g);
    lp.frequency.setValueAtTime(3400, t);
    lp.frequency.exponentialRampToValueAtTime(2000, t + 0.1);
    const o = osc('sawtooth', hz(m), t, end, lp);
    osc('square', hz(m), t, end, lp).detune.value = 5;
    const air = out();
    env(air, t, 0.02, 0.004, 0.01, 0.05);
    hiss(t, 0.07, filter('bandpass', 2600, 1, air));
    vibrato(o, t, end, len);
  };
  // a pop piano (the ski run): bright on the hammer, darker as it rings, cut when the key comes up
  const keys = (t, notes, v, len) => { // one filter for the whole chord: cheap enough for phones
    const g = out(send), low = hz(Math.min(...notes));
    const held = Math.max(0.09, len * STEP * 0.95), end = t + held + 0.14;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.1 * v, t + 0.003);
    g.gain.setTargetAtTime(0.02 * v, t + 0.003, 0.28);
    g.gain.setTargetAtTime(0.0001, t + held, 0.03);
    const lp = filter('lowpass', 900, 0.6, g);
    lp.frequency.setValueAtTime(Math.min(9000, low * 9 + 1500), t);
    lp.frequency.exponentialRampToValueAtTime(Math.min(4000, low * 3 + 500), t + 0.3);
    for (const m of notes) osc('sawtooth', hz(m), t, end, lp);
    osc('triangle', hz(notes[0]), t, end, lp);
  };
  // a glockenspiel, and a shake of sleigh bells (the ski run)
  const bell = (t, m, v) => {
    for (const [x, peak, ring] of [[1, 0.16, 0.7], [2, 0.05, 0.4], [5.4, 0.02, 0.1]]) {
      const g = out(send);
      osc('sine', hz(m) * x, t, env(g, t, peak * v, 0.002, 0.01, ring), g);
    }
  };
  const sleigh = (t, v) => {
    const g = out();
    env(g, t, 0.5 * v, 0.004, 0.01, 0.11);
    hiss(t, 0.14, filter('bandpass', 8200, 3, g));
  };
  const level = (t, v) => master.gain.setTargetAtTime(v, t, 0.03); // a tune's own loud and soft parts
  const ins = { level, kick, snare, hat, ride, crash, bass, upright, clav, piano, horns, lead, sax, keys, bell, sleigh };

  let ti = 0, tr = tracks[0], step = 0, played = 0, next = ac.currentTime + 0.15;
  const setTrack = (k, at) => {
    ti = k % tracks.length; tr = tracks[ti]; step = 0;
    STEP = 60 / tr.bpm / tr.div;
    delay.delayTime.setValueAtTime(60 / tr.bpm * 0.75, at); // a dotted eighth
    master.gain.setValueAtTime(tr.trim, at);
    if (onTrack) onTrack(tr.title);
  };
  setTrack(track, ac.currentTime);
  return {
    setVolume,
    // steps played so far over every tune: the loop's clock, for a check that nothing restarts it
    get played() { return played; },
    schedule(horizon) {
      while (next < horizon) {
        if (step >= tr.laps * tr.lap) setTrack(ti + 1, next);
        if (tr.tempo) { STEP = 60 / tr.tempo() / tr.div; delay.delayTime.setTargetAtTime(STEP * 3, next, 0.5); }
        tr.play(step, next + (step % 2 ? STEP * tr.swing : 0), ins);
        next += STEP; step++; played++;
      }
    },
    close() {
      vol.gain.cancelScheduledValues(ac.currentTime);
      vol.gain.setTargetAtTime(0, ac.currentTime, 0.12);
    },
    disconnect() { comp.disconnect(); },
  };
}

// The live band: { volume (0..1), onTrack(title), tracks, ac } -> { stop, setVolume }. `ac`: an audio context
// that a tap has already opened, borrowed and left open; without it the band has its own.
export function playBand({ volume = DEFAULT_VOLUME, onTrack, tracks, ac: lent } = {}) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return { stop() {}, setVolume() {} };
  const ac = lent || new AC();
  const band = createBand(ac, { volume, onTrack, tracks });
  const tick = () => band.schedule(ac.currentTime + 0.2);
  const timer = setInterval(tick, 25);
  tick();
  // browsers start audio only from a tap: if this came too late for one, the next tap wakes it
  const wake = () => { if (ac.state === 'suspended') ac.resume(); };
  window.addEventListener('pointerdown', wake, true);
  wake();
  // a hidden tab pauses the band
  const vis = () => { if (document.hidden) ac.suspend(); else wake(); };
  document.addEventListener('visibilitychange', vis);
  return {
    setVolume: (v) => band.setVolume(v, true),
    stop() {
      clearInterval(timer);
      window.removeEventListener('pointerdown', wake, true);
      document.removeEventListener('visibilitychange', vis);
      band.close();
      if (lent) { wake(); setTimeout(() => band.disconnect(), 600); } else setTimeout(() => ac.close().catch(() => {}), 600);
    },
  };
}
