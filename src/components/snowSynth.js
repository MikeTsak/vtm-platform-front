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
  return {
    crunch() { // a scoop: band-passed noise burst
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = noise; f.type = 'bandpass'; f.frequency.value = 700 + Math.random() * 900; f.Q.value = 0.9;
      g.gain.value = 0.28;
      s.connect(f).connect(g).connect(ac.destination);
      s.start();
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
  if (synth?.[name]) synth[name]();
}

// One note of a carol (midi pitch, length in seconds).
export function playNote(p, len, on) {
  if (!on) return;
  if (!synth) synth = make();
  synth?.note(p, len);
}
