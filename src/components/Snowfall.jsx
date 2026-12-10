// src/components/Snowfall.jsx
//
// Site-wide falling snow. Admin switches it on (Master tab -> app_settings
// snow_enabled, delivered by GlobalBanner), each player can switch it off for
// themselves from their homepage (kept per device in localStorage).
//
// Toys, all on one pointer-events:none canvas (it never blocks a click):
//  - flakes settle into a snow pile along the bottom edge (a height map, one
//    column per COL px, capped so it never covers real UI);
//  - the cursor blows nearby flakes away and plows the pile: snow it clears is
//    shoved ahead as a berm and a few puffs fly up.
// ponytail: cursor is tracked on window, so it also reacts above modals; fine.
import React, { useEffect, useRef, useSyncExternalStore } from 'react';

const KEY = 'att_snow_off';
const subs = new Set();
let serverOn = false;

const userOff = () => {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
};
const emit = () => subs.forEach((fn) => fn());
const snapshot = () => (serverOn ? 1 : 0) | (userOff() ? 2 : 0); // primitive, so useSyncExternalStore stays stable
const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };

export function setServerSnow(on) {
  on = !!on;
  if (on === serverOn) return;
  serverOn = on;
  emit();
}

export function toggleSnow() {
  try { localStorage.setItem(KEY, userOff() ? '0' : '1'); } catch { /* private mode: no persistence */ }
  emit();
}

// { available: admin has snow on, enabled: it is actually falling for this user }
export function useSnow() {
  const s = useSyncExternalStore(subscribe, snapshot);
  return { available: !!(s & 1), enabled: s === 1 };
}

const COL = 4;      // px per pile column
const RADIUS = 90;  // cursor wind radius
const PLOW_COLS = 14;
const MAX_PUFFS = 60;
const FLAKE_FILL = 'rgba(255,255,255,0.88)';

export default function Snowfall() {
  const { enabled } = useSnow();
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!enabled) return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0, cols = 0, maxPile = 0, pile = new Float32Array(0);
    let flakes = [], puffs = [], raf = 0, t = 0, last = 0, frameN = 0;
    const mouse = { x: -1e4, y: -1e4, vx: 0 };

    const spawn = (anywhere) => ({
      x: Math.random() * w,
      y: anywhere ? Math.random() * h : -10,
      r: 1 + Math.random() * 2.6,
      vy: 0.5 + Math.random() * 1.1,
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
      if (widthChanged) pile = new Float32Array(cols);
      maxPile = w < 700 ? 22 : Math.min(46, h * 0.07);
      const want = Math.min(w < 700 ? 45 : 110, Math.round(w / 10));
      while (flakes.length < want) flakes.push(spawn(true));
      flakes.length = want;
    };

    const addPile = (i, v) => { if (i >= 0 && i < cols && pile[i] < maxPile) pile[i] += v; };

    const puff = (x, y, n, dir) => {
      for (let i = 0; i < n && puffs.length < MAX_PUFFS; i++) {
        puffs.push({ x, y, vx: (Math.random() - 0.5) * 2 + dir * 0.5, vy: -(1 + Math.random() * 2.2), life: 28 + Math.random() * 22 });
      }
    };

    // Cursor sinks into the pile: it can't stand taller than the cursor, so the
    // excess is shoved a few columns ahead in the direction of travel.
    const plow = () => {
      if (mouse.y < h - maxPile * 1.6) return;
      const mc = Math.round(mouse.x / COL);
      const cap = Math.max(0, h - mouse.y - 6);
      let moved = 0;
      for (let c = Math.max(0, mc - PLOW_COLS); c <= Math.min(cols - 1, mc + PLOW_COLS); c++) {
        if (pile[c] > cap) { moved += pile[c] - cap; pile[c] = cap; }
      }
      if (moved < 0.05) return;
      const dir = Math.abs(mouse.vx) < 1 ? (Math.random() < 0.5 ? -1 : 1) : Math.sign(mouse.vx);
      const edge = mc + dir * (PLOW_COLS + 1);
      for (let k = -1; k <= 1; k++) addPile(edge + k, (moved * 0.6) / 3);
      puff(mouse.x, h - cap, Math.min(4, Math.ceil(moved)), dir);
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
      const wind = mouse.x > -1e3;
      const mvx = Math.max(-30, Math.min(30, mouse.vx));

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = FLAKE_FILL;
      ctx.beginPath();
      for (const f of flakes) {
        if (wind) {
          const dx = f.x - mouse.x, dy = f.y - mouse.y, d2 = dx * dx + dy * dy;
          if (d2 < RADIUS * RADIUS && d2 > 1) {
            const d = Math.sqrt(d2), k = 1 - d / RADIUS;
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
          addPile(c, f.r * 0.45); addPile(c - 1, f.r * 0.2); addPile(c + 1, f.r * 0.2);
          Object.assign(f, spawn(false));
          continue;
        }
        ctx.moveTo(f.x + f.r, f.y);
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 0.12 * dt; p.life -= dt;
        if (p.life <= 0) { puffs[i] = puffs[puffs.length - 1]; puffs.pop(); continue; }
        ctx.moveTo(p.x + 1.4, p.y);
        ctx.arc(p.x, p.y, 1.4, 0, Math.PI * 2);
      }
      ctx.fill();

      if (wind) plow();
      if (frameN % 3 === 0) relax();
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let i = 0; i < cols; i++) ctx.lineTo(i * COL, h - pile[i]);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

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
  }, [enabled]);

  if (!enabled) return null;
  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="no-print"
      style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 9990 }}
    />
  );
}
