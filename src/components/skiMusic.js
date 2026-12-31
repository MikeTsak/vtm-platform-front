// src/components/skiMusic.js
//
// The ski run's soundtrack (user 12-31): piano-led Christmas pop for the casino's synth band
// (casinoMusic.js), no audio files. The user's model was a 115 bpm piano song in A, "very close": the tempo,
// the key, the low chords and their push, and the order of the parts (staccato riff, talking verse over a
// broken bass, punched octaves, a pulsing bar, a chorus of quick repeated notes) follow it. The melody is
// our own and quotes no existing song: keep it that way.
//
// `now` is what the run looks like, kept up to date by SnowSki.jsx:
// { go, fast (0..1), near (one fall from burning), power, over }.
import { playBand } from './casinoMusic';

const BPM = 115, FASTER = 17; // at a standstill / added at top speed
// the left hand's low chords (MIDI)
const A = [45, 49, 52], Fs = [42, 45, 49], G = [43, 47, 50], D = [38, 45, 50], Em = [40, 47, 52], E = [40, 47, 52, 56], Dm = [38, 45, 50, 53];
const part = (name, bars) => bars.map(([chord, tune], j) => ({ part: name, first: j === 0, last: j === bars.length - 1, chord, tune }));
// melody: { sixteenth: [MIDI, sixteenths long] }
const RIFF = part('riff', [
  [A, { 0: [76, 1], 4: [81, 1], 8: [85, 1], 10: [83, 1], 12: [81, 2] }],
  [A, { 0: [78, 1], 2: [81, 1], 4: [78, 1], 6: [83, 1], 8: [81, 2], 12: [73, 2] }],
  [Fs, { 0: [78, 1], 4: [81, 1], 8: [85, 1], 10: [83, 1], 12: [81, 2] }],
  [Fs, { 0: [78, 1], 2: [81, 1], 4: [83, 1], 6: [85, 1], 8: [88, 2], 12: [83, 2] }],
]);
const VERSE = part('verse', [
  [A, { 0: [73, 2], 2: [73, 2], 4: [74, 2], 6: [76, 4], 10: [73, 2], 12: [71, 3] }],
  [Fs, { 0: [69, 2], 2: [71, 2], 4: [73, 4], 8: [66, 3], 14: [69, 2] }],
  [G, { 0: [67, 2], 2: [71, 2], 4: [71, 2], 6: [74, 4], 10: [76, 2], 12: [74, 3] }],
  [Fs, { 0: [73, 2], 2: [71, 2], 4: [69, 2], 6: [66, 6], 14: [69, 2] }],
  [A, { 0: [73, 2], 2: [73, 2], 4: [74, 2], 6: [76, 4], 10: [78, 2], 12: [76, 3] }],
  [Fs, { 0: [74, 2], 2: [73, 2], 4: [69, 4], 8: [73, 3], 14: [71, 2] }],
  [G, { 0: [71, 2], 2: [74, 2], 4: [74, 2], 6: [79, 4], 10: [78, 2], 12: [74, 3] }],
  [G, { 0: [76, 2], 2: [74, 2], 4: [71, 2], 6: [69, 2], 8: [71, 6] }],
]);
const LIFT = part('lift', [
  [D, { 0: [78, 3], 4: [78, 3], 8: [76, 2], 10: [74, 4] }],
  [D, { 0: [74, 2], 2: [76, 2], 4: [78, 4], 8: [74, 3], 14: [74, 2] }],
  [Em, { 0: [79, 3], 4: [79, 3], 8: [78, 2], 10: [76, 2], 12: [79, 3] }],
  [Em, { 0: [78, 2], 2: [76, 2], 4: [79, 4], 8: [83, 6] }],
]);
const PULSE = part('pulse', [[G, { 0: [83, 6], 10: [81, 2], 12: [83, 2], 14: [80, 2] }]]);
const CHORUS = part('chorus', [
  [A, { 2: [81, 1], 3: [81, 1], 4: [81, 2], 6: [83, 2], 8: [85, 3], 11: [83, 1], 12: [81, 3] }],
  [A, { 2: [81, 1], 3: [81, 1], 4: [83, 2], 6: [81, 2], 8: [78, 2], 10: [76, 5] }],
  [Fs, { 2: [81, 1], 3: [81, 1], 4: [81, 2], 6: [83, 2], 8: [85, 2], 10: [88, 3], 14: [85, 2] }],
  [Fs, { 0: [83, 3], 3: [81, 3], 6: [78, 2], 8: [81, 6] }],
  [A, { 2: [81, 1], 3: [81, 1], 4: [81, 2], 6: [83, 2], 8: [85, 3], 11: [83, 1], 12: [81, 3] }],
  [A, { 2: [85, 1], 3: [85, 1], 4: [88, 2], 6: [85, 2], 8: [83, 2], 10: [81, 5] }],
  [D, { 2: [81, 1], 3: [81, 1], 4: [81, 2], 6: [83, 2], 8: [86, 3], 11: [85, 1], 12: [83, 3] }],
  [E, { 0: [80, 3], 3: [81, 3], 6: [83, 8] }],
]);
const HOOK = part('hook', [
  [A, { 0: [73, 3], 4: [76, 2], 6: [81, 2], 8: [80, 3], 12: [76, 3] }],
  [A, { 0: [78, 2], 2: [78, 2], 4: [76, 2], 6: [73, 4], 10: [71, 2], 12: [73, 3] }],
  [Fs, { 0: [73, 3], 4: [78, 2], 6: [81, 2], 8: [80, 3], 12: [78, 3] }],
  [Fs, { 0: [76, 2], 2: [76, 2], 4: [73, 2], 6: [69, 4], 10: [71, 2], 12: [69, 3] }],
  [A, { 0: [73, 3], 4: [76, 2], 6: [81, 2], 8: [80, 3], 12: [76, 3] }],
  [A, { 0: [78, 2], 2: [78, 2], 4: [76, 2], 6: [73, 4], 10: [76, 2], 12: [78, 3] }],
  [D, { 0: [74, 3], 4: [78, 2], 6: [81, 2], 8: [83, 3], 12: [81, 3] }],
  [Dm, { 0: [81, 2], 2: [81, 2], 4: [77, 2], 6: [74, 6] }], // the minor four: Christmas
]);
export const SONG = [...RIFF, ...VERSE, ...LIFT, ...PULSE, ...CHORUS, ...RIFF, ...HOOK, ...LIFT, ...PULSE, ...CHORUS];
const LEVEL = { riff: 0.85, verse: 1.5, lift: 1, pulse: 0.8, chorus: 0.95, hook: 0.9 };
const BROKEN = { 0: [0, 2], 2: [7, 2], 4: [12, 8], 12: [12, 4] }; // the verse's left hand: root, fifth, octave, octave

export function skiTrack(now) {
  let k = 0, ended = false; // k = sixteenths into the song; it waits for the countdown
  return {
    title: 'Κατάβαση', bpm: BPM, div: 4, swing: 0, laps: Infinity, lap: SONG.length * 16, trim: 0.8,
    tempo: () => BPM + FASTER * now.fast,
    play(n, t, i) {
      if (now.over) { // the sun: one last chord, left to ring
        if (!ended) { i.crash(t); i.kick(t, 0.9); i.keys(t, [26, ...Dm], 1.2, 14); [74, 77, 81, 86].forEach((m, j) => { i.keys(t + j * 0.09, [m], 1, 12); i.bell(t + j * 0.09, m, 0.7); }); }
        ended = true;
        return;
      }
      if (!now.go) { // 3, 2, 1 (and again after a pause): sleigh bells only, then in on a full bar
        k = Math.ceil(k / 16) * 16;
        if (n % 4 === 0) { i.sleigh(t, 2); i.bell(t, n % 16 ? 76 : 81, 1.2); }
        return;
      }
      const s = k % 16, { chord, part: name, first, last, tune } = SONG[Math.floor(k / 16) % SONG.length];
      const loud = name === 'chorus', root = chord[0];
      k += 1;
      if (s === 0) i.level(t, LEVEL[name]);
      // drums: they leave the verse to the piano
      if (name === 'pulse') { i.snare(t, 0.12 + s * 0.045); if (s % 4 === 0) i.kick(t, 0.9); } else if (name === 'verse') { if (s === 0 || s === 8) i.kick(t, 0.45); if (s % 4 === 2) i.hat(t, 0.5, false); } else {
        if (s === 0 || s === 6 || (loud && s === 8)) i.kick(t, s === 0 ? 0.9 : 0.7);
        if (s === 4 || s === 12) i.snare(t, loud ? 1 : 0.7);
        if (s % 2 === 0) i.hat(t, s % 4 ? 0.9 : 0.5, loud && s === 14);
        if (last && s > 12) i.snare(t, 0.4);
      }
      if (s === 0 && first && (loud || name === 'riff')) i.crash(t);
      if (s % 4 === 0 && name !== 'verse') i.sleigh(t, s % 8 ? 1 : 0.6);
      if (now.near && s % 2) i.hat(t, 0.8, false); // one fall left: the hats run
      // the left hand, with the bass guitar under it
      if (name === 'pulse') { i.keys(t, [root, root + 12], s % 4 ? 0.6 : 0.9, 1); if (s % 2 === 0) i.bass(t, root, 1.6); } else if (name === 'verse') { const b = BROKEN[s]; if (b) i.keys(t, [root + b[0]], 1, b[1]); } else if (name === 'lift') { if (s === 0 || s === 3 || s === 6 || s === 10) { i.keys(t, [root, root + 12], 1, 2); i.bass(t, root, 1.4); } } else if (s === 0 || s === 6 || s === 12) { // long, short, short
        const len = s === 12 ? 3 : 5;
        i.keys(t, chord, 0.9, len);
        i.bass(t, root, len);
        if (loud) i.horns(t, chord.map((m) => m + 12), len);
      }
      // the tune: the right hand; bells double the riff, a synth sings along in the chorus
      const note = tune[s];
      if (note) {
        i.keys(t, loud || name === 'lift' ? [note[0], note[0] - 12] : [note[0]], 1.3, note[1]);
        if (name === 'riff') i.bell(t, note[0], 0.8);
        if (loud || name === 'hook') i.lead(t, note[0], note[1]);
        if (loud && k > SONG.length * 8) i.bell(t, note[0], 0.6); // the second chorus
      }
      if (now.power && s % 2) i.bell(t, chord[(s >> 1) % 3] + 36, 0.35); // a power-up: sparkles on top
    },
  };
}

export const playSkiMusic = (now, ac) => playBand({ volume: 0.52, tracks: [skiTrack(now)], ac });
