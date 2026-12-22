// src/components/snowLawn.js
//
// The field of the grass day (SnowGrass.jsx), on one canvas: the Windows XP wallpaper, painted here
// from noise (user 12-22: "make it match"; never the photo itself). The colours below were measured
// off that picture and every cloud sits where it does there. What moves: the clouds drift, gusts roll
// over the hill as light, the blades of the near field bend, part around the pointer, get cut and
// grow back.
const REGROW_SECS = 2.2;
const DIP = 0.8; // where the hill meets the near field (a share of the height, like every y here)
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

const SKY = [[0, 50, 99, 229], [0.12, 41, 96, 229], [0.2, 38, 98, 233], [0.28, 47, 109, 237], [0.36, 74, 128, 239], [0.44, 110, 152, 240], [0.52, 137, 172, 240], [0.62, 176, 200, 241]];
const RIDGE = [0.538, 0.531, 0.529, 0.533, 0.541, 0.556, 0.573, 0.588, 0.6, 0.609, 0.616]; // the hill's back, every tenth of the width
// The hill and the field: rows down (GY), columns across (GX), r g b.
const GX = [0.03, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 0.98];
const GY = [0.53, 0.56, 0.6, 0.64, 0.68, 0.72, 0.76, 0.79, 0.83, 0.87, 0.92, 1];
const GROUND = [
  [[126, 160, 44], [112, 144, 38], [92, 120, 36], [62, 85, 34], [56, 78, 33], [50, 70, 32], [48, 70, 31], [47, 69, 30]],
  [[134, 173, 34], [121, 158, 31], [99, 134, 33], [66, 90, 34], [58, 80, 33], [50, 70, 32], [48, 70, 31], [47, 69, 30]],
  [[130, 167, 28], [115, 150, 35], [103, 134, 36], [90, 122, 33], [64, 88, 31], [51, 71, 32], [48, 70, 31], [47, 69, 30]],
  [[119, 159, 20], [118, 156, 27], [119, 157, 29], [109, 146, 30], [89, 122, 33], [66, 92, 30], [52, 75, 31], [47, 70, 30]],
  [[101, 138, 19], [111, 149, 21], [116, 155, 26], [116, 153, 33], [111, 150, 32], [97, 132, 29], [84, 114, 31], [69, 99, 31]],
  [[77, 106, 22], [79, 109, 23], [89, 124, 24], [107, 146, 28], [104, 141, 30], [120, 154, 32], [98, 135, 30], [89, 123, 29]],
  [[51, 71, 20], [54, 77, 19], [58, 83, 21], [67, 94, 23], [77, 107, 23], [94, 123, 26], [110, 138, 31], [108, 139, 31]],
  [[45, 58, 26], [48, 66, 24], [57, 78, 20], [70, 94, 23], [87, 109, 29], [86, 108, 30], [84, 110, 28], [80, 106, 30]],
  [[50, 66, 24], [56, 76, 20], [60, 81, 22], [56, 77, 23], [61, 82, 26], [51, 73, 25], [57, 75, 26], [55, 74, 26]],
  [[62, 83, 23], [53, 73, 21], [53, 73, 20], [61, 82, 21], [59, 81, 21], [48, 67, 17], [51, 72, 20], [54, 73, 19]],
  [[57, 79, 13], [54, 74, 14], [59, 81, 16], [57, 79, 15], [53, 75, 14], [46, 67, 15], [49, 70, 18], [49, 69, 18]],
  [[48, 69, 8], [44, 64, 10], [60, 83, 15], [61, 84, 16], [52, 73, 12], [56, 77, 16], [58, 78, 17], [53, 73, 15]],
];
const FIELD = [56, 78, 17];
const FIELD_LIGHT = [0.72, 0.86, 1, 1.13, 1.28, 1.42];

// The clouds, in the picture's 1200 x 1200: [x, y, half width, half height, kind, tilt in degrees].
// c = cumulus, s = a small torn one, w = a wisp combed along its tilt, h = haze.
const CLOUDS = [
  [45, 42, 85, 48, 'c'], [105, 82, 78, 46, 'c'], [150, 108, 42, 26, 's'], [160, 45, 45, 26, 's'], [232, 98, 34, 20, 's'],
  [365, 12, 56, 38, 'c'], [325, 0, 40, 20, 's'],
  [560, 95, 190, 58, 'w', 30], [690, 190, 170, 46, 'w', 40], [520, 25, 130, 40, 'w', 14], [745, 90, 110, 26, 'w', 48],
  [970, 28, 110, 44, 'c'], [1100, 45, 120, 66, 'c'], [1150, 130, 105, 82, 'c'], [1085, 165, 52, 34, 's'], [905, 82, 24, 24, 's'], [815, 8, 60, 20, 's'],
  [200, 301, 48, 17, 's'], [303, 299, 46, 22, 's'], [345, 340, 34, 10, 'w', 35], [225, 354, 20, 13, 's'], [192, 340, 12, 7, 's'],
  [70, 418, 105, 27, 'w', 18], [128, 455, 85, 34, 'w', 30], [150, 492, 55, 13, 'w', 6],
  [592, 470, 80, 45, 'c'], [525, 442, 34, 22, 's'], [690, 492, 50, 24, 's', 25], [755, 520, 62, 24, 's'],
  [965, 404, 92, 36, 'c'], [1045, 425, 36, 22, 's'], [865, 502, 47, 42, 'c'], [1042, 500, 108, 54, 'c'], [960, 470, 40, 24, 's'],
  [800, 566, 150, 10, 'w', 7], [1150, 582, 95, 30, 'h'], [1130, 480, 120, 70, 'h'], [1190, 526, 28, 13, 's'],
  [335, 622, 98, 13, 's'], [490, 632, 32, 7, 's'], [592, 628, 64, 15, 's'],
  [745, 626, 64, 25, 'c'], [868, 640, 66, 20, 'c'], [822, 670, 74, 18, 'c'], [935, 676, 52, 16, 's'], [1010, 652, 60, 20, 's'], [1075, 660, 74, 32, 'c'], [1040, 694, 130, 24, 'c'], [1175, 655, 50, 22, 'c'],
  [422, 467, 14, 11, 's'], [660, 335, 17, 11, 's'], [705, 357, 12, 12, 's'], [350, 383, 8, 9, 's'], [452, 542, 17, 6, 's'], [865, 176, 12, 16, 's'], [920, 160, 16, 12, 's'], [1190, 300, 26, 14, 's'],
];

// Value noise from one fixed table, so the picture is the same for everyone; it repeats every `per` cells across.
const TABLE = (() => { let s = 1337; return Float32Array.from({ length: 4096 }, () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }); })();
const cell = (x, y) => TABLE[(Math.imul(x, 374761393) ^ Math.imul(y, 668265263)) >>> 7 & 4095];
function noise(x, y, per) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let u = x - xi, v = y - yi;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const a = ((xi % per) + per) % per, b = (a + 1) % per;
  return lerp(lerp(cell(a, yi), cell(b, yi), u), lerp(cell(a, yi + 1), cell(b, yi + 1), u), v);
}
function fbm(x, y, per, oct) {
  let sum = 0, amp = 0.5, tot = 0;
  for (let i = 0; i < oct; i++) { sum += noise(x, y + i * 37, per) * amp; tot += amp; amp *= 0.52; x *= 2; y *= 2; per *= 2; }
  return sum / tot;
}

function sheet(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  return { c, g, img: g.createImageData(w, h) };
}

// All the clouds on one strip a little wider than the picture, joined end to end so it can drift for ever.
function paintClouds(W, H) {
  const L = Math.round(W * 1.3), hh = Math.ceil(H * 0.64);
  const { c, g, img } = sheet(L + W, hh); // its start again at the end, so any window onto it is one piece
  const px = img.data;
  const s = Math.sqrt((W / 1200) * (H / 1200)); // the window is wider than the picture: clouds keep their shape
  const per = 24, f = per / L; // noise cells per pixel
  for (const [cx, cy, crx, cry, kind, tilt = 0] of CLOUDS) {
    const X = (cx / 1200) * W, Y = (cy / 1200) * H, rx = crx * s * 1.24, ry = cry * s * 1.16;
    const z = cry < 27 ? 2 : 1; // small clouds are torn finer
    const ca = Math.cos((tilt * Math.PI) / 180), sa = Math.sin((tilt * Math.PI) / 180);
    const bx = Math.ceil((Math.abs(rx * ca) + Math.abs(ry * sa)) * 1.5) + 2, by = Math.ceil((Math.abs(rx * sa) + Math.abs(ry * ca)) * 1.5) + 2;
    for (let y = Math.max(0, Math.floor(Y - by)); y < Math.min(hh, Y + by); y++) {
      for (let x = Math.floor(X - bx); x < X + bx; x++) {
        const dx = x - X, dy = y - Y;
        const u = (dx * ca + dy * sa) / rx, v = (-dx * sa + dy * ca) / ry;
        const r = u * u + v * v;
        if (r > 2.2) continue;
        let al, sh = 0;
        if (kind === 'w') { // combed: noise stretched along the tilt
          const n = fbm((dx * ca + dy * sa) * f * 1.1 + cx, (-dx * sa + dy * ca) * f * 8 + cy, 4096, 6);
          const m = fbm(x * f * 2, y * f * 2, per * 2, 4);
          al = 0.88 * smooth(-0.1, 1.5, (1 - r) * 0.85 + (n - 0.5) * 1.5 + (m - 0.5) * 2) ** 1.1;
        } else if (kind === 'h') {
          al = 0.34 * smooth(0, 1, 1 - r) * smooth(0.3, 0.65, fbm(x * f * 2, y * f * 3, per * 2, 4));
        } else {
          const n = fbm(x * f * 2 * z, y * f * 2.6 * z, per * 2 * z, 6);
          const torn = kind === 's' ? 3.6 : 2.5;
          const low = v > 0 ? 1.35 : 1; // flatter underneath
          const d = 1 - (u * u + v * v * low) + (n - 0.5) * torn;
          al = smooth(-0.12, kind === 's' ? 1.15 : 0.95, d) ** 1.15;
          const lit = fbm(x * f * 2 * z - 0.1, y * f * 2.6 * z - 0.16, per * 2 * z, 5) - n; // lit from the upper left
          sh = clamp(0.1 + v * 0.5 + lit * 2.6, 0, 0.8) * smooth(0.3, 1.1, d);
        }
        const o = (y * (L + W) + (((x % L) + L) % L)) * 4, a0 = px[o + 3] / 255;
        const a = al + a0 * (1 - al);
        if (a <= 0) continue;
        const col = [255 - 62 * sh, 255 - 45 * sh, 255 - 16 * sh];
        for (let i = 0; i < 3; i++) px[o + i] = (col[i] * al + px[o + i] * a0 * (1 - al)) / a;
        px[o + 3] = a * 255;
      }
    }
  }
  g.putImageData(img, 0, 0);
  g.drawImage(c, 0, 0, W, hh, L, 0, W, hh);
  return { c, L, hh };
}

const ridgeAt = (k) => { const i = clamp(Math.floor(k * 10), 0, 9), u = k * 10 - i; return lerp(RIDGE[i], RIDGE[i + 1], u); };
const at = (list, v) => { let i = 0; while (i < list.length - 2 && list[i + 1] < v) i++; return [i, clamp((v - list[i]) / (list[i + 1] - list[i]), 0, 1)]; };

// The hill and the ground of the near field, still: colour in rgb, how much of the pixel is grass in a.
function paintGround(W, H, top) {
  const gh = H - top;
  const out = new Uint8ClampedArray(W * gh * 4);
  for (let y = 0; y < gh; y++) {
    const Y = (y + top) / H;
    const [j, v] = at(GY, Y);
    const near = smooth(DIP - 0.02, DIP + 0.06, Y);
    for (let x = 0; x < W; x++) {
      const X = x / W;
      const o = (y * W + x) * 4;
      const [i, u] = at(GX, X);
      const p = (x / W) * 1200, q = Y * 800; // texture in the picture's grain, whatever the window's size
      const mown = noise(p / 34, q / 1.7, 4096) + noise(p / 13, q / 1.1 + 90, 4096); // long low streaks across the hill
      const grain = noise(p / 1.8, q / 1.5, 4096);
      const blades = noise(p / 2.2, q / 9, 4096);
      const patch = fbm(p / 90, q / 22, 4096, 3);
      let m = 1 + (mown / 2 - 0.5) * lerp(0.36, 0.2, near) + (grain - 0.5) * 0.2 + (blades - 0.5) * 0.45 * near + (patch - 0.5) * lerp(0.22, 0.5, near);
      // the ditch between hill and field: a brown gap on the left, a dark thread to the right
      const line = DIP + 0.013 - X * 0.014 + (noise(p / 60, 5, 4096) - 0.5) * 0.008;
      const thick = lerp(0.013, 0.006, smooth(0, 0.3, X)) * (0.6 + 0.8 * noise(p / 25, 3, 4096));
      const ditch = smooth(thick, thick * 0.3, Math.abs(Y - line));
      m *= 1 - lerp(0.55, 0.3, smooth(0.1, 0.4, X)) * ditch;
      const brown = ditch * smooth(0.32, 0.1, X);
      for (let c = 0; c < 3; c++) {
        const g = lerp(lerp(GROUND[j][i][c], GROUND[j][i + 1][c], u), lerp(GROUND[j + 1][i][c], GROUND[j + 1][i + 1][c], u), v);
        out[o + c] = lerp(g * m, [64, 46, 44][c] * m * 1.7, brown);
      }
      out[o + 3] = clamp((y + top - ridgeAt(X) * H + (grain - 0.5) * 1.6) + 0.5, 0, 1) * 255;
      // far away on the right: a sliver of blue hills with trees on it
      const far = 0.614 - 0.013 * smooth(0.9, 0.96, X) - 0.003 * noise(p / 20, 2, 4096);
      if (X > 0.9 && out[o + 3] < 200 && Y > far) { const tree = Y > 0.615 - 0.007 * noise(p / 5, 9, 4096); out.set(tree ? [78, 88, 72, 255] : [98, 110, 164, 255], o); }
    }
  }
  return out;
}

export function makeLawn(canvas, calm) {
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, rows = [], flowers = [], bits = [], cuts = [], raf = 0, last = 0, odd = false, t = 0, flinch = 0, drift = 0;
  let sky = null, glow = null, clouds = null, ground = null, G = null; // G: the ground's pixels { W, gh, top, q, still }
  const mouse = { x: -1e4, y: -1e4 };
  const force = calm ? 0.25 : 1; // Reduce Motion: a breath of wind, not a storm

  const resize = () => {
    const nw = canvas.clientWidth, nh = canvas.clientHeight;
    if (!nw || !nh || (nw === w && nh === h)) return;
    w = nw; h = nh;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sky = ctx.createLinearGradient(0, 0, 0, h);
    SKY.forEach(([k, r, g, b]) => sky.addColorStop(k, `rgb(${r},${g},${b})`));
    glow = ctx.createRadialGradient(-0.05 * w, 0.46 * h, 0, -0.05 * w, 0.46 * h, w); // the sky is paler towards the left
    [[0, 0.52], [0.3, 0.33], [0.6, 0.14], [1, 0]].forEach(([k, a]) => glow.addColorStop(k, `rgba(168,203,246,${a})`));
    const q = Math.min(dpr, 1.5);
    const W = Math.round(w * q), H = Math.round(h * q), top = Math.floor(H * 0.52);
    clouds = paintClouds(W, H);
    G = { W, gh: H - top, top, q, still: paintGround(W, H, top) };
    ground = sheet(W, H - top);
    const n = 11;
    rows = Array.from({ length: n }, (_, r) => {
      const d = r / (n - 1), gap = lerp(2, 2.9, d);
      return Array.from({ length: Math.ceil(w / gap) + 2 }, (__, i) => ({
        x: (i - 0.5 + Math.random()) * gap, y: h * lerp(DIP + 0.035, 1.05, d) + (Math.random() - 0.5) * h * 0.03,
        h: h * lerp(0.014, 0.058, d) * (0.6 + Math.random() * 0.8), w: lerp(0.35, 0.8, d), own: (Math.random() - 0.5) * 0.7, tone: Math.floor(Math.random() * 4), cut: 1,
      }));
    });
    flowers = rows.slice(0, 7).flatMap((row, i) => row.filter(() => Math.random() < 0.055 - i * 0.006).map((b) => ({ b, r: 0.7 + i * 0.12 })));
  };

  const wind = (x, d) => 0.1 + Math.sin(x * 0.013 - t * 1.5 + d * 2.4) * 0.3 + Math.sin(x * 0.034 - t * 2.9 + d * 6) * 0.1
    + Math.max(0, Math.sin(x * 0.007 - t * 0.85 + d * 1.5)) ** 3 * 0.55;

  // The hill in the wind: the still picture, each pixel read a little to the side and lit by the gust over it.
  // The wind is worked out every STEP pixels and blended between.
  const STEP = 8;
  const blow = () => {
    const { W, gh, top, q, still } = G;
    const out = ground.img.data;
    const cols = Math.ceil(W / STEP) + 2;
    const line = (yy) => {
      const y = (yy + top) / q, k = y / h, a = new Float32Array(cols);
      const reach = lerp(12, 46, (k - 0.5) * 2) * (1 + flinch);
      for (let i = 0; i < cols; i++) {
        const x = (i * STEP) / q;
        a[i] = wind(x * (508 / w), k * 9) * force;
        const p = 1 - Math.hypot(x - mouse.x, (y - mouse.y) * 1.8) / reach;
        if (p > 0) a[i] -= p * (1.1 + flinch);
      }
      return a;
    };
    let A = null, B = line(0);
    for (let y = 0; y < gh; y++) {
      if (y % STEP === 0) { A = B; B = line(y + STEP); }
      const v = (y % STEP) / STEP, bend = q * lerp(0.8, 3.5, y / gh);
      for (let x = 0; x < W; x++) {
        const i = (x / STEP) | 0, u = x / STEP - i;
        const g = (A[i] + (A[i + 1] - A[i]) * u) * (1 - v) + (B[i] + (B[i + 1] - B[i]) * u) * v;
        const sx = clamp(x - ((g * bend) | 0), 0, W - 1), m = 0.985 + g * 0.17;
        const o = (y * W + x) * 4, s = (y * W + sx) * 4;
        out[o] = still[s] * m; out[o + 1] = still[s + 1] * m; out[o + 2] = still[s + 2] * m; out[o + 3] = still[o + 3];
      }
    }
    ground.g.putImageData(ground.img, 0, 0);
  };

  const frame = (now) => {
    const dt = Math.min((now - (last || now)) / 1000, 0.05);
    last = now; t += dt * (calm ? 0.4 : 1);
    flinch = Math.max(0, flinch - dt * 1.4);
    resize();
    if (!w) { raf = requestAnimationFrame(frame); return; }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    if (!calm) drift = (drift + dt * 2.2 * G.q) % clouds.L;
    ctx.drawImage(clouds.c, (clouds.L - drift) % clouds.L, 0, G.W, clouds.hh, 0, 0, w, clouds.hh / G.q);
    odd = !odd;
    if (odd) blow(); // the hill at half the frames: it is the heavy part and nobody sees the difference
    ctx.drawImage(ground.c, 0, G.top / G.q, w, G.gh / G.q);

    // cut grass on the hill: a paler patch that grows over
    cuts = cuts.filter((c) => (c.life -= dt / REGROW_SECS) > 0);
    for (const c of cuts) {
      ctx.save();
      ctx.beginPath(); ctx.moveTo(0, h * DIP);
      for (let i = 0; i <= 20; i++) ctx.lineTo((i / 20) * w, ridgeAt(i / 20) * h + 1);
      ctx.lineTo(w, h * DIP); ctx.clip();
      ctx.translate(c.x, c.y); ctx.scale(1, 0.45);
      const g = ctx.createRadialGradient(0, 0, c.r * 0.5, 0, 0, c.r);
      g.addColorStop(0, `rgba(178,196,92,${0.6 * Math.min(1, c.life * 1.5)})`); g.addColorStop(1, 'rgba(178,196,92,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, c.r, 0, 7); ctx.fill();
      ctx.restore();
    }

    for (const row of rows) {
      const paths = FIELD_LIGHT.map(() => new Path2D());
      for (const b of row) {
        if (b.cut < 1) b.cut = Math.min(1, b.cut + dt / REGROW_SECS);
        const k0 = b.y / h, g = wind(b.x * (508 / w), k0 * 9) * force, H = b.h * b.cut;
        let lean = (g + b.own) * H * 0.75;
        const dx = b.x - mouse.x, k = 1 - Math.hypot(dx, (b.y - H * 0.5 - mouse.y) * 1.4) / (lerp(20, 46, (k0 - DIP) * 5) * (1 + flinch));
        if (k > 0) lean += (dx < 0 ? -1 : 1) * k * H * (0.8 + flinch * 0.6);
        b.tx = b.x + lean;
        b.ty = b.y - Math.max(H * 0.3, H - (lean * lean) / (H * 2.6)); // a bent blade is a lower blade
        const p = paths[clamp(b.tone + (g > 0.42 * force ? 2 : g > 0.2 * force ? 1 : 0), 0, FIELD_LIGHT.length - 1)];
        p.moveTo(b.x - b.w, b.y);
        p.quadraticCurveTo(b.x - b.w * 0.4 + lean * 0.25, b.y - H * 0.6, b.tx, b.ty);
        p.lineTo(b.x + b.w, b.y);
      }
      paths.forEach((p, i) => { ctx.fillStyle = `rgb(${FIELD.map((v) => Math.round(v * FIELD_LIGHT[i])).join(',')})`; ctx.fill(p); });
    }
    ctx.fillStyle = '#e9dc1c';
    ctx.beginPath();
    for (const { b, r } of flowers) if (b.cut > 0.8) { ctx.moveTo(b.tx + r, b.ty); ctx.arc(b.tx, b.ty, r, 0, 7); }
    ctx.fill();

    // cut blades in the air
    ctx.lineCap = 'round';
    bits = bits.filter((b) => b.life > 0);
    for (const b of bits) {
      b.life -= dt; b.vy += 420 * dt; b.x += (b.vx + 40 * force) * dt; b.y += b.vy * dt; b.a += b.va * dt;
      const c = Math.cos(b.a) * b.l, s = Math.sin(b.a) * b.l;
      ctx.globalAlpha = clamp(b.life * 2.5, 0, 1);
      ctx.strokeStyle = b.c; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(b.x - c, b.y - s); ctx.lineTo(b.x + c, b.y + s); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return {
    point(x, y) { mouse.x = x; mouse.y = y; },
    leave() { mouse.x = mouse.y = -1e4; },
    flinch() { flinch = 1; },
    // cut around (x, y); a better tool (tier) takes a wider bite
    cut(x, y, tier) {
      const R = 24 + tier * 13;
      for (const row of rows) for (const b of row) if ((b.x - x) ** 2 + ((b.y - b.h * 0.5 - y) * 1.4) ** 2 < R * R) b.cut = 0.22 + Math.random() * 0.12;
      if (y < h * (DIP + 0.02)) cuts = [...cuts.slice(-11), { x, y, r: R, life: 1 }];
      for (let i = 0; i < 9 + tier * 4 && bits.length < 120; i++) {
        bits.push({ x: x + (Math.random() - 0.5) * R, y, vx: (Math.random() - 0.5) * 230, vy: -120 - Math.random() * 190, a: Math.random() * 6, va: (Math.random() - 0.5) * 14,
          l: 3 + Math.random() * 5, life: 0.7 + Math.random() * 0.4, c: Math.random() < 0.5 ? '#a3cf3a' : '#5f8a1c' });
      }
    },
    size: () => ({ w, h }),
    pause(on) { cancelAnimationFrame(raf); if (!on) raf = requestAnimationFrame(frame); },
    stop() { cancelAnimationFrame(raf); },
  };
}
