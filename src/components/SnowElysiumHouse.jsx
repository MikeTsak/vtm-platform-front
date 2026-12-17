// The Elysium as one shared space: a cut-away house on a <canvas>, its residents walking,
// working, quarrelling and making friends in their rooms. Purely a picture of what the
// server says (SnowElysium.jsx passes the house in): who lives where, who is turned to
// stone or idle, who has a beef or a friend in the room, how hard each room works and how
// broken it is, and whether the strike party is on. Nothing here changes the snow.
// Sprites: front/public/voxels/<id>.png, rows = poses (idle, walk, walk, work, work),
// columns = 8 directions (front first, turning counter-clockwise on screen).
import React, { useEffect, useRef } from 'react';

const ART = '/voxels/';
const ORDER = ['tower', 'hall', 'forge', 'yard', 'cellar'];
const ROW = { idle: 0, walk1: 1, walk2: 2, work1: 3, work2: 4 };

// where the work happens in each room (u across, d into the floor)
const STATIONS = {
  forge: [[0.22, 0.3], [0.5, 0.15], [0.78, 0.4]],
  yard: [[0.2, 0.6], [0.5, 0.3], [0.8, 0.55], [0.35, 0.85]],
  cellar: [[0.15, 0.25], [0.45, 0.2], [0.8, 0.3]],
  hall: [[0.2, 0.35], [0.42, 0.2], [0.62, 0.4], [0.84, 0.25]],
  tower: [[0.5, 0.3]],
};
const SPARK = {
  forge: ['#ffb347', '#ff7a1a', '#ffe08a'],
  yard: ['#ffffff', '#e4eeff', '#cfe0ff'],
  cellar: ['#b48ad8', '#8a6ab0', '#e0c8ff'],
  hall: ['#ffe680', '#f2c84a', '#ffffff'],
  tower: ['#9ad8ff', '#c8a8ff', '#ffffff'],
};

// tiny pixel glyphs for speech bubbles (7 wide)
const GLYPH = {
  heart: ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'],
  bolt: ['...XX..', '..XX...', '.XXXXX.', '...XX..', '..XX...', '.XX....'],
  zzz: ['XXXX...', '..X....', '.X.....', 'XXXX...', '....XXX', '.....X.', '....XXX'],
  ask: ['.XXX.', 'X...X', '...X.', '..X..', '.....', '..X..'],
  note: ['..XXX', '..X.X', '..X..', '..X..', 'XXX..', 'XXX..'],
  stone: ['.XXX.', 'XX.XX', 'XXXXX', 'X.XXX', '.XXX.'],
};
const GLYPH_COL = { heart: '#ff6a8a', bolt: '#ffd23a', zzz: '#c8d8ff', ask: '#ffffff', note: '#ffe680', stone: '#b8b8c0' };

function layout(W) {
  const sc = W >= 760 ? 3 : 2;
  const k = sc / 2;
  const roof = 34 * k;
  const gap = 6 * k;
  const tw = Math.max(150 * k, W * 0.36);
  const rooms = {};
  let y = roof;
  rooms.tower = { x: (W - tw) / 2, y, w: tw, h: 140 * k };
  y += rooms.tower.h + gap;
  rooms.hall = { x: 0, y, w: W, h: 150 * k };
  y += rooms.hall.h + gap;
  rooms.forge = { x: 0, y, w: W / 2 - gap / 2, h: 150 * k };
  rooms.yard = { x: W / 2 + gap / 2, y, w: W / 2 - gap / 2, h: 150 * k };
  y += rooms.forge.h + gap;
  rooms.cellar = { x: 0, y, w: W, h: 140 * k };
  y += rooms.cellar.h;
  for (const r of Object.values(rooms)) {
    r.floor = 46 * k;
    r.ft = r.y + r.h - r.floor;
  }
  return { sc, k, rooms, H: y + 4 };
}
const spot = (r, u, d, k) => [r.x + 14 * k + u * (r.w - 28 * k), r.ft + 5 * k + d * (r.floor - 10 * k)];
const rnd = (a, b) => a + Math.random() * (b - a);

// a tinted copy of a sheet: grey for stone, pink for Circe's pigs, gold for Midas' roommates
const TINT = {
  stone: (l) => [l * 0.85 + 20, l * 0.85 + 22, l * 0.9 + 28],
  pig: (l, r, g, b) => [Math.min(255, r * 0.6 + 120), g * 0.55 + 60, b * 0.6 + 80],
  gold: (l) => [Math.min(255, l * 0.9 + 70), Math.min(255, l * 0.75 + 40), l * 0.25],
};
function tintSheet(img, f) {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  try {
    const d = g.getImageData(0, 0, c.width, c.height);
    for (let i = 0; i < d.data.length; i += 4) {
      const [r, g0, b] = [d.data[i], d.data[i + 1], d.data[i + 2]];
      [d.data[i], d.data[i + 1], d.data[i + 2]] = f(0.3 * r + 0.59 * g0 + 0.11 * b, r, g0, b);
    }
    g.putImageData(d, 0, 0);
  } catch { /* a tainted canvas: draw in colour */ }
  return c;
}

export default function SnowElysiumHouse({ house, man, byId, party, closed, onPick, onRoom, label }) {
  const wrap = useRef(null);
  const canvas = useRef(null);
  const state = useRef({ agents: new Map(), parts: [], sheets: new Map(), t: 0, W: 0 });
  const props = useRef({});
  props.current = { house, man, byId, party, closed, onPick, onRoom };

  // keep one agent per resident, in step with the server's house
  useEffect(() => {
    const st = state.current;
    const seen = new Set();
    house.wings.forEach((w) => {
      w.ids.forEach((id) => {
        seen.add(id);
        let a = st.agents.get(id);
        if (!a) {
          a = { id, u: rnd(0.1, 0.9), d: rnd(0.2, 0.9), dir: 0, mode: 'idle', until: rnd(0.5, 2), path: [], frame: 0, bubble: null, bubbleUntil: 0 };
          st.agents.set(id, a);
        }
        if (a.room !== w.id) { a.room = w.id; a.home = w.id; a.mode = 'idle'; a.until = 0; a.path = []; }
        if (!st.sheets.has(id)) {
          const img = new Image();
          const entry = { img, ok: false, tints: {} };
          img.onload = () => { entry.ok = true; };
          img.src = `${ART}${id}.png`;
          st.sheets.set(id, entry);
        }
      });
    });
    for (const id of [...st.agents.keys()]) if (!seen.has(id)) st.agents.delete(id);
  }, [house]);

  useEffect(() => {
    const cv = canvas.current;
    const ctx = cv.getContext('2d');
    const st = state.current;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let L = null;
    let raf = 0;
    let last = performance.now();

    const resize = () => {
      const W = Math.round(wrap.current.clientWidth);
      L = layout(W);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(L.H * dpr);
      cv.style.height = `${L.H}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
      st.W = W;
    };
    const ro = new ResizeObserver(resize);
    ro.observe(wrap.current);
    resize();

    const info = () => {
      const { house: h, byId: cat } = props.current;
      const byId = {};
      h.wings.forEach((w) => {
        const max = Math.max(1, ...h.wings.map((x) => x.work));
        const midas = w.ids.find((id) => cat?.[id]?.golden && !w.still?.some((s) => s.id === id));
        w.ids.forEach((id) => {
          const still = w.still?.find((s) => s.id === id);
          byId[id] = {
            room: w.id, still: still?.why || null, gold: !!midas && midas !== id,
            beef: w.beefs.filter((b) => b.a === id || b.b === id).map((b) => (b.a === id ? b.b : b.a)),
            friends: w.friends.filter((f) => f.a === id || f.b === id).map((f) => (f.a === id ? f.b : f.a)),
            vigor: w.work / max, damage: w.damage,
          };
        });
      });
      return byId;
    };

    const goTo = (a, room, u, d) => {
      a.path = [];
      if (room !== a.room) { // out through the door, in through the other one
        a.path.push({ room: a.room, u: a.u < 0.5 ? 0 : 1, d: 0.5 });
        a.path.push({ room, u: 0.5, d: 0.5, jump: true });
      }
      a.path.push({ room, u, d });
      a.mode = 'walk';
    };

    const think = (a, me, now, all) => {
      const { party, closed } = props.current;
      if (me.still === 'stone' || me.still === 'eaten' || me.still === 'night' || closed) { a.mode = 'still'; a.until = now + 1; a.bubble = me.still === 'stone' ? 'stone' : me.still === 'eaten' ? null : 'zzz'; a.bubbleUntil = now + 2; return; }
      const room = party ? 'hall' : me.room;
      if (party) {
        if (a.room !== 'hall') { goTo(a, 'hall', rnd(0.1, 0.9), rnd(0.2, 0.9)); return; }
        if (Math.random() < 0.5) { a.mode = 'dance'; a.until = now + rnd(2, 4); a.bubble = 'note'; a.bubbleUntil = a.until; return; }
        goTo(a, 'hall', rnd(0.1, 0.9), rnd(0.2, 0.9));
        return;
      }
      if (a.room !== room) { goTo(a, room, rnd(0.2, 0.8), rnd(0.3, 0.8)); return; }
      if (me.still === 'needs' || me.still === 'near') { a.bubble = 'ask'; a.bubbleUntil = now + 3; }
      if (me.still === 'pig') { goTo(a, room, rnd(0.08, 0.92), rnd(0.1, 0.9)); a.then = { kind: 'idle' }; a.bubble = 'heart'; a.bubbleUntil = now + 1; return; } // pigs just wander
      const r = Math.random();
      const foe = me.beef.length && all.get(me.beef[Math.floor(Math.random() * me.beef.length)]);
      const pal = me.friends.length && all.get(me.friends[Math.floor(Math.random() * me.friends.length)]);
      if (foe && foe.room === a.room && foe.mode !== 'fight' && r < 0.3) {
        goTo(a, a.room, foe.u + (foe.u > 0.5 ? -0.08 : 0.08), foe.d);
        a.then = { kind: 'fight', with: foe.id };
        return;
      }
      if (pal && pal.room === a.room && r < 0.5) {
        goTo(a, a.room, pal.u + (pal.u > 0.5 ? -0.07 : 0.07), pal.d);
        a.then = { kind: 'chat', with: pal.id };
        return;
      }
      if (me.still !== 'needs' && r < 0.82) {
        const s = STATIONS[room][Math.floor(Math.random() * STATIONS[room].length)];
        goTo(a, room, s[0] + rnd(-0.05, 0.05), s[1] + rnd(-0.05, 0.05));
        a.then = { kind: 'work' };
        return;
      }
      goTo(a, room, rnd(0.08, 0.92), rnd(0.1, 0.9));
      a.then = { kind: 'idle' };
    };

    const step = (dt, now) => {
      const byId = info();
      st.info = byId;
      const all = st.agents;
      for (const a of all.values()) {
        const me = byId[a.id];
        if (!me) continue;
        if ((me.still === 'stone' || me.still === 'eaten') && a.mode !== 'still') { a.mode = 'still'; a.path = []; }
        if (a.mode === 'walk') {
          const tgt = a.path[0];
          if (!tgt) { a.mode = 'arrive'; continue; }
          if (tgt.jump) { a.room = tgt.room; a.u = tgt.u; a.d = tgt.d; a.path.shift(); continue; }
          const r = L.rooms[a.room];
          const [x0, y0] = spot(r, a.u, a.d, L.k);
          const [x1, y1] = spot(r, tgt.u, tgt.d, L.k);
          const dx = x1 - x0;
          const dy = y1 - y0;
          const dist = Math.hypot(dx, dy);
          const v = (me.still ? 12 : 22) * L.k * (props.current.party ? 1.5 : 1);
          if (dist < 1.5) { a.u = tgt.u; a.d = tgt.d; a.path.shift(); if (!a.path.length) a.mode = 'arrive'; continue; }
          const s = Math.min(dist, v * dt);
          a.u += (dx / dist) * s / (r.w - 28 * L.k);
          a.d += (dy / dist) * s / (r.floor - 10 * L.k);
          a.dir = ((Math.round(Math.atan2(dx, dy * 2) / (Math.PI / 4)) % 8) + 8) % 8;
          a.frame += dt;
        } else if (a.mode === 'arrive') {
          const then = a.then || { kind: 'idle' };
          a.then = null;
          if (then.kind === 'work') { a.mode = 'work'; a.until = now + rnd(3, 6); a.dir = 0; }
          else if (then.kind === 'fight') {
            const foe = all.get(then.with);
            if (foe && foe.room === a.room && foe.mode !== 'still') {
              for (const [x, y] of [[a, foe], [foe, a]]) {
                x.mode = 'fight'; x.until = now + 2.6; x.path = []; x.then = null;
                x.dir = x.u < y.u ? 2 : 6; x.bubble = 'bolt'; x.bubbleUntil = now + 2.6;
              }
            } else { a.mode = 'idle'; a.until = now + 1; }
          } else if (then.kind === 'chat') {
            const pal = all.get(then.with);
            a.mode = 'idle'; a.until = now + rnd(2, 3);
            a.bubble = 'heart'; a.bubbleUntil = a.until;
            if (pal) { a.dir = a.u < pal.u ? 2 : 6; if (pal.mode === 'idle' || pal.mode === 'work') { pal.bubble = 'heart'; pal.bubbleUntil = a.until; } }
          } else { a.mode = 'idle'; a.until = now + rnd(1, 3); }
        } else if (now >= a.until) {
          think(a, me, now, all);
        } else {
          a.frame += dt;
          const r = L.rooms[a.room];
          const [x, y] = spot(r, a.u, a.d, L.k);
          const busy = a.mode === 'work' ? me.vigor * (1 - me.damage / 100) : a.mode === 'fight' ? 1 : a.mode === 'dance' ? 0.6 : 0;
          if (busy > 0 && Math.random() < busy * dt * 9) {
            const cols = a.mode === 'fight' ? ['#c8c8c8', '#9a9a9a', '#ffd23a'] : a.mode === 'dance'
              ? ['#ff6a8a', '#6ad8ff', '#ffe680', '#8aff6a'] : SPARK[a.room];
            st.parts.push({
              x: x + rnd(-6, 10) * L.k, y: y - rnd(10, 30) * L.k, vx: rnd(-20, 20) * L.k, vy: rnd(-40, -10) * L.k,
              life: rnd(0.5, 1.1), c: cols[Math.floor(Math.random() * cols.length)], s: L.k * (a.mode === 'fight' ? 3 : 2),
            });
          }
        }
      }
      st.parts = st.parts.filter((p) => (p.life -= dt) > 0);
      for (const p of st.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 60 * L.k * dt; }
      if (st.parts.length > 300) st.parts.splice(0, st.parts.length - 300);
    };

    // ---- drawing ----
    const px = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
    const glyph = (name, x, y, s) => {
      const g = GLYPH[name];
      const w = g[0].length;
      px(x - (w / 2 + 1.5) * s, y - (g.length + 3) * s, (w + 3) * s, (g.length + 3) * s, 'rgba(12,10,24,0.82)');
      ctx.fillStyle = GLYPH_COL[name];
      g.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === 'X') ctx.fillRect(Math.round(x + (i - w / 2) * s), Math.round(y + (j - g.length - 1.5) * s), s, s); }));
    };

    const drawRoom = (id, r, now, w) => {
      const k = L.k;
      const t = now;
      // walls
      if (id === 'yard') {
        const sky = ctx.createLinearGradient(0, r.y, 0, r.ft);
        sky.addColorStop(0, '#16204a'); sky.addColorStop(1, '#4a6aa8');
        ctx.fillStyle = sky; ctx.fillRect(r.x, r.y, r.w, r.h);
        for (let i = 0; i < 5; i += 1) px(r.x + ((i * 53) % r.w), r.ft - (14 + (i % 3) * 9) * k, 26 * k, 30 * k, '#2a3a6a'); // rooftops
        px(r.x, r.ft, r.w, r.floor, '#eef4ff');
        for (let i = 0; i < 18; i += 1) {
          const fx = r.x + ((i * 37 + t * 14 * (1 + (i % 3))) % r.w);
          const fy = r.y + ((i * 23 + t * 20 * (1 + (i % 2))) % (r.h - r.floor));
          px(fx, fy, 2 * k, 2 * k, 'rgba(255,255,255,0.85)');
        }
        const piles = Math.max(0, 3 - Math.floor(w.work > 0 ? (t / 8) % 4 : 0));
        for (let i = 0; i < piles; i += 1) px(r.x + (0.15 + i * 0.3) * r.w, r.ft + 6 * k, 22 * k, 8 * k, '#dfe9fb');
      } else {
        const wall = { tower: '#3a2e52', hall: '#8a7656', forge: '#5a2c22', cellar: '#2e2834' }[id];
        const floor = { tower: '#4a3a2a', hall: '#d8ccb0', forge: '#2e1a14', cellar: '#1e1a22' }[id];
        px(r.x, r.y, r.w, r.h, wall);
        if (id === 'hall') {
          for (let x = r.x + 14 * k; x < r.x + r.w - 10 * k; x += 46 * k) px(x, r.y + 8 * k, 8 * k, r.h - r.floor - 8 * k, '#b8a684');
          px(r.x, r.y + 4 * k, r.w, 4 * k, '#e9b73c');
          px(r.x + r.w / 2 - 10 * k, r.y + 10 * k, 20 * k, 6 * k, '#e9b73c'); // chandelier
          for (let i = -2; i <= 2; i += 1) px(r.x + r.w / 2 + i * 5 * k, r.y + 16 * k, 2 * k, 3 * k, (Math.floor(t * 3) + i) % 2 ? '#ffe680' : '#fff6c8');
        }
        if (id === 'forge') {
          for (let yy = r.y; yy < r.ft; yy += 8 * k) for (let xx = r.x + ((yy / (8 * k)) % 2) * 8 * k; xx < r.x + r.w; xx += 16 * k) px(xx, yy, 15 * k, 7 * k, '#66342a');
          const fl = 0.6 + 0.4 * Math.sin(t * 9) * Math.sin(t * 3.1);
          px(r.x + r.w * 0.68, r.ft - 40 * k, 34 * k, 40 * k, '#2a1410'); // hearth
          px(r.x + r.w * 0.68 + 6 * k, r.ft - 22 * k, 22 * k, 22 * k, `rgba(255,${120 + 80 * fl},40,${0.7 + 0.3 * fl})`);
          px(r.x + r.w * 0.22 - 8 * k, r.ft + 2 * k, 18 * k, 8 * k, '#5a5e66'); // anvil
        }
        if (id === 'cellar') {
          for (let yy = r.y; yy < r.ft; yy += 10 * k) for (let xx = r.x + ((yy / (10 * k)) % 2) * 10 * k; xx < r.x + r.w; xx += 20 * k) px(xx, yy, 19 * k, 9 * k, '#383040');
          for (let i = 0; i < 3; i += 1) {
            const bx = r.x + r.w * (0.1 + i * 0.32);
            px(bx, r.ft - 22 * k, 22 * k, 24 * k, '#6a4428'); px(bx, r.ft - 16 * k, 22 * k, 3 * k, '#2a2020'); px(bx, r.ft - 6 * k, 22 * k, 3 * k, '#2a2020');
          }
        }
        if (id === 'tower') {
          px(r.x + r.w / 2 - 16 * k, r.y + 14 * k, 32 * k, 40 * k, '#0b1024');
          for (let i = 0; i < 6; i += 1) px(r.x + r.w / 2 - 14 * k + ((i * 11) % 28) * k, r.y + (18 + ((i * 7) % 34)) * k, 1.5 * k, 1.5 * k, (Math.floor(t * 2) + i) % 3 ? '#ffffff' : '#8aa0ff');
          px(r.x + r.w / 2 - 17 * k, r.y + 33 * k, 34 * k, 2 * k, '#5a4a6a');
        }
        px(r.x, r.ft, r.w, r.floor, floor);
        if (id === 'hall') for (let x = r.x; x < r.x + r.w; x += 24 * k) px(x, r.ft, 12 * k, r.floor, '#cfc2a4');
      }
      // damage: cracks, then rubble, then boards across a wrecked room
      const dmg = w.damage;
      const n = Math.floor(dmg / 12);
      ctx.strokeStyle = 'rgba(10,6,10,0.75)';
      ctx.lineWidth = 1.5 * k;
      for (let i = 0; i < n; i += 1) {
        const cx = r.x + ((i * 71 + 23) % 97) / 97 * r.w;
        const cy = r.y + 10 * k + ((i * 37) % 50) / 50 * (r.h - r.floor - 20 * k);
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 6 * k, cy + 9 * k); ctx.lineTo(cx + 2 * k, cy + 16 * k); ctx.lineTo(cx + 9 * k, cy + 24 * k); ctx.stroke();
      }
      for (let i = 0; i < Math.floor(dmg / 6); i += 1) px(r.x + ((i * 61 + 7) % 89) / 89 * r.w, r.ft + ((i * 29) % 40) / 40 * (r.floor - 6 * k), 4 * k, 3 * k, '#6a6470');
      if (dmg >= 100) {
        ctx.fillStyle = 'rgba(40,20,10,0.45)'; ctx.fillRect(r.x, r.y, r.w, r.h);
        for (const [a, b] of [[0.1, 0.9], [0.9, 0.1]]) {
          ctx.save(); ctx.translate(r.x + r.w / 2, r.y + r.h / 2); ctx.rotate(Math.atan2(r.h * (b - a), r.w));
          px(-r.w / 2, -5 * k, r.w, 10 * k, '#8a5a32'); ctx.restore();
        }
      }
      ctx.strokeStyle = '#ddd5c6';
      ctx.lineWidth = 2 * k;
      ctx.strokeRect(r.x + k, r.y + k, r.w - 2 * k, r.h - 2 * k);
      const free = w.free ?? w.slots - w.ids.length;
      const tag = free > 0 && !props.current.closed ? `${w.name} · ${free} ${free === 1 ? 'κρεβάτι' : 'κρεβάτια'}` : w.name;
      ctx.font = `600 ${Math.round(11 * k)}px Commissioner, 'Noto Sans', sans-serif`;
      const tw = ctx.measureText(tag).width;
      px(r.x + 4 * k, r.y + 4 * k, tw + 10 * k, 16 * k, 'rgba(12,10,24,0.7)');
      ctx.fillStyle = free > 0 ? '#ffe3a0' : '#eef0ff';
      ctx.fillText(tag, r.x + 9 * k, r.y + 16 * k);
    };

    const drawAgent = (a, now) => {
      const { man: m } = props.current;
      const meta = m?.creatures?.[a.id];
      const sh = st.sheets.get(a.id);
      if (!meta || !sh?.ok) return;
      const me = st.info?.[a.id];
      if (me?.still === 'eaten') { a.box = null; return; } // inside Kronos (or Baba Yaga's pot)
      const r = L.rooms[a.room];
      const [x, y0] = spot(r, a.u, a.d, L.k);
      let y = y0;
      let row = ROW.idle;
      const beat = Math.floor(a.frame / (a.mode === 'walk' ? 0.16 : a.mode === 'fight' ? 0.12 : 0.3)) % 2;
      if (a.mode === 'walk') row = beat ? ROW.walk1 : ROW.walk2;
      else if (a.mode === 'work' || a.mode === 'fight') row = beat ? ROW.work1 : ROW.work2;
      else if (a.mode === 'dance') { row = beat ? ROW.walk1 : ROW.walk2; y -= beat * 3 * L.k; a.dir = Math.floor(now * 4) % 8; }
      if (a.mode === 'fight') y += (beat ? -1 : 1) * L.k;
      const tint = me?.still === 'stone' ? 'stone' : me?.still === 'pig' ? 'pig' : me?.gold ? 'gold' : null;
      if (tint === 'stone') row = ROW.idle;
      const src = tint ? (sh.tints[tint] ||= tintSheet(sh.img, TINT[tint])) : sh.img;
      const sc = L.sc;
      // a soft shadow first
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath(); ctx.ellipse(x, y0, 9 * sc, 3.2 * sc, 0, 0, Math.PI * 2); ctx.fill();
      ctx.drawImage(src, a.dir * m.fw, row * meta.fh, m.fw, meta.fh, Math.round(x - meta.ax * sc), Math.round(y - meta.ay * sc), m.fw * sc, meta.fh * sc);
      a.box = [x - 10 * sc, y - (meta.ay - 6) * sc, 20 * sc, (meta.ay - 4) * sc];
      if (a.bubble && now < a.bubbleUntil) glyph(a.bubble, x, y - (meta.ay - 10) * sc, L.k * 1.5);
    };

    const draw = (now) => {
      const { house: h, party } = props.current;
      const W = st.W;
      ctx.clearRect(0, 0, W, L.H);
      // the house: roof and outer wall
      const t = L.rooms.tower;
      ctx.fillStyle = '#2a2238';
      ctx.beginPath(); ctx.moveTo(t.x - 10 * L.k, t.y); ctx.lineTo(t.x + t.w / 2, 2); ctx.lineTo(t.x + t.w + 10 * L.k, t.y); ctx.fill();
      ctx.fillStyle = '#f4f8ff';
      ctx.beginPath(); ctx.moveTo(t.x + t.w / 2 - 22 * L.k, 14 * L.k); ctx.lineTo(t.x + t.w / 2, 2); ctx.lineTo(t.x + t.w / 2 + 22 * L.k, 14 * L.k); ctx.fill();
      px(0, L.rooms.hall.y - 4 * L.k, W, 4 * L.k, '#f4f8ff');
      for (const id of ORDER) {
        const w = h.wings.find((x) => x.id === id);
        if (w) drawRoom(id, L.rooms[id], now, w);
      }
      if (party) { // disco on the hall walls
        const r = L.rooms.hall;
        for (let i = 0; i < 7; i += 1) {
          ctx.fillStyle = ['rgba(255,90,140,0.18)', 'rgba(90,200,255,0.18)', 'rgba(255,230,100,0.18)'][(i + Math.floor(now * 2)) % 3];
          ctx.beginPath(); ctx.arc(r.x + ((i * 0.15 + now * 0.07) % 1) * r.w, r.y + 30 * L.k + (i % 3) * 18 * L.k, 14 * L.k, 0, Math.PI * 2); ctx.fill();
        }
      }
      const list = [...st.agents.values()].filter((a) => L.rooms[a.room]).sort((a, b) => (L.rooms[a.room].ft + a.d * 100) - (L.rooms[b.room].ft + b.d * 100));
      for (const a of list) drawAgent(a, now);
      for (const p of st.parts) { ctx.globalAlpha = Math.min(1, p.life * 2); px(p.x, p.y, p.s, p.s, p.c); }
      ctx.globalAlpha = 1;
    };

    const loop = (ms) => {
      const now = ms / 1000;
      const dt = Math.min(0.1, now - last / 1000);
      last = ms;
      if (!document.hidden) {
        try {
          if (!reduce) step(dt, now);
          else st.info = info();
          draw(now);
        } catch (err) { // a bad frame must not stop the house
          if (!st.warned) { st.warned = true; console.error('Elysium frame', err); }
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame((ms) => { last = ms; loop(ms); });

    const onTap = (e) => {
      const b = cv.getBoundingClientRect();
      const x = e.clientX - b.left;
      const y = e.clientY - b.top;
      const hit = [...st.agents.values()].reverse().find((a) => a.box && x >= a.box[0] && x <= a.box[0] + a.box[2] && y >= a.box[1] && y <= a.box[1] + a.box[3]);
      if (hit) { props.current.onPick(hit.id); return; }
      const room = ORDER.find((id) => { const r = L.rooms[id]; return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; });
      if (room) props.current.onRoom(room);
    };
    cv.addEventListener('click', onTap);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); cv.removeEventListener('click', onTap); };
  }, []);

  return (
    <div ref={wrap} style={{ width: '100%' }}>
      <canvas ref={canvas} style={{ display: 'block', width: '100%', cursor: 'pointer', touchAction: 'manipulation' }} role="img" aria-label={label} />
    </div>
  );
}
