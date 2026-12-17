// src/components/snowAmbience.js
//
// The Haven's room sounds, synthesized like snowSynth.js (no files): a hum by the power plant,
// bubbles by ΕΥΔΑΠ, a little bouzouki in the taverna, a heartbeat at the blood bank... At most
// three at once (the room types most on screen), quiet, and only after the player has touched the
// page with the sound on. stop() ends every oscillator: nothing keeps playing on another tab.
import { useEffect, useRef } from 'react';

const VOICE_OF = {
  power: 'hum', nuclear: 'hum', machineshop: 'hum', armory: 'hum',
  water: 'bubbles',
  food: 'bouzouki', business: 'bouzouki', luxury: 'bouzouki',
  machine: 'whir', fuel: 'whir', storage: 'whir',
  magic: 'shimmer', shrine: 'shimmer', library: 'shimmer', lab: 'shimmer', surgery: 'shimmer',
  blood: 'heart',
};
const MAX_VOICES = 3;
const LEVEL = 0.5; // the master volume: background, never over the effects

function make(ac, out) {
  const timers = [];
  const nodes = [];
  const every = (ms, fn) => { const t = setInterval(fn, ms); timers.push(t); };
  const blip = (freq, to, len, vol, type = 'sine') => {
    const o = ac.createOscillator(); const g = ac.createGain(); const t = ac.currentTime;
    o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
  };
  const drone = (freq, type, vol, cutoff) => {
    const o = ac.createOscillator(); const f = ac.createBiquadFilter(); const g = ac.createGain();
    o.type = type; o.frequency.value = freq; f.type = 'lowpass'; f.frequency.value = cutoff; g.gain.value = vol;
    o.connect(f).connect(g).connect(out); o.start(); nodes.push(o);
    return { f, g };
  };
  const VOICES = {
    hum() { drone(50, 'sawtooth', 0.05, 180); drone(100, 'sine', 0.025, 400); },
    bubbles() { every(260, () => { if (Math.random() < 0.6) blip(500 + Math.random() * 500, 1400, 0.07, 0.03); }); },
    bouzouki() { // a Hijaz turn on D, plucked
      const scale = [293.7, 311.1, 370, 392, 440, 466.2, 523.3, 587.3];
      let i = 0;
      every(240, () => {
        if (Math.random() < 0.25) return;
        i = Math.max(0, Math.min(scale.length - 1, i + [-1, 1, 1, -2, 2][Math.floor(Math.random() * 5)]));
        blip(scale[i], null, 0.22, 0.035, 'triangle');
        blip(scale[i] * 2, null, 0.08, 0.01, 'square');
      });
    },
    whir() {
      const { f } = drone(70, 'sawtooth', 0.03, 300);
      const lfo = ac.createOscillator(); const depth = ac.createGain();
      lfo.frequency.value = 0.6; depth.gain.value = 120; lfo.connect(depth).connect(f.frequency); lfo.start(); nodes.push(lfo);
    },
    shimmer() { every(900, () => { if (Math.random() < 0.7) blip([880, 1046.5, 1318.5, 1568][Math.floor(Math.random() * 4)], null, 1.4, 0.012); }); },
    heart() { every(950, () => { blip(62, 40, 0.16, 0.09); setTimeout(() => blip(58, 38, 0.14, 0.06), 220); }); },
  };
  return {
    start(name) { VOICES[name]?.(); },
    stop() { timers.forEach(clearInterval); nodes.forEach((n) => { try { n.stop(); } catch { /* already stopped */ } }); },
  };
}

// on: the game's sound switch. Watches the rooms on screen ([data-room] with data-type) and plays
// the voices of the commonest types among them.
export function useAmbience(on, rooms) {
  const st = useRef({ ac: null, out: null, playing: {}, seen: new Map(), ready: false });
  useEffect(() => {
    const s = st.current;
    const stopAll = () => { for (const v of Object.values(s.playing)) v.stop(); s.playing = {}; };
    if (!on) { stopAll(); return undefined; }
    const pick = () => {
      if (!s.ready || document.hidden) { stopAll(); return; }
      const count = {};
      for (const type of s.seen.values()) { const v = VOICE_OF[type]; if (v) count[v] = (count[v] || 0) + 1; }
      const want = new Set(Object.keys(count).sort((a, b) => count[b] - count[a]).slice(0, MAX_VOICES));
      for (const [name, v] of Object.entries(s.playing)) if (!want.has(name)) { v.stop(); delete s.playing[name]; }
      for (const name of want) if (!s.playing[name]) { s.playing[name] = make(s.ac, s.out); s.playing[name].start(name); }
    };
    const io = new IntersectionObserver((list) => {
      for (const e of list) { if (e.isIntersecting) s.seen.set(e.target, e.target.dataset.type); else s.seen.delete(e.target); }
      pick();
    }, { threshold: 0.3 });
    document.querySelectorAll('[data-room][data-type]').forEach((el) => io.observe(el));
    const wake = () => { // browsers allow audio only after a gesture
      if (!s.ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        s.ac = new AC(); s.out = s.ac.createGain(); s.out.gain.value = LEVEL; s.out.connect(s.ac.destination);
      }
      s.ac.resume?.(); s.ready = true; pick();
    };
    if (s.ac && s.ac.state === 'running') s.ready = true;
    window.addEventListener('pointerdown', wake, { once: true });
    const vis = () => pick();
    document.addEventListener('visibilitychange', vis);
    pick();
    return () => { io.disconnect(); s.seen.clear(); window.removeEventListener('pointerdown', wake); document.removeEventListener('visibilitychange', vis); stopAll(); };
  }, [on, rooms]);
  useEffect(() => () => { st.current.ac?.close?.(); }, []);
}
