// src/components/snowSynth.js
//
// The snow game's sounds, synthesized with WebAudio: no audio files, no
// licences. Created on first use (always inside a user gesture, which browsers
// require before audio can play).
let synth = null;

function make() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ac = new AC();
  const noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.09), ac.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;

  const tone = (freq, at, len, vol, type = 'sine') => {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g).connect(ac.destination);
    o.start(at); o.stop(at + len + 0.02);
  };
  // noise through a filter that slides from one pitch to another
  const sweep = (f1, f2, len, vol, at = ac.currentTime) => {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; s.playbackRate.value = 0.09 / len; f.type = 'bandpass'; f.Q.value = 1.1; g.gain.value = vol;
    f.frequency.setValueAtTime(f1, at); f.frequency.exponentialRampToValueAtTime(f2, at + len);
    s.connect(f).connect(g).connect(ac.destination);
    s.start(at);
  };
  return {
    crunch() { // a scoop: band-passed noise burst
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = noise; f.type = 'bandpass'; f.frequency.value = 700 + Math.random() * 900; f.Q.value = 0.9;
      g.gain.value = 0.28;
      s.connect(f).connect(g).connect(ac.destination);
      s.start();
    },
    // the ski run (snowSki3d.js): skis cutting across, a near miss, a ρόδι bursting, fireworks far away
    carve() { sweep(1500, 500, 0.14, 0.09); },
    swish() { sweep(700, 3400, 0.2, 0.2); },
    splat() { sweep(900, 240, 0.09, 0.2); },
    boom() {
      const t = ac.currentTime;
      [0, 0.24, 0.46].forEach((d, i) => { tone(70 - i * 6, t + d, 0.35, 0.16, 'triangle'); sweep(2600, 700, 0.09, 0.06, t + d + 0.05); });
    },
    chime() { // bought a tool
      const t = ac.currentTime;
      [1046.5, 1318.5, 1568].forEach((f, i) => tone(f, t + i * 0.07, 0.5, 0.11));
    },
    chip() { // a casino chip set down on the felt
      const t = ac.currentTime;
      tone(2600, t, 0.04, 0.07, 'triangle');
      tone(1900, t + 0.025, 0.05, 0.05, 'triangle');
    },
    thunk() { // a slot reel hitting its stop: a low knock and a click
      const t = ac.currentTime;
      tone(150, t, 0.09, 0.16, 'triangle');
      tone(1200, t, 0.025, 0.04, 'square');
    },
    // Κάλαντα (SnowCarols.jsx): a music-box voice for the tune, the caroller's triangle, a knock, a miss
    note(p, len = 0.4) {
      const t = ac.currentTime;
      const f = 440 * 2 ** ((p - 69) / 12);
      const ring = Math.min(1.4, Math.max(0.25, len * 1.6));
      tone(f, t, ring, 0.16);
      tone(f * 2, t, ring * 0.5, 0.05);
      tone(f * 3, t, 0.08, 0.02, 'triangle');
    },
    triangle() {
      const t = ac.currentTime;
      [2960, 4350, 6120].forEach((f, i) => tone(f, t, 0.9 - i * 0.2, 0.022));
    },
    // The παρέα's four voices (SnowCarols.jsx), each at time `at` (ac.currentTime + seconds) so a whole
    // performance can be laid out ahead: the melody's music box, a soft second voice, a plucked
    // bass, the τρίγωνο. `vol` scales them (the accompaniment plays under the player's own part).
    voice(part, p, len = 0.4, at = ac.currentTime, vol = 1) {
      const f = 440 * 2 ** ((p - 69) / 12);
      if (part === 'triangle' || !p) {
        [2960, 4350, 6120].forEach((x, i) => tone(x, at, 0.9 - i * 0.2, 0.03 * vol));
      } else if (part === 'bass') {
        const ring = Math.min(1.1, Math.max(0.25, len * 1.2));
        tone(f, at, ring, 0.22 * vol, 'triangle');
        tone(f * 2, at, 0.12, 0.05 * vol, 'square');
      } else if (part === 'second') {
        const ring = Math.min(1.8, Math.max(0.3, len * 1.3));
        tone(f, at, ring, 0.1 * vol);
        tone(f * 2.003, at, ring * 0.6, 0.03 * vol);
      } else {
        const ring = Math.min(1.4, Math.max(0.25, len * 1.6));
        tone(f, at, ring, 0.16 * vol);
        tone(f * 2, at, ring * 0.5, 0.05 * vol);
        tone(f * 3, at, 0.08, 0.02 * vol, 'triangle');
      }
    },
    ac,
    now() { return ac.currentTime; },
    close() { ac.close(); },
    resume() { if (ac.state === 'suspended') ac.resume(); },
    knock() {
      const t = ac.currentTime;
      [0, 0.17, 0.34].forEach((d) => { tone(95, t + d, 0.12, 0.3, 'triangle'); tone(240, t + d, 0.03, 0.06, 'square'); });
    },
    miss() {
      const t = ac.currentTime;
      tone(110, t, 0.22, 0.12, 'sawtooth');
      tone(116, t, 0.22, 0.08, 'sawtooth');
    },
    jingle() { // caught a golden snowflake: sleigh bells
      const t = ac.currentTime;
      [1318.5, 1568, 1760, 2093, 2637].forEach((f, i) => {
        tone(f, t + i * 0.08, 0.32, 0.07, 'triangle');
        tone(f * 2.01, t + i * 0.08, 0.1, 0.025, 'square');
      });
    },
  };
}

export function sfx(name, on) {
  if (!on) return;
  if (!synth) synth = make();
  synth?.resume();
  if (synth?.[name]) synth[name]();
}

// The context the sounds play on, already opened by a tap: the ski run's music shares it (skiMusic.js).
export function audio() {
  if (!synth) synth = make();
  synth?.resume();
  return synth?.ac;
}

// One note of a carol (midi pitch, length in seconds).
export function playNote(p, len, on) {
  if (!on) return;
  if (!synth) synth = make();
  synth?.note(p, len);
}

// One note of a part (SnowCarols.jsx): now, or `delay` seconds from now.
export function playVoice(part, p, len, on, delay = 0, vol = 1) {
  if (!on) return;
  if (!synth) synth = make();
  if (synth) synth.voice(part, p, len, synth.now() + Math.max(0, delay), vol);
}

// A whole performance laid out on the audio clock: notes = [{ part, at (s from start), len (s), p }].
// Returns a stop function (it silences what hasn't started by muting the master: notes already
// scheduled on a closed context never sound, so a fresh context is used for each listen).
export function playPerformance(notes, on) {
  if (!on || !notes.length) return () => {};
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return () => {};
  const keep = synth;
  synth = make();
  const mine = synth;
  const t0 = mine.now() + 0.15;
  for (const n of notes) mine.voice(n.part, n.p, n.len, t0 + n.at, 1);
  synth = keep;
  return () => { try { mine.close(); } catch { /* already closed */ } };
}
