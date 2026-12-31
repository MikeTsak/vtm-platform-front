// src/components/snowSkiModels.js
//
// Κατάβαση στην Πάρνηθα: every 3D model, put together from simple shapes in the snow game's doodle
// look (flat colours, a thick ink outline). A model is ONE geometry with its colours in the corners plus
// a second, outline geometry, so a hundred trees are two draw calls. The skiers are a few such pieces, each
// around its own joint, so they can move. The animals are not here: loadBeasts, from our own Parnitha 1937
// (scripts/ski-models.py). Units are metres, feet at y = 0.
import {
  BoxGeometry, BufferAttribute, Color, ConeGeometry, CylinderGeometry, Euler, IcosahedronGeometry, Matrix4, Quaternion, SphereGeometry, TorusGeometry, Vector3,
} from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const INKY = '#1e1b2e', SNOW = '#ffffff', RED = '#e63946', GOLD = '#ffd23f', WOOD = '#6d4b34';

// [shape, colour, position, turn (radians), stretch, flat faces, no outline]
function build(parts) {
  const fills = [], lines = [];
  for (const [geo, color, pos = [0, 0, 0], rot = [0, 0, 0], size = [1, 1, 1], flat = false, bare = false] of parts) {
    const m = new Matrix4().compose(new Vector3(...pos), new Quaternion().setFromEuler(new Euler(...rot)), new Vector3(...size));
    let g = geo.clone().applyMatrix4(m);
    g.deleteAttribute('uv');
    const line = g.clone();
    line.deleteAttribute('normal');
    if (!bare) lines.push(line.index ? line.toNonIndexed() : line);
    g = g.index ? g.toNonIndexed() : g;
    if (flat) g.computeVertexNormals();
    const c = new Color(color), n = g.attributes.position.count, rgb = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(rgb, i * 3);
    g.setAttribute('color', new BufferAttribute(rgb, 3));
    fills.push(g);
  }
  // the outline swells along smooth normals, or boxes would come apart at the edges
  const line = mergeGeometries(lines.map((l) => { const w = mergeVertices(l, 1e-3); w.computeVertexNormals(); return w; }));
  return { fill: mergeGeometries(fills), line };
}

const box = (w, h, d) => new BoxGeometry(w, h, d);
const ball = (r, n = 14) => new SphereGeometry(r, n, Math.round(n * 0.7));
const cone = (r, h, n = 8, open = false) => new ConeGeometry(r, h, n, 1, open);
const tube = (r1, r2, h, n = 10, open = false) => new CylinderGeometry(r1, r2, h, n, 1, open);
const ring = (r, t, arc = Math.PI * 2) => new TorusGeometry(r, t, 7, 14, arc);
// a box whose front edge lies on the ground (z towards the skier)
function wedge(w, h, d) {
  const g = box(w, h, d);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0 && p.getZ(i) > 0) p.setY(i, -h / 2 + 0.04);
  return g;
}
// a tube whose upper or lower rim goes in and out like a bat's wing
function ragged(r1, r2, h, n, by, top = false) {
  const g = tube(r1, r2, h, n);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    if ((p.getY(i) > 0) !== top || Math.hypot(p.getX(i), p.getZ(i)) < 0.01) continue;
    const k = Math.round((Math.atan2(p.getX(i), p.getZ(i)) / (Math.PI * 2)) * n);
    if (k % 2) p.setY(i, p.getY(i) + (top ? -by : by));
  }
  return g;
}
const PI = Math.PI;

const ski = (color, tip, front = -1) => [
  [box(0.2, 0.07, 2.1), color, [0, 0.06, 0.1 * front]],
  [box(0.2, 0.07, 0.4), tip, [0, 0.14, 1.28 * front], [-0.45 * front, 0, 0]],
];

// ── the player ── faces -z. Joints: hip 0.8 up, knee 0.4 below it, shoulder 0.62 and neck 0.92 above it
const DARK = '#26233a', PURPLE = '#5a1a86', PALE = '#f3e9ee';
const thigh = () => build([[tube(0.16, 0.13, 0.46, 8), DARK, [0, -0.19, 0]], [ball(0.14, 8), DARK, [0, -0.4, 0]]]);
const shin = () => build([ // down from the knee; the ski under it
  ...ski(RED, GOLD).map(([g, c, [x, y, z], ...rest]) => [g, c, [x, y - 0.4, z], ...rest]),
  [tube(0.13, 0.12, 0.34, 8), DARK, [0, -0.13, 0]], [box(0.25, 0.2, 0.44), '#3a3550', [0, -0.25, -0.05]],
]);
const arm = () => build([ // from the shoulder: bent, a red mitten, and a pole
  [tube(0.11, 0.1, 0.42, 7), DARK, [0, -0.2, 0], [0.2, 0, 0]], [tube(0.1, 0.09, 0.4, 7), DARK, [0, -0.44, -0.16], [1.0, 0, 0]],
  [ball(0.16, 8), RED, [0, -0.52, -0.38]],
  [tube(0.03, 0.03, 1.25, 5), GOLD, [0, -0.86, -0.1], [-0.75, 0, 0]], [tube(0.12, 0.12, 0.04, 7), INKY, [0, -1.2, 0.22], [-0.75, 0, 0]],
]);
const torso = () => build([ // up from the hip
  [tube(0.3, 0.27, 0.78, 10), DARK, [0, 0.3, -0.04]], [tube(0.31, 0.31, 0.13, 10), RED, [0, 0.06, -0.04]],
  [ragged(0.62, 0.32, 0.46, 12, 0.14, true), PURPLE, [0, 0.82, 0.02], [0, 0, 0], [1, 1, 0.8]], [tube(0.5, 0.28, 0.34, 12), RED, [0, 0.82, -0.02], [0, 0, 0], [1, 1, 0.8]],
]);
const head = () => build([ // up from the neck
  [ball(0.4, 13), PALE, [0, 0.28, -0.03]],
  [ball(0.43, 13), INKY, [0, 0.35, 0.05], [0, 0, 0], [1, 0.96, 0.96]], [cone(0.17, 0.42, 6), INKY, [0, 0.06, 0.42], [PI - 0.25, 0, 0]], [box(0.26, 0.09, 0.12), RED, [0, 0.24, 0.45]],
  [cone(0.12, 0.44, 5), PALE, [-0.48, 0.34, 0], [0, 0, 1.05]], [cone(0.12, 0.44, 5), PALE, [0.48, 0.34, 0], [0, 0, -1.05]],
  // the face, for the start: widow's peak, eyes, a grin with fangs
  [cone(0.13, 0.26, 4), INKY, [0, 0.5, -0.36], [PI + 0.35, 0, 0], [1, 1, 1], false, true],
  ...[-1, 1].flatMap((k) => [[ball(0.095, 8), SNOW, [k * 0.16, 0.33, -0.37], [0, 0, 0], [1, 1.2, 0.6], false, true], [ball(0.05, 6), RED, [k * 0.15, 0.32, -0.43], [0, 0, 0], [1, 1.2, 0.6], false, true], [box(0.2, 0.05, 0.05), INKY, [k * 0.17, 0.46, -0.4], [0, 0, k * 0.35], [1, 1, 1], false, true], [cone(0.035, 0.11, 4), SNOW, [k * 0.08, 0.09, -0.4], [PI, 0, 0], [1, 1, 1], false, true]]),
  [box(0.24, 0.04, 0.05), INKY, [0, 0.145, -0.385], [0, 0, 0], [1, 1, 1], false, true],
  // the New Year's hat
  [cone(0.27, 0.62, 9), GOLD, [0.1, 0.96, 0.02], [0, 0, -0.18]], [tube(0.17, 0.21, 0.13, 9), RED, [0.09, 0.9, 0.02], [0, 0, -0.18]], [ball(0.1, 7), SNOW, [0.16, 1.28, 0.02]],
]);
const cape = () => build([ // hangs down from the shoulders
  [ragged(0.3, 0.72, 1.12, 14, 0.17), PURPLE, [0, -0.52, 0.1], [0, 0, 0], [1, 1, 0.62]],
  [ragged(0.27, 0.66, 1.08, 14, 0.17), RED, [0, -0.6, 0.08], [0, PI / 14, 0], [1, 1, 0.6]],
]);
// the same vampire, after a νυχτερίδα; the wing goes out to +x from its joint
const bat = () => build([
  [ball(0.42, 12), DARK, [0, 0, 0], [0, 0, 0], [1, 1.1, 1]], [ball(0.36, 12), '#3a3550', [0, 0.52, -0.12]],
  [cone(0.15, 0.42, 5), DARK, [-0.2, 0.92, -0.1], [0, 0, 0.2]], [cone(0.15, 0.42, 5), DARK, [0.2, 0.92, -0.1], [0, 0, -0.2]],
  [cone(0.2, 0.44, 8), GOLD, [0.02, 1.02, 0.08], [0.15, 0, 0]], [ball(0.08, 6), SNOW, [0.02, 1.24, 0.11]],
  [box(0.6, 0.12, 0.34), RED, [0, 0.24, -0.04]],
]);
function wingShape() { // a flat plate with a scalloped edge
  const top = [[0, 0.3], [0.9, 0.62], [1.95, 0.3]], low = [[0, -0.3], [0.5, -0.05], [0.85, -0.5], [1.25, -0.08], [1.55, -0.32], [1.95, 0.24]];
  const at = (list, x) => { const i = Math.max(1, list.findIndex((q) => q[0] >= x)); const [a, b] = [list[i - 1], list[i]]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]); };
  const g = new BoxGeometry(1.95, 1, 0.07, 12, 1, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 0.975; p.setXYZ(i, x, p.getY(i) > 0 ? at(top, x) : at(low, x), p.getZ(i)); }
  g.computeVertexNormals();
  return g;
}
const wing = () => build([[wingShape(), PURPLE, [0.25, 0, 0]], [tube(0.04, 0.06, 1.0, 5), DARK, [0.72, 0.48, 0], [0, 0, -1.23]]]);

// ── Ο Θηριάνθρωπος ── one body, three heads; faces +z, looking back at you, hands in the pockets
const coat = (fur, chest) => [
  [tube(0.5, 0.62, 1.5, 12), chest, [0, 1.62, 0.12], [0, 0, 0], [1, 1, 0.75]],
  [tube(0.66, 0.86, 1.5, 12), WOOD, [0, 1.62, -0.14], [0, 0, 0], [1, 1, 0.68]],
  [box(0.42, 1.5, 0.16), '#7d583e', [-0.55, 1.6, 0.42], [0, -0.5, 0.06]], [box(0.42, 1.5, 0.16), '#7d583e', [0.55, 1.6, 0.42], [0, 0.5, -0.06]],
  [tube(0.2, 0.18, 0.85), '#7d583e', [-0.92, 1.85, 0.02], [0, 0, -0.5]], [tube(0.2, 0.18, 0.85), '#7d583e', [0.92, 1.85, 0.02], [0, 0, 0.5]],
  [tube(0.18, 0.15, 0.7), '#7d583e', [-0.88, 1.32, 0.26], [-0.3, 0, 0.8]], [tube(0.18, 0.15, 0.7), '#7d583e', [0.88, 1.32, 0.26], [-0.3, 0, -0.8]],
  [ring(0.44, 0.17), RED, [0, 2.42, 0.02], [PI / 2, 0, 0]],
  [tube(0.3, 0.34, 0.3), fur, [0, 2.52, 0]],
];
const hisLeg = () => build([ // down from the hip, 0.95 up
  ...ski(GOLD, '#fff3c4', 1).map(([g, c, [x, y, z], ...rest]) => [g, c, [x, y - 0.95, z], ...rest]),
  [tube(0.19, 0.2, 0.8), '#3b4a6b', [0, -0.4, 0]], [box(0.36, 0.22, 0.6), '#5b3a29', [0, -0.75, 0.08]],
]);
const scarf = () => build([ // the loose end, from the knot down
  [box(0.24, 0.42, 0.1), RED, [0, -0.2, 0]], [box(0.26, 0.09, 0.12), SNOW, [0.01, -0.46, 0]], [box(0.24, 0.3, 0.1), RED, [0.01, -0.64, 0]], [box(0.26, 0.09, 0.12), SNOW, [0.01, -0.83, 0]],
]);
const shades = (y, z) => [
  [box(1.0, 0.09, 0.1), INKY, [0, y + 0.1, z]],
  [box(0.42, 0.27, 0.12), INKY, [-0.24, y, z]], [box(0.42, 0.27, 0.12), INKY, [0.24, y, z]],
  [box(0.06, 0.2, 0.02), '#8fd3ff', [-0.3, y, z + 0.075], [0, 0, 0.5]], [box(0.06, 0.2, 0.02), '#8fd3ff', [0.18, y, z + 0.075], [0, 0, 0.5]],
];
const muzzle = (fur) => [ball(0.56, 16), fur, [0, 2.98, 0]];
const wolf = () => build([
  ...coat('#7d8597', '#aeb6c6'), muzzle('#7d8597'),
  [cone(0.24, 0.62, 5), '#7d8597', [-0.34, 3.6, -0.02], [0, 0, 0.16]], [cone(0.24, 0.62, 5), '#7d8597', [0.34, 3.6, -0.02], [0, 0, -0.16]],
  [cone(0.13, 0.36, 5), '#f2b5b5', [-0.33, 3.56, 0.13], [0, 0, 0.16]], [cone(0.13, 0.36, 5), '#f2b5b5', [0.33, 3.56, 0.13], [0, 0, -0.16]],
  [cone(0.3, 0.6, 5), '#7d8597', [-0.5, 2.78, 0.05], [0, 0, 2.2]], [cone(0.3, 0.6, 5), '#7d8597', [0.5, 2.78, 0.05], [0, 0, -2.2]],
  [tube(0.17, 0.29, 0.5), '#e4e8ef', [0, 2.8, 0.66], [PI / 2, 0, 0]], [ball(0.13, 8), INKY, [0, 2.88, 0.92]],
  [cone(0.04, 0.14, 5), SNOW, [0.12, 2.6, 0.8], [PI, 0, 0]],
  ...shades(3.1, 0.52),
]);
const deerman = () => build([
  ...coat('#b07a4a', '#e3c49c'), muzzle('#b07a4a'),
  ...[-1, 1].flatMap((k) => [
    [tube(0.05, 0.07, 0.95, 6), '#ecdcb9', [k * 0.38, 3.85, 0], [0, 0, -k * 0.35]],
    [tube(0.04, 0.05, 0.5, 6), '#ecdcb9', [k * 0.66, 4.02, 0], [0, 0, -k * 1.0]],
    [tube(0.04, 0.05, 0.42, 6), '#ecdcb9', [k * 0.38, 4.12, 0.02], [0, 0, k * 0.4]],
    [tube(0.03, 0.04, 0.36, 6), '#ecdcb9', [k * 0.86, 4.28, 0], [0, 0, k * 0.1]],
    [ball(0.24, 10), '#b07a4a', [k * 0.72, 3.18, 0], [0, 0, k * 0.35], [1.35, 0.6, 0.5]],
  ]),
  [tube(0.2, 0.3, 0.52), '#f3e2c8', [0, 2.78, 0.66], [PI / 2, 0, 0]], [ball(0.16, 8), INKY, [0, 2.87, 0.93]],
  ...shades(3.1, 0.52),
]);
const goat = () => build([
  ...coat('#e9e3d6', '#fffaf0'), muzzle('#e9e3d6'),
  ...[-1, 1].flatMap((k) => [
    [ring(0.36, 0.14, PI * 1.35), '#8b7355', [k * 0.62, 3.42, -0.05], [0, k > 0 ? 0 : PI, -0.2]],
    [ball(0.2, 10), '#e9e3d6', [k * 0.72, 2.92, 0.05], [0, 0, -k * 0.35], [1.35, 0.5, 0.5]],
  ]),
  [tube(0.2, 0.3, 0.52), '#fffaf0', [0, 2.8, 0.62], [PI / 2, 0, 0]], [box(0.2, 0.09, 0.06), INKY, [0, 2.9, 0.9]],
  [cone(0.17, 0.62, 6), '#fffaf0', [0, 2.38, 0.72], [PI + 0.15, 0, 0]], [ball(0.22, 8), '#fffaf0', [0, 3.5, 0.2]],
  ...shades(3.1, 0.52),
]);

// there are two hundred of these on screen: seven sides, and nothing on the faces nobody sees
const tree = () => build([
  [tube(0.2, 0.26, 0.9, 6, true), WOOD, [0, 0.45, 0]],
  [cone(1.26, 1.9, 7, true), '#1f6b4a', [0, 1.6, 0], [0, 0, 0], [1, 1, 1], true], [cone(1.0, 1.6, 7, true), '#23805a', [0, 2.6, 0], [0, 0.3, 0], [1, 1, 1], true],
  [cone(0.72, 1.4, 7, true), '#23805a', [0, 3.55, 0], [0, 0.1, 0], [1, 1, 1], true],
  [cone(0.44, 0.84, 7, true), SNOW, [0, 3.9, 0], [0, 0.1, 0], [1, 1, 1], true],
  [tube(0.34, 0.62, 0.42, 7, true), SNOW, [0, 2.86, 0], [0, 0.3, 0], [1.04, 1, 1.04], true], [tube(0.46, 0.84, 0.46, 7, true), SNOW, [0, 1.86, 0], [0, 0, 0], [1.04, 1, 1.04], true],
]);
const rock = () => build([
  [new IcosahedronGeometry(0.95, 0), '#57506b', [0, 0.3, 0], [0.3, 0.4, 0.1], [1.12, 0.6, 0.85], true],
  [new IcosahedronGeometry(0.72, 0), SNOW, [0.02, 0.68, 0], [0.3, 0.4, 0.1], [1.05, 0.36, 0.85], true],
]);
const log = () => build([
  [tube(0.36, 0.36, 2.3, 10), WOOD, [0, 0.36, 0], [0, 0, PI / 2]],
  [tube(0.24, 0.24, 2.34, 10), '#d9b98a', [0, 0.36, 0], [0, 0, PI / 2]],
  [box(1.9, 0.18, 0.5), SNOW, [0, 0.7, 0]],
  [tube(0.09, 0.11, 0.42, 6), WOOD, [0.6, 0.72, 0.26], [0.7, 0, 0]],
]);
const branch = () => build([
  [tube(0.13, 0.17, 2.6, 7), WOOD, [-1.2, 1.3, 0]], [tube(0.13, 0.17, 2.6, 7), WOOD, [1.2, 1.3, 0]],
  [tube(0.2, 0.2, 2.7, 8), WOOD, [0, 1.82, 0], [0, 0, PI / 2]],
  [box(2.5, 0.26, 0.5), SNOW, [0, 2.08, 0]],
  [box(2.1, 0.5, 0.12), RED, [0, 1.5, 0.05]], [box(0.3, 0.5, 0.14), SNOW, [-0.55, 1.5, 0.05], [0, 0, 0.35]], [box(0.3, 0.5, 0.14), SNOW, [0.15, 1.5, 0.05], [0, 0, 0.35]], [box(0.3, 0.5, 0.14), SNOW, [0.8, 1.5, 0.05], [0, 0, 0.35]],
]);
// an old hatchback somebody left on the road to the casino
const car = () => build([
  [box(1.95, 0.72, 4.1), '#4d8fac', [0, 0.72, 0]], [box(1.6, 0.68, 2.1), '#4d8fac', [0, 1.4, -0.2]],
  [box(1.38, 0.46, 0.06), '#15263a', [0, 1.42, 0.87]], [box(1.64, 0.4, 1.5), '#15263a', [0, 1.42, -0.2]],
  [box(1.7, 0.2, 2.2), SNOW, [0, 1.82, -0.2]], [box(1.7, 0.16, 0.9), SNOW, [0, 1.14, 1.55]],
  [box(0.36, 0.2, 0.08), RED, [-0.72, 0.84, 2.06]], [box(0.36, 0.2, 0.08), RED, [0.72, 0.84, 2.06]], [box(0.7, 0.2, 0.06), GOLD, [0, 0.68, 2.07]],
  ...[-0.92, 0.92].flatMap((x) => [-1.25, 1.25].map((z) => [tube(0.38, 0.38, 0.26, 12), '#15131f', [x, 0.38, z], [0, 0, PI / 2]])),
]);
const deer = () => build([
  [box(0.5, 0.56, 1.3), '#b07a4a', [0, 1.02, 0]], [tube(0.16, 0.22, 0.75, 7), '#b07a4a', [0, 1.5, 0.66], [0.5, 0, 0]],
  [box(0.34, 0.34, 0.6), '#b07a4a', [0, 1.9, 0.95]], [ball(0.09, 6), INKY, [0, 1.92, 1.28]],
  ...[-0.17, 0.17].flatMap((x) => [-0.5, 0.5].map((z) => [tube(0.07, 0.06, 0.85, 6), '#9c6a3d', [x, 0.42, z]])),
  ...[-1, 1].flatMap((k) => [[tube(0.03, 0.05, 0.7, 5), '#ecdcb9', [k * 0.24, 2.36, 0.82], [0, 0, -k * 0.45]], [tube(0.03, 0.04, 0.36, 5), '#ecdcb9', [k * 0.42, 2.46, 0.82], [0, 0, k * 0.4]]]),
  [ball(0.13, 7), SNOW, [0, 1.24, -0.68]],
]);
const ramp = () => build([
  [wedge(2.2, 1.05, 2.6), '#c98b4e', [0, 0.52, 0], [0, 0, 0], [1, 1, 1], true],
  ...[0.7, 0, -0.7].flatMap((z) => { const y = 0.5 - z * 0.39; return [[box(0.72, 0.05, 0.2), RED, [-0.26, y + 0.07, z], [0.39, 0, 0.0], [1, 1, 1]], [box(0.72, 0.05, 0.2), RED, [0.26, y + 0.07, z], [0.39, 0, 0], [1, 1, 1]]]; }),
]);
const rodi = (red, crown) => () => build([
  [ball(0.42, 12), red, [0, 0.5, 0]],
  ...[0, 1, 2, 3, 4].map((i) => [cone(0.1, 0.26, 4), crown, [Math.sin(i * 1.257) * 0.12, 0.98, Math.cos(i * 1.257) * 0.12], [Math.cos(i * 1.257) * 0.35, 0, -Math.sin(i * 1.257) * 0.35]]),
  [ball(0.12, 6), '#ffd9dc', [-0.17, 0.66, 0.3]],
]);
const coin = () => build([[tube(0.78, 0.78, 0.22, 20), GOLD, [0, 1.15, 0], [PI / 2, 0, 0]]]);
const arch = () => build([
  [tube(0.2, 0.26, 6.4, 8), WOOD, [-5.1, 3.2, 0]], [tube(0.2, 0.26, 6.4, 8), WOOD, [5.1, 3.2, 0]],
  [box(10.4, 1.7, 0.16), RED, [0, 5.6, 0]], [box(10.6, 0.24, 0.5), SNOW, [0, 6.55, 0]],
]);
const puffball = () => build([[new IcosahedronGeometry(0.5, 1), SNOW, [0, 0, 0]]]);

// ── what lies on the slope to be taken ── each about a metre, centred at 1.1
const moonBat = () => build([
  [tube(0.8, 0.8, 0.14, 18), '#fff3c4', [0, 1.1, -0.1], [PI / 2, 0, 0]], [ball(0.24, 9), DARK, [0, 1.08, 0.08]], [cone(0.09, 0.22, 4), DARK, [-0.12, 1.34, 0.08]], [cone(0.09, 0.22, 4), DARK, [0.12, 1.34, 0.08]],
  [wingShape(), PURPLE, [0.12, 1.12, 0.08], [0, 0, 0.1], [0.42, 0.62, 1]], [wingShape(), PURPLE, [-0.12, 1.12, 0.08], [0, PI, 0.1], [0.42, 0.62, 1]],
]);
const parasol = () => build([ // held: the handle at y = 0
  [tube(0.04, 0.04, 1.7, 5), WOOD, [0, 0.85, 0]],
  ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => [new ConeGeometry(1.05, 0.5, 2, 1, false, (i * PI) / 4, PI / 4), i % 2 ? SNOW : RED, [0, 1.75, 0]]), [ball(0.08, 6), GOLD, [0, 2.04, 0]],
]);
const charm = () => build([
  [tube(0.62, 0.62, 0.16, 18), '#1d4ed8', [0, 1.1, 0], [PI / 2, 0, 0]], [tube(0.42, 0.42, 0.2, 16), SNOW, [0, 1.1, 0], [PI / 2, 0, 0]], [tube(0.27, 0.27, 0.24, 14), '#6ec3ff', [0, 1.1, 0], [PI / 2, 0, 0]], [tube(0.13, 0.13, 0.28, 10), INKY, [0, 1.1, 0], [PI / 2, 0, 0]],
  [ring(0.13, 0.04), GOLD, [0, 1.82, 0]],
]);
const magnet = () => build([
  [ring(0.42, 0.17, PI), RED, [0, 1.15, 0]], [tube(0.17, 0.17, 0.4, 8), RED, [-0.42, 0.98, 0]], [tube(0.17, 0.17, 0.4, 8), RED, [0.42, 0.98, 0]],
  [tube(0.18, 0.18, 0.24, 8), '#e4e8ef', [-0.42, 0.68, 0]], [tube(0.18, 0.18, 0.24, 8), '#e4e8ef', [0.42, 0.68, 0]],
]);
// ── the cousin's work ── scratches on the snow first, then the claws that come through it
const scratch = () => build([-0.62, 0, 0.62].map((x) => [box(0.22, 0.03, 2.1), '#ff2d3f', [x, 0.04, 0], [0, 0.22, 0]]));
const claws = () => build([-0.72, -0.24, 0.24, 0.72].flatMap((x, i) => { const h = i % 3 ? 1.75 : 1.4; return [
  [tube(0.13, 0.2, h * 0.55, 6), '#5b3a29', [x, h * 0.27, 0]], [cone(0.14, h * 0.6, 6), '#efe3c2', [x * 1.02, h * 0.78, 0.12], [0.38, 0, 0]],
]; }).concat([[ball(0.75, 9), SNOW, [0, -0.12, 0], [0, 0, 0], [1.5, 0.4, 0.9]]]));
// ── the night ── a lantern by the track, and half the ribbon of the start (from its post towards the middle)
const lamp = () => build([
  [tube(0.05, 0.07, 1.9, 5), INKY, [0, 0.95, 0]], [box(0.34, 0.44, 0.34), '#ffd98a', [0, 2.1, 0]], [cone(0.32, 0.26, 4), INKY, [0, 2.44, 0], [0, PI / 4, 0]], [box(0.4, 0.06, 0.4), INKY, [0, 1.87, 0]],
]);
const ribbon = () => build([[box(5.1, 0.2, 0.05), RED, [2.55, 0, 0]], [box(0.5, 0.5, 0.08), GOLD, [4.9, 0, 0], [0, 0, 0.78]]]);
const pole = () => build([[tube(0.05, 0.06, 2.5, 5), WOOD, [0, 1.25, 0]], [ball(0.1, 6), GOLD, [0, 2.54, 0]]]);

// ── the animals ── { deer, boar, sheep, mule, cousin }: { scene, clips } with smooth outline normals ready.
// They face -z like the player. Fetched once; null if the network says no (the run then uses `deer` above).
const FILES = import.meta.glob('../assets/ski/*.glb', { query: '?url', import: 'default', eager: true });
let beasts = null;
export function loadBeasts() {
  beasts ??= import('three/examples/jsm/loaders/GLTFLoader.js').then(({ GLTFLoader }) => {
    const loader = new GLTFLoader();
    return Promise.all(Object.entries(FILES).map(async ([path, url]) => {
      const g = await loader.loadAsync(url);
      const all = [];
      g.scene.traverse((o) => { if (o.isSkinnedMesh) all.push(o); });
      for (const m of all) {
        const { position: p, normal: n } = m.geometry.attributes;
        const sum = new Map(), key = (i) => `${Math.round(p.getX(i) * 500)},${Math.round(p.getY(i) * 500)},${Math.round(p.getZ(i) * 500)}`, v = new Vector3();
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(n, i); const k = key(i); if (sum.has(k)) sum.get(k).add(v); else sum.set(k, v.clone()); }
        const out = new Float32Array(p.count * 3);
        for (let i = 0; i < p.count; i++) v.copy(sum.get(key(i))).normalize().toArray(out, i * 3);
        m.geometry.outline = m.geometry.clone().setAttribute('normal', new BufferAttribute(out, 3));
      }
      return [path.match(/(\w+)\.glb$/)[1], { scene: g.scene, clips: g.animations }];
    }));
  }).then(Object.fromEntries).catch(() => { beasts = null; return null; }); // ask again next time
  return beasts;
}

export const MODELS = {
  thigh, shin, arm, torso, head, cape, bat, wing, hisLeg, scarf, wolf, deerman, goat, tree, rock, log, branch, car, deer, ramp, rodi: rodi(RED, '#c1121f'), gold: rodi(GOLD, '#f08a24'), digit: coin, arch, puff: puffball,
  moonBat, parasol, eye: charm, magnet, scratch, claws, pole, lamp, ribbon,
};
