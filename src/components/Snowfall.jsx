// src/components/Snowfall.jsx
//
// Site-wide falling snow. Admin switches it on (Master tab -> app_settings
// snow_enabled, delivered by GlobalBanner), each player can switch it off for
// themselves from their homepage (kept per device in localStorage).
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

export default function Snowfall() {
  const { enabled } = useSnow();
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!enabled) return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0, flakes = [], raf = 0, t = 0;

    const spawn = (anywhere) => ({
      x: Math.random() * w,
      y: anywhere ? Math.random() * h : -10,
      r: 1 + Math.random() * 2.6,
      vy: 0.5 + Math.random() * 1.1,
      sway: Math.random() * Math.PI * 2,
      drift: 0.3 + Math.random() * 0.7,
    });

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const want = Math.min(w < 700 ? 45 : 110, Math.round(w / 10));
      while (flakes.length < want) flakes.push(spawn(true));
      flakes.length = want;
    };

    const frame = () => {
      t += 0.01;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      for (const f of flakes) {
        f.y += f.vy;
        f.x += Math.sin(t * f.drift + f.sway) * 0.5;
        if (f.y > h + 5) Object.assign(f, spawn(false));
        if (f.x > w + 5) f.x = -5; else if (f.x < -5) f.x = w + 5;
        ctx.moveTo(f.x + f.r, f.y);
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      }
      ctx.fill();
      raf = requestAnimationFrame(frame);
    };

    resize();
    window.addEventListener('resize', resize);
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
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
