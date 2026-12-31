// src/components/snowSki3d.js
//
// Κατάβαση στην Πάρνηθα in 3D: runs the slope (snowSkiRun.js) at its fixed step and draws it from behind
// the skier. The skier stays at z = 0 and the mountain comes to them; a bend in every material drops the
// distance away, so it reads as downhill. The models are in snowSkiModels.js. Three.js is already in the
// portal for the dice.
import {
  AmbientLight, AnimationMixer, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, DataTexture, DirectionalLight, DoubleSide, DynamicDrawUsage, Euler, Fog, Group, InstancedMesh, Matrix4,
  AdditiveBlending, Mesh, MeshBasicMaterial, MeshToonMaterial, NearestFilter, PerspectiveCamera, PlaneGeometry, Points, PointsMaterial, Quaternion, RedFormat, RepeatWrapping, Scene, SkinnedMesh, SRGBColorSpace, Vector3, WebGLRenderer, BackSide,
} from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { MODELS } from './snowSkiModels';
import { newRun, step, act, itemX, digitNow, LANE, POWERS, STEP, YEAR } from './snowSkiRun';

const FONT = "'Patrick Hand', 'Comic Relief', 'Comic Sans MS', sans-serif";
const INK = '#1e1b2e';
const COUNT_SECS = 2.4;            // 3, 2, 1
const GATE = 7;                    // metres from where you stand to the ribbon
const FORMS = ['wolf', 'deerman', 'goat'];
const TILE = 24;                   // metres of ground in one picture
const BACK_AFTER = 260;            // metres past his stop until he has had enough of the view

const SAYS = {
  go: ['Χαλαρά. Έχουμε όλη τη νύχτα. Σχεδόν.', 'Πάλι εσύ; Ωραία.'],
  hit: ['Αυτό ήταν εκεί από πριν.', 'Το είδα. Ήταν ωραίο.', 'Πάρε τον χρόνο σου. Ο ήλιος δεν τον παίρνει.'],
  low: ['Κάτι σε φωτίζει από πίσω. Σου πάει.', 'Εγώ θα έτρεχα. Δηλαδή όχι, αλλά εσύ τρέξε.'],
  ramp: ['Ωραίος αέρας.', 'Δεκάρι. Με τα χέρια στις τσέπες.'],
  chat: ['Ωραίο βράδυ, ε;', 'Κάνω σκι ανάποδα. Δεν το λέω για να το πω.', 'Από δω φαίνεται όλη η Αθήνα.', 'Μ’ αρέσει η ησυχία. Και το κρακ από τα ρόδια.'],
  year: ['Καλή χρονιά να ’χουμε.'],
  deerman: ['Μισό, αλλάζω. Ήθελα κέρατα.'],
  goat: ['Ο τράγος με κολακεύει, νομίζω.'],
  stop: ['Εγώ θα σταματήσω στα 2.027. Έχει θέα.'],
  beat: ['Σεβασμός. Συνέχισε εσύ.'],
  back: ['Τη χόρτασα τη θέα. Πάμε άλλο λίγο.'],
  cousin: ['Α, ο ξάδερφος. Μην τον κοιτάς στα μάτια.', 'Συγγνώμη γι’ αυτόν. Δεν έχει βρει το ζεν του.'],
  escaped: ['Τα λέμε στο τραπέζι, ξάδερφε.', 'Βλέπεις; Όλα περνάνε. Κι αυτός.'],
  bat: ['Νυχτερίδα; Παλιά σχολή. Γουστάρω.'],
  shade: ['Ομπρέλα τον Γενάρη. Στιλ.'],
  eye: ['Ματάκι; Φτου φτου.'],
  crack: ['Σε ματιάσανε. Πέρασε.'],
  magnet: ['Από το Μοναστηράκι, ε;'],
  mule: ['Ωραίο ζώο. Σε διάλεξε, δεν το διάλεξες.'],
  shave: ['Ξυστά. Ήρεμα.'],
};

const mix = (a, b, k) => a + (b - a) * k;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (v, a, b) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const hash = (x, y) => { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); };
// the snow is flat where you ski and rises on both sides
const bank = (x) => { const a = Math.abs(x); return smooth(a, 4.2, 6) * 0.9 + smooth(a, 7, 18) * 3 + smooth(a, 18, 46) * 9; };

function drawn(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
const snowTexture = () => drawn(1024, 1024, (g, n) => {
  const m = n / TILE;
  g.fillStyle = '#f4f7ff'; g.fillRect(0, 0, n, n);
  g.lineCap = 'round';
  for (let i = 0; i < 74; i++) { // moguls, drawn again across the seams
    const x = hash(i, 1) * n, y = hash(i, 2) * n, r = (0.35 + hash(i, 3) * 0.9) * m;
    g.strokeStyle = i % 3 ? '#cbd7f4' : '#b9c8ee'; g.lineWidth = 5;
    for (const dx of [0, -n, n]) for (const dy of [0, -n, n]) { g.beginPath(); g.moveTo(x + dx - r, y + dy); g.quadraticCurveTo(x + dx, y + dy - r * 0.6, x + dx + r, y + dy); g.stroke(); }
  }
  g.fillStyle = '#d3def8'; // the three groomed lanes
  for (const x of [-1.3, 1.3]) for (let k = 0; k < 8; k++) g.fillRect(n / 2 + (x - 0.05) * m, k * n / 8, 0.1 * m, n / 14);
  g.fillStyle = '#b9c8ee';
  for (const x of [-4.05, 3.95]) g.fillRect(n / 2 + x * m, 0, 0.12 * m, n);
});
const label = (text, w, h, size, color) => drawn(w, h, (g) => { g.fillStyle = color; g.font = `${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h * 0.53); });

// host: the element to fill. beasts: the animals, or null (loadBeasts). ride: svg text of the best tool the player owns, carried on the back.
// on(events, state, countdown) hears what happens, every frame with null. calm = Reduce Motion.
export function playRun(host, { info, ride, calm, on, talkClass, beasts }) {
  const s = newRun(info);
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  const canvas = renderer.domElement;
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none';
  host.append(canvas);
  const talk = document.createElement('p');
  talk.className = talkClass;
  talk.hidden = true;
  host.append(talk);

  const scene = new Scene();
  scene.fog = new Fog('#262e70', 60, 172);
  const cam = new PerspectiveCamera(60, 1, 0.5, 260);
  const amb = new AmbientLight('#ffffff', 1.25);
  const moon = new DirectionalLight('#ffffff', 1.55);
  moon.position.set(-5, 9, 7);
  scene.add(amb, moon);

  // ── materials ── all bend; what the sunlight has reached turns to gold
  const shared = { uBend: { value: 0.00085 }, uFront: { value: 0 } };
  const bend = (mat, { swell = 0, gold = true, glow = 0 } = {}) => { // glow: how much of its own colour it keeps in the dark
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, shared);
      sh.vertexShader = `uniform float uBend;\nvarying float vD;\n${sh.vertexShader}`
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${swell ? `transformed += normalize(normal) * ${swell.toFixed(3)};` : ''}`)
        .replace('#include <project_vertex>', '#include <project_vertex>\nvD = -mvPosition.z;\nfloat far = max(0.0, vD - 9.0);\nmvPosition.y -= far * far * uBend;\ngl_Position = projectionMatrix * mvPosition;');
      if (gold) {
        sh.fragmentShader = `uniform float uFront;\nvarying float vD;\n${sh.fragmentShader}`
          .replace('#include <tonemapping_fragment>', `${glow ? `gl_FragColor.rgb = max(gl_FragColor.rgb, vColor.rgb * ${glow.toFixed(2)});\n` : ''}float lit = 1.0 - smoothstep(uFront - 1.6, uFront + 0.4, vD);\ngl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * vec3(1.15, 0.72, 0.2) + vec3(0.22, 0.09, 0.0), lit);\n#include <tonemapping_fragment>`);
      }
    };
    mat.customProgramCacheKey = () => `ski${swell}${gold}${glow}`;
    return mat;
  };
  const tones = new DataTexture(new Uint8Array([120, 190, 255]), 3, 1, RedFormat);
  tones.minFilter = tones.magFilter = NearestFilter; tones.needsUpdate = true;
  const toon = bend(new MeshToonMaterial({ vertexColors: true, gradientMap: tones }));
  const near = bend(new MeshToonMaterial({ vertexColors: true, gradientMap: tones }), { glow: 0.5 }); // the skiers and the animals
  const lit = bend(new MeshToonMaterial({ vertexColors: true, gradientMap: tones }), { glow: 0.92 });  // whatever is there to be taken
  const ink = bend(new MeshBasicMaterial({ color: INK, side: BackSide }), { swell: 0.055, gold: false });
  const inkThick = bend(new MeshBasicMaterial({ color: INK, side: BackSide }), { swell: 0.075, gold: false });
  const inkThin = bend(new MeshBasicMaterial({ color: INK, side: BackSide }), { swell: 0.034, gold: false });
  const trash = [toon, near, lit, ink, inkThick, inkThin, tones];

  const geos = {};
  const model = (id) => { if (!geos[id]) { geos[id] = MODELS[id](); trash.push(geos[id].fill, geos[id].line); } return geos[id]; };
  const solo = (id) => { const g = new Group(); const { fill, line } = model(id); for (const m of [new Mesh(fill, near), new Mesh(line, inkThick)]) { m.frustumCulled = false; g.add(m); } return g; };

  // one animal with its own bones: play(clip, speed), and hidden until somebody needs it
  const mixers = [];
  const beast = (name) => {
    if (!beasts?.[name]) return null;
    const g = clone(beasts[name].scene);
    const own = [];
    g.traverse((o) => { if (o.isSkinnedMesh) own.push(o); });
    for (const o of own) {
      o.material = near;
      const l = new SkinnedMesh(o.geometry.outline, inkThin);
      l.bind(o.skeleton, o.bindMatrix);
      o.frustumCulled = l.frustumCulled = false;
      o.parent.add(l);
      trash.push(o.geometry, o.geometry.outline, o.skeleton);
    }
    const mixer = new AnimationMixer(g);
    let now = null;
    const box = new Group();
    box.add(g);
    box.visible = false;
    scene.add(box);
    const b = {
      box,
      play(clip, speed = 1) {
        if (now?.id !== clip) { const next = mixer.clipAction(beasts[name].clips.find((c) => c.name === clip)); next.reset().play(); if (now) next.crossFadeFrom(now.action, 0.18); now = { id: clip, action: next }; }
        now.action.timeScale = speed;
      },
      tick(dt) { if (box.visible) mixer.update(dt); },
    };
    mixers.push(b);
    return b;
  };

  // many of one thing: two draw calls
  const M = new Matrix4(), P = new Vector3(), Q = new Quaternion(), E = new Euler(), S = new Vector3();
  const pools = [];
  const pool = (geo, mat, max, line) => {
    const fill = new InstancedMesh(geo, mat, max);
    fill.instanceMatrix.setUsage(DynamicDrawUsage);
    const meshes = [fill];
    if (line) { const l = new InstancedMesh(line, ink, max); l.instanceMatrix = fill.instanceMatrix; meshes.push(l); }
    for (const m of meshes) { m.frustumCulled = false; scene.add(m); }
    const p = {
      n: 0, fill,
      put(x, y, z, { turn = 0, tip = 0, size = 1, wide = size, deep = size } = {}) {
        if (p.n >= max) return -1;
        M.compose(P.set(x, y, z), Q.setFromEuler(E.set(tip, turn, 0)), S.set(wide, size, deep));
        fill.setMatrixAt(p.n, M);
        p.n += 1;
        return p.n - 1;
      },
      done() { for (const m of meshes) m.count = p.n; fill.instanceMatrix.needsUpdate = true; p.n = 0; },
    };
    pools.push(p);
    return p;
  };
  const many = (id, max, mat = toon) => { const { fill, line } = model(id); return pool(fill, mat, max, line); };
  const kinds = { tree: many('tree', 290), rock: many('rock', 40, near), log: many('log', 24, near), branch: many('branch', 24, near), car: many('car', 14, near), deer: many('deer', 10, near), ramp: many('ramp', 8, near), rodi: many('rodi', 150, lit), gold: many('gold', 4, lit), digit: many('digit', 3, lit),
    bat: many('moonBat', 3, lit), shade: many('parasol', 4, lit), eye: many('eye', 4, lit), magnet: many('magnet', 4, lit), scratch: many('scratch', 8, lit), claw: many('claws', 8, near), pole: many('pole', 14), lamp: many('lamp', 16, lit) };
  const disc = new CircleGeometry(1, 18).rotateX(-Math.PI / 2);
  const halo = bend(new MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.55, depthWrite: false }), { gold: false });
  const dark = bend(new MeshBasicMaterial({ color: '#4650a8', transparent: true, opacity: 0.34, depthWrite: false }), { gold: false });
  const juice = bend(new MeshBasicMaterial({ color: '#d3122b', transparent: true, opacity: 0.8, depthWrite: false }), { gold: false });
  const warm = bend(new MeshBasicMaterial({ color: '#ffb84d', transparent: true, opacity: 0.17, depthWrite: false, blending: AdditiveBlending }), { gold: false });
  const wind = bend(new MeshBasicMaterial({ color: '#dfe8ff', transparent: true, opacity: 0.4, depthWrite: false }), { gold: false });
  const spark = new MeshBasicMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false });
  const shadows = pool(disc, dark, 250);
  const halos = pool(disc, halo, 6);
  const splats = pool(disc, juice, 120);  // smashed ρόδια stay on the snow
  const pools2 = pool(disc, warm, 32);    // lantern light
  const streaks = pool(disc, wind, 18);
  const { fill: puffGeo } = model('puff');
  const puffs = pool(puffGeo, toon, 130);
  puffs.fill.setColorAt(0, new Color('#fff'));
  const sparks = pool(puffGeo, spark, 190);
  sparks.fill.setColorAt(0, new Color('#fff'));
  trash.push(disc, dark, halo, juice, warm, wind, spark);

  // ── the ground ──
  const snowPic = snowTexture();
  snowPic.wrapS = snowPic.wrapT = RepeatWrapping;
  snowPic.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const groundGeo = new PlaneGeometry(96, 214, 48, 66).rotateX(-Math.PI / 2).translate(0, 0, -92);
  { const p = groundGeo.attributes.position, uv = groundGeo.attributes.uv; for (let i = 0; i < p.count; i++) { p.setY(i, bank(p.getX(i))); uv.setXY(i, p.getX(i) / TILE + 0.5, -p.getZ(i) / TILE); } groundGeo.computeVertexNormals(); }
  const groundMat = bend(new MeshToonMaterial({ map: snowPic, gradientMap: tones }));
  const ground = new Mesh(groundGeo, groundMat);
  ground.frustumCulled = false;
  scene.add(ground);
  trash.push(snowPic, groundGeo, groundMat);

  // ── signs ──
  const sign = (pic, w, h) => { const geo = new PlaneGeometry(w, h); const mat = bend(new MeshBasicMaterial({ map: pic, transparent: true, side: DoubleSide })); trash.push(pic, geo, mat); const m = new Mesh(geo, mat); m.frustumCulled = false; m.visible = false; scene.add(m); return m; };
  const faces = Object.fromEntries([...new Set(YEAR)].map((d) => [d, sign(label(d, 128, 128, 118, INK), 1.25, 1.25)]));
  const arch = solo('arch');
  const archText = sign(label(`${info.stop.toLocaleString('el-GR')} μ  ·  ΘΕΑ`, 1024, 168, 150, '#fffaf0'), 10, 1.64);
  archText.visible = true;
  archText.position.set(0, 5.6, 0.14);
  arch.add(archText);
  scene.add(arch);
  const gate = solo('arch');
  const gateText = sign(label('ΕΚΚΙΝΗΣΗ', 1024, 168, 150, '#fffaf0'), 10, 1.64);
  gateText.visible = true;
  gateText.position.set(0, 5.6, 0.14);
  gate.add(gateText);
  scene.add(gate);

  // ── who skis ──
  const joint = (parent, id, x, y, z, flip = false) => { const j = solo(id); j.position.set(x, y, z); if (flip) j.scale.x = -1; parent.add(j); return j; };
  const me = new Group(), hip = new Group();
  me.add(hip);
  const torso = joint(hip, 'torso', 0, 0, 0);
  const head = joint(torso, 'head', 0, 0.92, 0);
  const thighs = [-1, 1].map((k) => joint(hip, 'thigh', 0.22 * k, 0, 0));
  const shins = thighs.map((t) => joint(t, 'shin', 0, -0.4, 0));
  const arms = [-1, 1].map((k) => joint(torso, 'arm', 0.38 * k, 0.62, -0.04, k < 0));
  const cape = joint(torso, 'cape', 0, 0.7, 0.1);
  const tape = [-1, 1].map((k) => joint(gate, 'ribbon', 5.1 * k, 1.15, 0, k > 0));
  scene.add(me);
  if (ride) {
    const img = new Image();
    img.onload = () => {
      if (dead) return;
      const tool = sign(drawn(256, 256, (g) => g.drawImage(img, 0, 0, 256, 256)), 1.1, 1.1);
      tool.material.alphaTest = 0.4;
      tool.visible = true;
      tool.position.set(0, -0.42, 0.62); tool.rotation.set(-0.3, 0, 0.2);
      cape.add(tool);
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(ride)}`;
  }
  const bat = solo('bat');
  const wings = [-1, 1].map((k) => joint(bat, 'wing', 0.2 * k, 0.1, 0.1, k < 0));
  const parasol = joint(torso, 'parasol', 0.3, 0.75, 0.1);
  const charm = joint(me, 'eye', 0, 0, 0);
  const horseshoe = joint(me, 'magnet', 0, 0, 0);
  scene.add(bat);
  const mule = beast('mule'), cousin = beast('cousin');
  const herd = beasts ? { deer: [beast('deer'), beast('deer'), beast('deer')], boar: [beast('boar'), beast('boar')], sheep: [beast('sheep'), beast('sheep')] } : null;

  const him = FORMS.map((f) => {
    const g = solo(f);
    g.legs = [-1, 1].map((k) => joint(g, 'hisLeg', 0.33 * k, 0.95, 0));
    g.scarf = joint(g, 'scarf', 0.34, 2.4, 0.58);
    g.visible = false;
    scene.add(g);
    return g;
  });

  // ── everybody's flag, where their longest run ended ──
  const apart = [];
  for (const b of info.board) if (!b.me && b.best > 60 && apart.length < 24 && !apart.some((a) => a.best - b.best < 8)) apart.push(b); // on a crowded board, not one on top of the other
  const flags = [...apart.map((b) => ({ y: b.best, name: b.name, mine: false })), ...(info.mine.best > 60 ? [{ y: info.mine.best, name: 'Το ρεκόρ σου', mine: true }] : [])]
    .map((f, i) => {
      const side = i % 2 ? 1 : -1;
      const m = sign(drawn(512, 128, (g) => {
        g.fillStyle = f.mine ? '#ffd23f' : '#fffaf0'; g.strokeStyle = INK; g.lineWidth = 12;
        g.beginPath(); g.roundRect(8, 8, 496, 112, 18); g.fill(); g.stroke();
        let size = 62; do { size -= 4; g.font = `${size}px ${FONT}`; } while (g.measureText(f.name).width > 456 && size > 24);
        g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(f.name, 256, 68);
      }), 3.5, 0.875);
      return { ...f, m, x: side * 4.75 };
    });

  // ── falling snow ──
  const flakes = new BufferGeometry();
  const FL = calm ? 0 : 240;
  const fp = new Float32Array(FL * 3);
  for (let i = 0; i < FL; i++) { fp[i * 3] = (hash(i, 5) - 0.5) * 44; fp[i * 3 + 1] = hash(i, 6) * 17; fp[i * 3 + 2] = 6 - hash(i, 7) * 60; }
  flakes.setAttribute('position', new BufferAttribute(fp, 3));
  const flakePic = drawn(32, 32, (g) => { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(16, 16, 14, 0, 7); g.fill(); });
  const flakeMat = new PointsMaterial({ map: flakePic, size: 0.15, transparent: true, opacity: 0.9, depthWrite: false });
  const snow = new Points(flakes, flakeMat);
  snow.frustumCulled = false;
  scene.add(snow);
  trash.push(flakes, flakePic, flakeMat);

  // ── state of the picture ──
  let w = 1, h = 1, dpr = Math.min(window.devicePixelRatio || 1, 2), far = 8.6, tall = 0;
  let raf = 0, last = 0, left = 0, count = COUNT_SECS, dead = false;
  let slow = 0, frames = 0;
  let camX = 0, lean = 0, shake = 0, front = 0, burnt = 0, squat = 0, spring = 0, limbo = 0, whip = 0, freeze = 0, kick = 0, torn = -1;
  let trick = null, tricks = Math.floor(Math.random() * 3), mark = 500;
  let shells = [], stars = [], juices = [];
  const track = [];
  let bits = [];
  let form = 0, puff = 0, hx = 5.2, backAt = 0, rejoin = 1, hy = 0, flap = 0, ride1 = 0;
  let line = null, saidAt = -9, nextChat = 14, warned = false, stopSaid = false;
  const said = {};
  const palette = { fog: [new Color('#262e70'), new Color('#ffc59b')], amb: [new Color('#6674d0'), new Color('#ffe0c8')], moon: [new Color('#9aabf8'), new Color('#ffd9a0')] };
  const white = new Color('#ffffff');

  const resize = () => {
    w = host.clientWidth || 1; h = host.clientHeight || 1;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    tall = clamp((1.1 - cam.aspect) / 0.6, 0, 1); // 1 = a phone held upright
    cam.fov = mix(49, 68, tall);
    far = Math.max(9.4, 3.5 / (Math.tan((cam.fov * Math.PI) / 360) * cam.aspect));
    cam.updateProjectionMatrix();
  };

  const spray = (x, y, z, n, color = white, up = 6, size = 0.3) => {
    for (let i = 0; i < (calm ? n / 3 : n); i++) bits.push({ x: x + (Math.random() - 0.5), y: y + Math.random() * 0.5, z, vx: (Math.random() - 0.5) * 7, vy: (0.3 + Math.random()) * up, vz: 3 + Math.random() * 6, life: 0.35 + Math.random() * 0.45, size: size * (0.5 + Math.random()), color });
    if (bits.length > 130) bits.splice(0, bits.length - 130);
  };
  const C = { red: new Color('#e63946'), gold: new Color('#ffd23f'), ash: new Color('#5b5560'), fire: new Color('#ff8a3d'), puff: new Color('#d9c7ff'), blue: new Color('#4d8dff') };

  // fireworks over Athens: it is New Year's night
  const FIRE = ['#ff5a6e', '#ffd23f', '#7be0ff', '#c79bff', '#8dff9e'].map((c) => new Color(c));
  const cheer = (n = 3) => { if (!calm) for (let i = 0; i < n; i++) shells.push(s.t + burnt + i * 0.22 + Math.random() * 0.1); };
  const sky = (dt) => {
    while (shells.length && shells[0] <= s.t + burnt) {
      shells.shift();
      const side = Math.random() < 0.5 ? -1 : 1, x = camX + side * mix(12 + Math.random() * 26, 7 + Math.random() * 10, tall), y = mix(11, 17, tall) + Math.random() * mix(5, 11, tall), color = FIRE[Math.floor(Math.random() * FIRE.length)];
      for (let i = 0; i < 34; i++) { const a = i * 2.4, up = 1 - (2 * (i + 0.5)) / 34, r = Math.sqrt(1 - up * up), v = 10 + Math.random() * 3; stars.push({ x, y, z: -95, vx: Math.cos(a) * r * v, vy: up * v, vz: Math.sin(a) * r * v, life: 1.3, color }); }
      if (stars.length > 190) stars.splice(0, stars.length - 190);
    }
    stars = stars.filter((b) => { b.life -= dt; const drag = 1 - dt * 1.4; b.vx *= drag; b.vy = b.vy * drag - 5 * dt; b.vz *= drag; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; return b.life > 0; });
    for (const b of stars) { const i = sparks.put(b.x, b.y, b.z, { size: 0.95 * Math.min(1, b.life * 1.3) }); if (i >= 0) sparks.fill.setColorAt(i, b.color); }
    if (sparks.fill.instanceColor) sparks.fill.instanceColor.needsUpdate = true;
  };

  const say = (kind, force) => {
    if (!force && s.t - saidAt < 3.2) return;
    said[kind] = (said[kind] ?? (kind === 'go' ? Math.floor(Math.random() * 2) - 1 : -1)) + 1;
    line = { text: SAYS[kind][said[kind] % SAYS[kind].length], until: s.t + 3.2 };
    talk.textContent = line.text;
    saidAt = s.t;
  };

  const happened = (ev) => {
    for (const e of ev) {
      if (e === 'hit') { shake = calm ? 0 : 0.45; freeze = 0.09; trick = null; spray(s.x, 0.4, 0, 34, white, 9, 0.5); say('hit', true); }
      if (e === 'jump' || e === 'ramp') spring = -7; // off the legs
      if (e === 'ramp') { trick = calm ? null : { kind: tricks % 3, from: s.t }; tricks += 1; kick = 1; }
      if (e === 'duck' && trick && s.air && !trick.cut) trick.cut = { u: trick.u || 0, t: s.t, secs: Math.max(0.05, s.h / 27) }; // straight down: the turn is over before the snow is
      if (e === 'land') { spray(s.x, 0.1, 0.3, trick ? 34 : 14, white, trick ? 8 : 6, trick ? 0.45 : 0.3); spring = trick ? 13 : 8; if (trick && !calm) shake = 0.16; trick = null; } // the knees take it
      if (['gold', 'mule', 'bat'].includes(e)) kick = 1;
      if (e === 'rodi' && s.h < 1.4) { juices.push({ x: s.x + (Math.random() - 0.5) * 0.5, y: s.y + 0.7, r: 0.4 + Math.random() * 0.28, a: Math.random() * 6 }); if (juices.length > 36) juices.shift(); }
      if (e === 'year' || e === 'beat') cheer(6);
      if (e === 'rodi') spray(s.x, 0.8 + s.h, -0.6, s.magnet || s.bat ? 3 : 6, C.red, 6, 0.14);
      if (e === 'gold') spray(s.x, 0.8, -0.6, 26, C.gold, 9, 0.35);
      if (e === 'smash') { shake = calm ? 0 : 0.18; freeze = 0.045; spray(s.x, 1.2, -1, 24, white, 10, 0.5); }
      if (e === 'digit' || e === 'year') spray(s.x, 1.2, -0.6, 26, C.gold, 9, 0.3);
      if (e === 'year' || e === 'beat') say(e, true);
      if (['ramp', 'shade', 'eye', 'magnet', 'mule'].includes(e)) say(e);
      if (['bat', 'cousin', 'escaped', 'crack'].includes(e)) say(e, true);
      if (e === 'shave' && Math.random() < 0.12) say('shave');
      if (['shade', 'eye', 'magnet', 'mule'].includes(e)) spray(s.x, 1, -0.6, 16, C.gold, 8, 0.3);
      if (e === 'bat' || e === 'bat-off') spray(s.x, 1 + s.h, 0, 36, C.puff, 6, 0.55);
      if (e === 'crack') { shake = calm ? 0 : 0.25; freeze = 0.07; spray(s.x, 1.2, -0.4, 26, C.blue, 9, 0.3); }
      if (e === 'mule-off') spray(s.x, 1, 0, 30, white, 7, 0.45);
      if (e === 'cousin') shake = calm ? 0 : 0.5;
      if (e === 'over') { spray(s.x, 1, 0, 50, C.ash, 7, 0.5); spray(s.x, 1, 0, 40, C.fire, 9, 0.35); line = null; }
    }
    if (ev.length) on(ev, s, count);
  };
  const move = (m) => { if (count > 0 || s.over) return; const e = act(s, m); if (e) happened([e]); };

  function rival(dt) {
    const wants = Math.min(FORMS.length - 1, Math.floor(s.y / (info.stop / FORMS.length)));
    let ahead = mix(12, 17, tall) + Math.sin(s.t * 0.33) * 4.5;
    if (s.beat && s.y > info.stop + BACK_AFTER) {
      if (!backAt) { backAt = s.t; rejoin = 0; say('back', true); }
      rejoin = Math.min(1, rejoin + dt / 2.5);
      ahead = mix(-14, ahead, smooth(rejoin, 0, 1));
    }
    ahead = mix(2.2, ahead, smooth(s.t, 0.2, 4)); // you leave together
    const y = backAt ? s.y + ahead : Math.min(info.stop - 1.5, s.y + ahead);
    const there = !backAt && y >= info.stop - 1.6;
    if (!there && !s.over) {
      if (wants !== form) { form = wants; puff = 0.55; spray(hx, 2 + hy, s.y - y, 40, C.puff, 7, 0.6); say(FORMS[form], true); }
      if (s.t > nextChat) { nextChat = s.t + 17; say('chat'); }
      if (!stopSaid && y > info.stop - 330) { stopSaid = true; say('stop', true); }
    }
    const side = there ? 1 : Math.sin(s.t / 7 + 1) > 0 ? 1 : -1;
    const goal = side * mix(5.5, 4.7, tall);
    const was = hx;
    hx += clamp(goal - hx, -9 * dt, 9 * dt);
    const hop = Math.abs(goal - was) > 0.4 && !there ? Math.sin(clamp((hx * side + 5) / 10, 0, 1) * Math.PI) * 3.4 : 0; // over your head, never through you
    hy = 0.1 + bank(hx) + hop;
    const sway = calm ? 0 : Math.sin(s.t * 2.2);
    him.forEach((g, i) => {
      g.visible = i === form;
      if (i !== form) return;
      g.position.set(hx + (there ? 0 : sway * 0.25), hy, s.y - y);
      g.rotation.set(0, (there ? 0.5 : -hx * 0.045) + sway * 0.12 + (calm ? 0 : Math.PI * (1 - smooth(s.t, 0.1, 0.8))), // then turns round, to ski backwards
         -sway * 0.06);
      g.scale.setScalar(0.86 * (1 + puff * 0.5));
      const push = there || calm ? 0 : Math.sin(s.t * 2.2) * 0.22; // long, lazy strides
      g.legs[0].rotation.set(push, 0, 0.05); g.legs[1].rotation.set(-push, 0, -0.05);
      g.scarf.rotation.set(calm ? -0.15 : -0.35 - Math.abs(Math.sin(s.t * 5)) * 0.35, 0, 0.2 + (calm ? 0 : Math.sin(s.t * 7) * 0.2));
    });
    shadows.put(hx, bank(hx) + 0.05, s.y - y, { size: 1, wide: 1.1, deep: 0.8 });
    puff = Math.max(0, puff - dt * 1.8);
    return s.y - y;
  }

  // a deer, a boar or a sheep of flesh and bones; false when they are all busy
  const animal = (it, x, z) => {
    const h = hash(it.y, 3), kind = h < 0.5 ? 'deer' : h < 0.75 ? 'boar' : 'sheep';
    const b = herd?.[kind] && (herd[kind].find((q) => q.it === it) || herd[kind].find((q) => !q.it));
    if (!b) return false;
    b.it = it; b.seen = true;
    b.box.position.set(x, 0, z);
    b.box.rotation.y = it.from * 1.4;
    b.box.scale.setScalar(kind === 'deer' ? 1 : 1.35);
    b.play('walk', it.y > s.y ? 1.7 : 0.6);
    return true;
  };
  function things(now) {
    const float = calm ? 0 : Math.sin(now / 300) * 0.1;
    if (mule && !s.mule) mule.seen = false;
    for (const it of s.items) {
      if (it.gone) continue;
      const z = s.y - it.y;
      if (z > 13) continue;
      if (z < -190) break;
      let x = itemX(it, s.y);
      const k = kinds[it.type];
      if (it.type === 'rodi' || it.type === 'gold') {
        let up = it.h || 0;
        if (s.magnet > 0 && it.type === 'rodi' && z < 0 && z > -15) { const pull = smooth(z, -15, -1.5); x = mix(x, s.x, pull); up = mix(up, s.h, pull); }
        k.put(x, up + 0.1 + (calm ? 0 : Math.sin(now / 260 + it.y) * 0.08), z, { turn: now / 700, size: it.type === 'gold' ? 1.7 : 0.95 });
        if (up < 3) shadows.put(x, 0.04, z, { size: 1, wide: 0.4, deep: 0.3 });
      } else if (it.type === 'digit') {
        if (s.taken >= YEAR.length) continue;
        const up = calm ? 0.2 : 0.2 + Math.sin(now / 330) * 0.14;
        k.put(x, up, z, { size: 1.15 });
        const f = faces[digitNow(s)];
        if (!f.visible) { f.visible = true; f.position.set(x, up + 1.32, z + 0.16); }
        shadows.put(x, 0.04, z, { size: 1, wide: 0.8, deep: 0.4 });
      } else if (it.type === 'mule' || POWERS.includes(it.type)) {
        if (it.type !== 'mule') k.put(x, 0.25 + float, z, { turn: calm ? 0 : Math.sin(now / 420) * 0.6, size: it.type === 'shade' ? 0.95 : 1.25 });
        else if (mule && !s.mule) { mule.seen = true; mule.box.position.set(x, 0, z); mule.box.rotation.y = 0.35; mule.box.scale.setScalar(1.1); mule.play('trot', 0.6); } else if (!mule) kinds.deer.put(x, 0, z);
        halos.put(x, 0.06, z, { size: 1, wide: 1.25, deep: 1.25 });
      } else if (it.type === 'claw') { // scratches first, then the claws themselves
        const secs = -z / s.v;
        if (secs < 2.3 && z < 6 && (calm || secs < 1.1 || Math.floor(now / 110) % 3)) kinds.scratch.put(x, 0, z, { size: 1, wide: 1.15 });
        const out = smooth(-secs, -1.15, -0.75);
        if (out > 0) { k.put(x, (out - 1) * 2.2, z); if (!it.burst) { it.burst = true; spray(x, 0.3, z, 14, white, 8, 0.45); } }
      } else if (it.type === 'deer' && animal(it, x, z)) {
        shadows.put(x, 0.03, z, { size: 1, wide: 1.1, deep: 0.6 });
      } else {
        k.put(x, 0, z, { turn: it.type === 'deer' ? -it.from * 1.25 : it.type === 'car' ? (it.flip ? 0.1 : -0.1) : it.type === 'tree' || it.type === 'rock' ? hash(it.y, 1) * 6 : 0, size: it.type === 'tree' ? 0.95 : 1 });
        if (it.type !== 'ramp') shadows.put(x, 0.03, z + 0.15, { size: 1, wide: it.type === 'car' ? 1.35 : 1.25, deep: it.type === 'car' ? 2.6 : 0.85 });
      }
    }
    for (const list of Object.values(herd || {})) for (const b of list) { if (!b.seen) b.it = null; b.box.visible = !!b.seen; b.seen = false; }
    for (const f of flags) {
      const z = s.y - f.y;
      f.m.visible = z > -170 && z < 13;
      if (!f.m.visible) continue;
      const y = bank(f.x);
      kinds.pole.put(f.x, y, z);
      f.m.position.set(f.x + Math.sign(f.x) * 1.8, y + 2.02, z);
    }
    for (let k = Math.floor((s.y - 9) / 13); k < (s.y + 105) / 13; k++) { // lanterns, now left, now right
      const x = (k % 2 ? 1 : -1) * 4.5, z = s.y - k * 13 - 4;
      if (z > 8) continue;
      kinds.lamp.put(x, bank(x), z);
      pools2.put(x * 0.86, 0.035, z, { size: 1, wide: 3, deep: 3.4 }); pools2.put(x * 0.92, 0.036, z, { size: 1, wide: 1.4, deep: 1.7 });
    }
    // the forest on both sides, always the same trees in the same places
    const D = 5.2;
    for (let k = Math.floor((s.y - 9) / D); k < (s.y + 172) / D; k++) for (const side of [-1, 1]) for (let j = 0; j < 4; j++) {
      const r = hash(k * 3 + side, j + 1);
      if (r < 0.12) continue;
      const x = side * (8.6 + j * 4.6 + r * 3.4);
      kinds.tree.put(x, bank(x) - 0.15, s.y - k * D - hash(k, j * side) * 4, { turn: r * 6, size: 1.05 + hash(j, k) * 0.75 });
    }
  }

  function skier(dt, now) {
    const waiting = count > 0 && !s.t;
    const side = clamp((s.lane * 2.6 - s.x) / 2, -1, 1);
    lean = mix(lean, side, Math.min(1, dt * 12));
    ride1 = mix(ride1, s.mule > 0 ? 1 : 0, Math.min(1, dt * 14));
    // two springs. How deep in the knees: he sinks when he lands and bounces back up. And the limbo: under a
    // branch he throws himself back until he nearly lies on his skis, then whips up again
    const beat = waiting && !calm ? Math.sin(((count / 0.8) % 1) * Math.PI) ** 2 : 0; // a bob for 3, 2, 1
    const want = s.duck > 0 ? 1 : waiting ? 0.08 + beat * 0.26 + smooth(count, 0.45, 0) * 0.5 : s.air ? 0.34 : 0.08 + clamp((s.v - 18) / 40, 0, 0.3);
    for (let n = Math.ceil(dt / 0.012), h1 = dt / n; n > 0; n--) { spring += ((want - squat) * 420 - spring * 27) * h1; squat += spring * h1; whip += (((s.duck > 0 ? 1 : 0) - limbo) * 380 - whip * 25) * h1; limbo += whip * h1; }
    const tuck = clamp(squat, -0.12, 1.1);
    const roll = s.down > 0 ? 1 - s.down / 0.9 : 0;
    const wob = calm || s.air ? 0 : Math.sin(now / 90) * 0.02;
    const push = waiting || calm ? 0 : clamp(1 - (s.t - 0.25) / 1.9, 0, 1) * (s.air || s.duck > 0 || s.mule > 0 ? 0 : 1); // skating up to speed
    const skate = Math.sin(s.t * 10.5);
    // in the air off a ramp: a backflip, a spin, or a spin with everything stretched out
    const u = !trick || !s.air ? 0 : trick.cut ? mix(trick.cut.u, 1, smooth(s.t - trick.cut.t, 0, trick.cut.secs)) : smooth(s.t - trick.from, 0.12, 1.22);
    if (trick) trick.u = u;
    const flip = trick?.kind === 0 ? u * Math.PI * 2 : 0, turn = trick && trick.kind > 0 ? u * Math.PI * (trick.kind === 1 ? 2 : 4) : 0;
    const flying = s.bat > 0;
    const pitch = (s.air && !trick ? clamp(s.vy, -10, 10) * 0.018 : 0) + flip - smooth(roll, 0, 0.85) * Math.PI * 2;
    const mid = 1.05; // he turns over around his middle, not around his feet
    me.position.set(s.x + skate * push * 0.22, 0.1 + ride1 * 1.12 + s.h + (roll ? Math.sin(roll * Math.PI) * 0.9 : 0) + mid * (1 - Math.cos(pitch)), -mid * Math.sin(pitch));
    me.rotation.set(pitch, -lean * 0.5 + turn, -lean * 0.34 + wob - skate * push * 0.13);
    const shown = s.over ? Math.max(0, 1 - burnt * 1.6) : 1;
    const blink = s.safe > 0 && !s.over && !s.down && !calm && Math.floor(now / 80) % 2;
    me.visible = shown > 0.02 && !blink && !flying;
    bat.visible = shown > 0.02 && flying;
    // the body on its joints. Hip, knee and ankle fold together so the skis stay flat under him
    const stride = calm || s.air || s.down || waiting ? 0 : Math.sin(now / 190) * 0.13 * (1 - tuck);
    const wide = trick?.kind === 2 ? Math.sin(u * Math.PI) : 0; // stretched out
    const knee = Math.max(0.03, 0.3 + tuck * 1.12) * (1 - wide * 0.8);
    hip.position.set(0, mix(0.4 + 0.4 * Math.cos(knee), 0.8, ride1), mix(0.4 * Math.sin(knee) - 0.12, 0, ride1));
    thighs.forEach((l, i) => {
      const k = i ? 1 : -1, w = Math.max(0, skate * k) * push, flail = roll ? Math.sin(now / 60 + i * 2) * 0.6 : 0;
      const bent = mix(knee + stride * k + flail, 0.95, ride1);
      l.rotation.set(bent, -k * w * 0.4, k * (0.03 + ride1 * 0.75 + w * 0.55 + (s.air ? 0.1 : 0) + wide * 0.75));
      shins[i].rotation.set(ride1 ? mix(-bent, -0.7, ride1) : -bent - stride * k * 0.3 + (s.air ? 0.12 : 0), 0, -k * w * 0.35);
    });
    const back = clamp(limbo, -0.2, 1.08);
    const bow = mix(-(0.12 + tuck * 0.9 + push * 0.4) * (1 - ride1 * 0.45) * (1 - wide), 1.26, back);
    torso.rotation.set(bow, skate * push * 0.18, 0);
    head.rotation.set(mix(-bow * 0.82 + tuck * 0.2, 0.2, clamp(back, 0, 1)), waiting || calm ? 0 : lean * -0.25, waiting && !calm ? Math.sin(now / 260) * 0.06 : 0);
    const drive = waiting ? mix(1.05 + beat * 0.25, 1.75, smooth(count, 0.45, 0)) : s.t < 0.55 && !calm ? mix(1.75, -1.0, smooth(s.t, 0, 0.34)) : null; // both poles in, then one long push
    arms.forEach((a, i) => {
      const k = i ? 1 : -1, flail = roll ? Math.sin(now / 55 + i * 2.4) * 1.3 : 0;
      a.rotation.set(drive ?? ((s.air ? 0.45 : -stride * 2.4 * k + push * skate * k * 1.05) + tuck * 0.42 * (1 - back) + flail - back * 0.25), 0, k * (0.32 + Math.max(0, back) * 1.05 + (s.air ? 0.85 : 0) + wide * 0.7 + lean * k * 0.4 + Math.abs(flail)));
    });
    if (s.shade > 0) arms[1].rotation.set(2.5 + (tuck - back * 1.6) * 0.6, 0, 0.3);
    cape.rotation.set(back * 0.5 + 0.24 + (s.v / 34) * 0.42 + (s.air ? clamp(-s.vy, -4, 10) * 0.05 : 0) + (calm ? 0 : Math.sin(now / 95) * 0.07), 0, calm ? 0 : Math.sin(now / 140) * 0.05);
    parasol.visible = s.shade > 1.6 || (s.shade > 0 && !!(Math.floor(now / 120) % 2));
    parasol.rotation.set(-bow * 0.8 - 0.12, calm ? 0 : now / 900, 0);
    charm.visible = s.eye;
    charm.position.set(calm ? 0.95 : Math.cos(now / 420) * 1.0, 0.75 + (calm ? 0 : Math.sin(now / 260) * 0.12), calm ? 0 : Math.sin(now / 420) * 0.7);
    charm.scale.setScalar(0.42);
    horseshoe.visible = s.magnet > 1.6 || (s.magnet > 0 && !!(Math.floor(now / 120) % 2));
    horseshoe.position.set(0, 2.75, -0.1); horseshoe.scale.setScalar(0.72); horseshoe.rotation.set(-1.2, 0, calm ? 0 : Math.sin(now / 120) * 0.12);
    if (flying) {
      flap += dt * (calm ? 9 : 17);
      bat.position.set(s.x, s.h - 0.1 + (calm ? 0 : Math.sin(flap) * -0.12), 0);
      bat.rotation.set(-0.3, -lean * 0.5, -lean * 0.6);
      bat.scale.setScalar(0.78 * shown);
      wings.forEach((g, i) => { g.rotation.z = (i ? 1 : -1) * Math.sin(flap) * 0.75; });
    }
    if (mule) {
      if (s.mule > 0) {
        mule.seen = true;
        mule.box.position.set(s.x, s.h, -0.05);
        mule.box.rotation.set(s.air ? clamp(s.vy, -8, 8) * 0.035 : 0, -lean * 0.45, -lean * 0.16);
        mule.box.scale.setScalar(1.1);
        mule.play('trot', s.air ? 0.4 : 2.1);
      }
      mule.box.visible = !!mule.seen && !(s.mule > 0 && blink) && !(s.mule > 0 && s.mule < 1.6 && Math.floor(now / 120) % 2);
    }
    const big = 1.06 * shown * (s.gold > 0 && !calm && !s.mule ? 1.08 + Math.sin(now / 70) * 0.05 : 1);
    me.scale.set(big, big * (1 - (calm ? 0 : clamp(spring * 0.008, -0.07, 0.07))), big);
    // the closer the light behind, the longer the shadow in front
    const close = 1 - clamp(s.sun / info.sun.max, 0, 1);
    const long = 0.7 + close * close * 5;
    if (!s.over) shadows.put(s.x, 0.05, -long + 0.6, { size: 1, wide: (s.mule > 0 ? 0.95 : 0.75) / (1 + s.h * 0.12), deep: long });
    if (!s.over && !s.air && !s.down && count <= 0) {
      if (Math.abs(lean) > 0.25) spray(s.x - lean * 0.6, 0.1, 0.8, 2, white, 4, 0.32);
      else if (Math.random() < 0.35) spray(s.x + (Math.random() - 0.5), 0.05, 1, 1, white, 2, 0.24);
      if (s.gold > 0) spray(s.x, 0.6, 0.8, 1, C.gold, 5, 0.3);
    }
  }

  // The cousin overtakes on the side away from the chill one, takes a lane ahead and strikes as you come.
  let side2 = 1, struck = null;
  function lair() {
    if (!cousin) return;
    const z = s.zone;
    const i = z ? z.strikes.findIndex((k) => k.y > s.y - 3) : -1;
    cousin.box.visible = i >= 0;
    if (i < 0) return;
    const k = z.strikes[i], before = z.strikes[i - 1];
    if (struck !== k) { struck = k; side2 = hx > 0 ? -1 : 1; }
    const from = before ? before.y + 3 : z.from, y0 = before ? before.y : k.y + 6;
    const u = clamp((s.y - from) / ((k.y - from) * 0.55), 0, 1), run = 1 - (1 - u) ** 2;
    const x0 = before ? before.lanes[0] * LANE : side2 * 15, x1 = k.lanes[0] * LANE;
    const y = mix(y0, k.y, run), x = mix(x0, x1, run) + (before ? Math.sin(u * Math.PI) * side2 * 5.4 : 0);
    const close = (k.y - s.y) / s.v < 0.95;
    cousin.box.position.set(x, bank(x), s.y - y - 0.5);
    cousin.box.rotation.y = u < 1 ? (before ? -side2 * Math.cos(u * Math.PI) * 0.7 : side2 * 1.3) : Math.PI;
    cousin.box.scale.setScalar(1.5);
    if (u < 1) cousin.play('run', 1.7); else cousin.play(close ? 'attack_claw' : 'roar', close ? 1.3 : 1.6);
    shadows.put(x, bank(x) + 0.05, s.y - y, { size: 1, wide: 1.1, deep: 0.8 });
    if (u < 1 && Math.random() < 0.6) spray(x, bank(x), s.y - y, 1, white, 4, 0.4);
  }

  // two grooves behind the skis, juice where the ρόδια were, and air rushing past when it is fast
  function marks(now) {
    if (!s.air && !s.over && (!track.length || s.y - track[0].y > 0.42)) { track.unshift({ x: s.x, y: s.y, w: s.down > 0 ? 0.5 : 0.09 }); if (track.length > 26) track.pop(); }
    for (const q of track) if (s.y - q.y > 0.5) for (const k of [-1, 1]) shadows.put(q.x + 0.23 * k, 0.03, s.y - q.y, { size: 1, wide: q.w, deep: 0.34 });
    juices = juices.filter((q) => s.y - q.y < 11);
    for (const q of juices) { const z = s.y - q.y; splats.put(q.x, 0.045, z, { size: 1, wide: q.r, deep: q.r * 1.5 }); for (const k of [1, 2.3]) splats.put(q.x + Math.cos(q.a * k) * q.r * 1.7, 0.046, z + Math.sin(q.a * k) * q.r * 1.9, { size: 1, wide: q.r * 0.3, deep: q.r * 0.42 }); }
    const rush = calm || s.over || count > 0 ? 0 : s.gold > 0 || s.mule > 0 || s.bat > 0 ? 18 : Math.round(smooth(s.v, 24, 34) * 14);
    for (let i = 0; i < rush; i++) { const k = i % 2 ? 1 : -1; streaks.put(camX + k * (3.6 + hash(i, 11) * 4), 1 + hash(i, 12) * 5, ((i * 7.3 + s.y * 1.7) % 62) - 54, { size: 1, wide: 0.035, deep: 1.6 + hash(i, 13) * 2 }); }
  }

  function camera(dt, now) {
    camX = mix(camX, s.x * mix(0.62, 0.86, tall), Math.min(1, dt * 7));
    const j = shake * (calm ? 0 : 1);
    const fast = clamp((s.v - info.speed.start) / 25, 0, 1);
    kick = Math.max(0, kick - dt * 1.3);
    const fov = mix(49, 68, tall) + (calm ? 0 : fast * 5 + kick * kick * 9);
    if (Math.abs(fov - cam.fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.position.set(camX + Math.sin(now / 21) * j * 0.5, mix(6.3, 6.9, tall) + s.h * 0.35 + Math.cos(now / 17) * j * 0.5, far - (calm ? 0 : fast * 0.8));
    cam.lookAt(camX * 0.8 + s.x * 0.12, 0.9 + s.h * 0.25, -9);
    if (!calm) cam.rotateZ(-lean * 0.025);
    // the start: from his face, round his shoulder, to the place behind him
    if (count > 0 && !s.t && !calm) {
      const u = smooth(1 - count / COUNT_SECS, 0.12, 1), a = 2.55 * (1 - u), r = mix(mix(5.2, 5.8, tall), cam.position.z, u * u);
      P.set(0, 0.9, -9).lerp(S.set(0, mix(2.1, 1.9, tall), 0), 1 - u ** 4); // he stays in the middle until it is behind him
      cam.position.set(Math.sin(a) * r, mix(1.7, cam.position.y, u), Math.cos(a) * r);
      cam.lookAt(P);
    }
    shake = Math.max(0, shake - dt);
  }

  function bubble(z) {
    const show = line && s.t < line.until && !s.over && z < 3;
    talk.hidden = !show;
    if (!show) return;
    P.set(hx, hy + 4.5, z).project(cam);
    if (!line.w) { line.w = talk.offsetWidth; line.h = talk.offsetHeight; }
    const { w: bw, h: bh } = line;
    const x = clamp(((P.x + 1) / 2) * w - bw / 2, 8, w - bw - 8), y = clamp(((1 - P.y) / 2) * h - bh, 142, h * 0.55);
    talk.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }

  function frame(now) {
    if (dead) return;
    raf = requestAnimationFrame(frame);
    const raw = (now - (last || now)) / 1000, dt = Math.min(0.1, raw);
    last = now;
    const live = freeze > 0 && !calm ? dt * 0.12 : dt; // a hit stops the world for a blink
    freeze = Math.max(0, freeze - raw);
    if (count > 0) { count -= dt; if (count <= 0) { on(['go'], s, 0); say('go', true); if (!s.t) kick = 1; } } else if (!s.over) {
      left += live;
      while (left >= STEP && !s.over) { left -= STEP; const ev = step(s); if (ev.length) happened(ev); }
      if (s.sun < 16 && !warned) { warned = true; say('low'); } else if (s.sun > 30) warned = false;
    } else burnt += dt;

    const p = smooth(burnt, 0, 1.1); // night, until the sun gets you
    if (s.y > mark) { mark += 500; cheer(3); }
    scene.fog.color.lerpColors(...palette.fog, p);
    amb.color.lerpColors(...palette.amb, p);
    moon.color.lerpColors(...palette.moon, p);
    amb.intensity = mix(1.05, 1.9, p); moon.intensity = mix(1.3, 2.1, p);
    host.style.setProperty('--dawn', p.toFixed(3));
    // where the light has got to, as a distance from the camera
    front = mix(front, s.over ? 8 + burnt * 90 : far - 1 - (s.sun / info.sun.max) * 9 + (1 - s.sun / info.sun.max) * 1.2, Math.min(1, dt * 5));
    shared.uFront.value = front;
    snowPic.offset.y = (s.y / TILE) % 1;

    for (const f of Object.values(faces)) f.visible = false;
    things(now);
    arch.position.z = s.y - info.stop;
    arch.visible = archText.visible = arch.position.z > -185 && arch.position.z < 3; // gone before it would fill the view
    gate.position.z = s.y - GATE;
    gate.visible = gate.position.z < 3;
    if (torn < 0 && s.y > GATE - 0.6) { torn = s.t; cheer(5); spray(s.x, 1.2, -0.6, 30, C.red, 9, 0.3); spray(s.x, 1.2, -0.6, 26, C.gold, 10, 0.26); }
    const flown = torn < 0 ? 0 : smooth(s.t - torn, 0, 0.35);
    tape.forEach((g, i) => { g.rotation.set(0, (i ? 1 : -1) * flown * 1.5, (i ? 1 : -1) * flown * 0.5); });
    const z = rival(dt);
    skier(s.over ? dt : live, now);
    marks(now);
    lair();
    if (!s.over) for (const m of mixers) m.tick(count > 0 ? 0 : dt);
    bits = bits.filter((b) => { b.life -= dt; b.vy -= 20 * dt; b.x += b.vx * dt; b.y = Math.max(0.05, b.y + b.vy * dt); b.z += (b.vz + s.v * 0.35) * dt; return b.life > 0; });
    for (const b of bits) { const i = puffs.put(b.x, b.y, b.z, { size: b.size * Math.min(1, b.life * 4) }); if (i >= 0) puffs.fill.setColorAt(i, b.color); }
    if (puffs.fill.instanceColor) puffs.fill.instanceColor.needsUpdate = true;
    sky(dt);
    for (const q of pools) q.done();
    if (FL) {
      const run = count > 0 || s.over ? 0 : s.v;
      for (let i = 0; i < FL; i++) {
        fp[i * 3 + 1] -= (1.6 + hash(i, 8) * 1.5) * dt; if (fp[i * 3 + 1] < -1) fp[i * 3 + 1] += 18;
        fp[i * 3 + 2] += (run * 0.8 + 1) * dt; if (fp[i * 3 + 2] > 7) fp[i * 3 + 2] -= 62;
      }
      flakes.attributes.position.needsUpdate = true;
      snow.position.x = camX;
    }
    camera(dt, now);
    cam.updateMatrixWorld();
    renderer.render(scene, cam);
    bubble(z);
    on(null, s, count);

    // a phone that cannot keep up gets fewer pixels, not fewer frames
    if (count <= 0 && raw < 0.25) { frames += 1; slow += raw; if (frames === 70) { if (slow / frames > 0.0215 && dpr > 1) { dpr = Math.max(1, dpr * 0.78); resize(); } frames = 0; slow = 0; } }
  }

  // ── hands ── a swipe counts as soon as it is long enough, once however long it is; the same finger can
  // go on in another direction
  let from = null;
  const press = (e) => { from = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture?.(e.pointerId); };
  const drag = (e) => {
    if (!from) return;
    const dx = e.clientX - from.x, dy = e.clientY - from.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
    const did = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'jump' : 'duck';
    const same = did === from.did;
    from = { x: e.clientX, y: e.clientY, did };
    if (!same) move(did);
  };
  const lift = () => { from = null; };
  // by place on the keyboard, so WASD works with Greek letters too
  const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'jump', KeyW: 'jump', Space: 'jump', ArrowDown: 'duck', KeyS: 'duck' };
  const key = (e) => { const m = KEYS[e.code]; if (!m || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); if (!e.repeat) move(m); };
  // another tab: the frames stop by themselves; coming back counts down again
  const seen = () => { if (document.visibilityState === 'visible' && !s.over) { last = 0; count = Math.max(count, COUNT_SECS); } };
  const lost = (e) => { e.preventDefault(); on(['lost'], s, 0); };

  resize();
  front = far - 10;
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  const wires = [[canvas, 'pointerdown', press], [canvas, 'pointermove', drag], [canvas, 'pointerup', lift], [canvas, 'pointercancel', lift], [canvas, 'webglcontextlost', lost], [window, 'keydown', key], [document, 'visibilitychange', seen]];
  for (const [t, e, f] of wires) t.addEventListener(e, f);
  raf = requestAnimationFrame(frame);
  return {
    cheer,
    stop() {
      dead = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      for (const [t, e, f] of wires) t.removeEventListener(e, f);
      for (const x of trash) x.dispose();
      for (const q of pools) q.fill.dispose();
      renderer.dispose();
      renderer.forceContextLoss(); // browsers allow only a few 3D pictures at once
      canvas.remove(); talk.remove();
    },
  };
}
