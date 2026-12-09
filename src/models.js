// Low-poly model factory — "detailed low poly": faceted, flat-shaded shapes with
// plenty of faces, irregular (jittered) vertices and lots of small details, in a
// warm pastel palette (tiered pines, chunky rocks, peach terrain).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const PAL = {
  sky: 0x67bdf0, horizon: 0xbfe6fb,
  sand: 0xeeb084, sandDark: 0xdd9a6e, peach: 0xe9a27a, cliff: 0xd88c64,
  grass: 0x9cc95a, grassDark: 0x84b44a,
  pine: [0x5a9a35, 0x6aab3e, 0x7dbe4a, 0x8fce58, 0xa0da66],
  trunk: 0x6b4a35, wood: 0xb98352, woodDark: 0x8f6039, plank: 0xcf9d68, plankLight: 0xdcae7a,
  rock: 0xb8b7cb, rockDark: 0x9a99b2, rockLight: 0xcfcedd, metal: 0x8d96a3, steel: 0xd9e1ea,
  orange: 0xf28a3c, tent: 0xf47f3b, red: 0xe0533f, roof: 0xd9573f, roofDark: 0xb8432f, yellow: 0xf7d24a, white: 0xf7f3ea, cream: 0xf4e6cf,
  snow: 0xf4f7fb, ice: 0xbfe2f2, desert: 0xf2c48a, cactus: 0x6aa84f, cactusDark: 0x5a9442,
  asphalt: 0x5d6170, sidewalk: 0xd9d2c5, dark: 0x3b3f4a, glass: 0x9fdcff,
};

// ------------------------------------------------------------------ basics
const matCache = new Map();
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.92, metalness: 0, ...opts });
    matCache.set(key, m);
  }
  return m;
}
const geoCache = new Map();
function cached(key, make) {
  let g = geoCache.get(key);
  if (!g) { g = make(); geoCache.set(key, g); }
  return g;
}
export function mesh(geo, m, shadow = true) {
  const o = new THREE.Mesh(geo, m);
  o.castShadow = shadow; o.receiveShadow = true;
  return o;
}
const place = (o, x, y, z) => { o.position.set(x, y, z); return o; };

const rnd1 = (i, seed) => { const x = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453; return x - Math.floor(x); };

// Move every distinct vertex by a random offset (consistently for shared verts),
// giving shapes the hand-made irregular facets of the reference art.
export function jitter(geo, amt, seed = 1, { keepY = false } = {}) {
  const p = geo.attributes.position;
  const offs = new Map();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
    let o = offs.get(k);
    if (!o) { const n = offs.size; o = [(rnd1(n, seed) - 0.5) * amt, keepY ? 0 : (rnd1(n + 99, seed) - 0.5) * amt, (rnd1(n + 199, seed) - 0.5) * amt]; offs.set(k, o); }
    p.setXYZ(i, x + o[0], y + o[1], z + o[2]);
  }
  geo.computeVertexNormals();
  return geo;
}

export function box(w, h, d, color, x = 0, y = 0, z = 0, opts) {
  return place(mesh(cached(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)), mat(color, opts)), x, y, z);
}
export function cyl(rt, rb, h, seg, color, x = 0, y = 0, z = 0, opts) {
  return place(mesh(cached(`c${rt},${rb},${h},${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)), mat(color, opts)), x, y, z);
}
export function cone(r, h, seg, color, x = 0, y = 0, z = 0, opts) {
  return place(mesh(cached(`k${r},${h},${seg}`, () => new THREE.ConeGeometry(r, h, seg)), mat(color, opts)), x, y, z);
}
export function ball(r, color, x = 0, y = 0, z = 0, detail = 1, opts) {
  return place(mesh(cached(`i${r},${detail}`, () => new THREE.IcosahedronGeometry(r, detail)), mat(color, opts)), x, y, z);
}
export function caps(r, len, color, x = 0, y = 0, z = 0, radial = 8) {
  return place(mesh(cached(`cap${r},${len},${radial}`, () => new THREE.CapsuleGeometry(r, len, 2, radial)), mat(color)), x, y, z);
}
// lumpy blob (jittered icosahedron)
export function blob(r, color, seed = 1, detail = 1, amt = 0.25, x = 0, y = 0, z = 0, opts) {
  return place(mesh(cached(`blob${r},${seed},${detail},${amt}`, () => jitter(new THREE.IcosahedronGeometry(r, detail), r * amt, seed)), mat(color, opts)), x, y, z);
}
// triangular prism (gable roofs). Ridge runs along z.
export function prism(w, h, d, color, x = 0, y = 0, z = 0) {
  const g = cached(`pr${w},${h},${d}`, () => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.lineTo(-w / 2, 0);
    const e = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
    e.translate(0, 0, -d / 2);
    return e;
  });
  return place(mesh(g, mat(color)), x, y, z);
}
function extrudeShape(key, pts, depth) {
  return cached(key, () => {
    const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]);
    for (const [a, b] of pts.slice(1)) s.lineTo(a, b);
    const e = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
    e.translate(0, 0, -depth / 2);
    return e;
  });
}

// Merge every (non glowing / non transparent / untextured) mesh in a group into ONE
// vertex-coloured mesh. The others are kept as separate meshes.
const vcMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92 });
function mergeGroup(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const geos = [], extras = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    const m4 = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    if (Array.isArray(m) || m.map || m.transparent || (m.emissive && m.emissive.getHex() !== 0)) { extras.push({ o, matrix: m4 }); return; }
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    geo.applyMatrix4(m4);
    for (const a of Object.keys(geo.attributes)) if (a !== 'position' && a !== 'normal') geo.deleteAttribute(a);
    const n = geo.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = m.color.r; col[i * 3 + 1] = m.color.g; col[i * 3 + 2] = m.color.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geos.push(geo);
  });
  return { geo: geos.length ? mergeGeometries(geos) : null, extras };
}
function mergedObject({ geo, extras }) {
  const obj = new THREE.Group();
  if (geo) obj.add(mesh(geo, vcMat));
  for (const e of extras) {
    const c = new THREE.Mesh(e.o.geometry, e.o.material);
    c.matrixAutoUpdate = false; c.matrix.copy(e.matrix); c.castShadow = e.o.castShadow;
    obj.add(c);
  }
  obj.userData.extras = obj.children.slice(geo ? 1 : 0);
  return obj;
}
// Replace a group's children with one merged mesh (keeps the group, e.g. a limb pivot).
function collapse(group) {
  const tmp = new THREE.Group();
  for (const k of [...group.children]) tmp.add(k);
  const merged = mergedObject(mergeGroup(tmp));
  for (const c of [...merged.children]) group.add(c);
  return group;
}

const bakeCache = new Map();
export function baked(key, make) {
  let entry = bakeCache.get(key);
  if (!entry) { entry = mergeGroup(make()); bakeCache.set(key, entry); }
  return mergedObject(entry);
}

// ------------------------------------------------------------------ nature
export function pineTree(scale = 1, variant = 0, snowy = false) {
  const g = new THREE.Group();
  const trunk = mesh(cached('trunk', () => jitter(new THREE.CylinderGeometry(0.14, 0.3, 2.2, 7, 2), 0.05, 3)), mat(PAL.trunk));
  trunk.position.y = 1.1; g.add(trunk);
  for (let i = 0; i < 3; i++) { // root flare
    const a = (i / 3) * Math.PI * 2 + variant;
    const r = cone(0.12, 0.5, 5, PAL.trunk, Math.cos(a) * 0.22, 0.12, Math.sin(a) * 0.22);
    r.rotation.z = Math.cos(a) * 1.2; r.rotation.x = -Math.sin(a) * 1.2; g.add(r);
  }
  const tiers = 5;
  for (let i = 0; i < tiers; i++) {
    const r = 1.75 - i * 0.3, h = 1.45 - i * 0.1;
    const col = snowy && i >= tiers - 2 ? PAL.snow : PAL.pine[(i + variant) % PAL.pine.length];
    const c = mesh(cached(`tier${i}|${variant}`, () => jitter(new THREE.ConeGeometry(r, h, 9, 1), 0.22, 10 + i + variant * 7)), mat(col));
    c.position.y = 1.7 + i * 0.78;
    c.rotation.y = i * 0.6 + variant;
    g.add(c);
    if (snowy && i < tiers - 2) {
      const sc = mesh(cached(`snowcap${i}`, () => jitter(new THREE.ConeGeometry(r * 0.62, h * 0.42, 9, 1), 0.1, 40 + i)), mat(PAL.snow));
      sc.position.y = c.position.y + h * 0.3; g.add(sc);
    }
  }
  g.scale.setScalar(scale);
  return g;
}

export function roundTree(scale = 1, variant = 0) {
  const g = new THREE.Group();
  const trunk = mesh(cached('rtrunk', () => jitter(new THREE.CylinderGeometry(0.16, 0.3, 2.4, 7, 2), 0.06, 5)), mat(PAL.trunk));
  trunk.position.y = 1.2; g.add(trunk);
  const br = cyl(0.07, 0.11, 1.0, 6, PAL.trunk, 0.35, 2.1, 0); br.rotation.z = -0.8; g.add(br);
  const greens = [PAL.pine[1], PAL.pine[2], PAL.pine[3]];
  [[0, 3.1, 0, 1.25], [0.75, 2.7, 0.25, 0.85], [-0.7, 2.75, -0.2, 0.9], [0.15, 2.6, -0.7, 0.8], [-0.1, 3.8, 0.1, 0.8]]
    .forEach(([x, y, z, r], i) => g.add(blob(r, greens[(i + variant) % 3], 20 + i + variant * 5, 1, 0.3, x, y, z)));
  g.scale.setScalar(scale);
  return g;
}

export function cactus(scale = 1, variant = 0) {
  const g = new THREE.Group();
  const col = variant % 2 ? PAL.cactusDark : PAL.cactus;
  g.add(caps(0.32, 2.2, col, 0, 1.4, 0, 8));
  const arm = (x, y, up) => {
    const a = caps(0.2, 0.45, col, x * 0.55, y, 0, 7); a.rotation.z = Math.PI / 2; g.add(a);
    g.add(caps(0.19, up, col, x * 0.85, y + up / 2 + 0.05, 0, 7));
  };
  arm(1, 1.3, 0.7); arm(-1, 1.0 + variant * 0.2, 0.5);
  for (let i = 0; i < 8; i++) g.add(box(0.03, 0.1, 0.03, 0xf6ecc8, Math.cos(i * 2.4) * 0.33, 0.6 + i * 0.25, Math.sin(i * 2.4) * 0.33));
  for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28; g.add(ball(0.07, 0xff7aa8, Math.cos(a) * 0.08, 2.85, Math.sin(a) * 0.08, 0)); }
  g.add(ball(0.05, PAL.yellow, 0, 2.9, 0, 0));
  g.scale.setScalar(scale);
  return g;
}

export function rock(scale = 1, seed = 0, color = PAL.rock) {
  const g = new THREE.Group();
  const main = mesh(cached(`rock${seed % 8}`, () => jitter(new THREE.IcosahedronGeometry(1, 1), 0.38, 60 + seed)), mat(color));
  main.scale.set(1, 0.7, 0.9); main.position.y = 0.38; g.add(main);
  const lighter = new THREE.Color(color).offsetHSL(0, 0, 0.06).getHex();
  const small = mesh(cached(`rocks${seed % 4}`, () => jitter(new THREE.IcosahedronGeometry(0.42, 1), 0.18, 80 + seed)), mat(lighter));
  small.position.set(0.95, 0.15, 0.35); g.add(small);
  if (seed % 2) { const s2 = mesh(cached(`rocks${(seed + 1) % 4}`, () => jitter(new THREE.IcosahedronGeometry(0.42, 1), 0.18, 81 + seed)), mat(color)); s2.scale.setScalar(0.6); s2.position.set(-0.8, 0.1, -0.5); g.add(s2); }
  g.scale.setScalar(scale);
  return g;
}

export function oreRock(scale = 1, seed = 0) {
  const g = rock(1, seed, PAL.rockDark);
  for (let i = 0; i < 7; i++) {
    const a = i * 0.95 + seed;
    const o = mesh(cached('ore', () => jitter(new THREE.OctahedronGeometry(0.17, 0), 0.06, 4)), mat(0xe08a45, { metalness: 0.4, roughness: 0.5 }));
    o.position.set(Math.cos(a) * 0.8, 0.3 + (i % 3) * 0.2, Math.sin(a) * 0.7);
    o.rotation.set(a, a * 2, 0); g.add(o);
  }
  g.scale.setScalar(scale);
  return g;
}

export function crystalCluster(scale = 1) {
  const g = new THREE.Group();
  const m = mat(0x7fe3ff, { emissive: 0x2a8fb5, emissiveIntensity: 0.7, roughness: 0.25 });
  const m2 = mat(0xc5a3ff, { emissive: 0x7a4fd1, emissiveIntensity: 0.6, roughness: 0.25 });
  const geo = cached('crys', () => {
    const c = new THREE.CylinderGeometry(0.0, 0.22, 0.5, 6); c.translate(0, 0.25, 0);
    const b = new THREE.CylinderGeometry(0.22, 0.2, 0.9, 6); b.translate(0, -0.45, 0);
    return mergeGeometries([c.toNonIndexed(), b.toNonIndexed()]);
  });
  for (let i = 0; i < 7; i++) {
    const c = mesh(geo, i % 3 === 2 ? m2 : m);
    const a = (i / 7) * Math.PI * 2, r = i ? 0.35 : 0, s = i ? 0.6 + (i % 3) * 0.15 : 1.1;
    c.position.set(Math.cos(a) * r, 0.9 * s, Math.sin(a) * r);
    c.scale.setScalar(s);
    c.rotation.z = i ? Math.cos(a) * 0.5 : 0; c.rotation.x = i ? -Math.sin(a) * 0.5 : 0;
    g.add(c);
  }
  g.add(rock(0.55, 3));
  g.scale.setScalar(scale);
  return g;
}

export function stump() {
  const g = new THREE.Group();
  g.add(place(mesh(cached('stump', () => jitter(new THREE.CylinderGeometry(0.28, 0.36, 0.45, 7), 0.05, 9)), mat(PAL.trunk)), 0, 0.22, 0));
  g.add(cyl(0.25, 0.25, 0.03, 7, PAL.plankLight, 0, 0.46, 0));
  g.add(cyl(0.12, 0.12, 0.035, 7, PAL.plank, 0, 0.47, 0));
  return g;
}

export function bush(scale = 1, seed = 1) {
  const g = new THREE.Group();
  g.add(blob(0.7, PAL.pine[2], 30 + (seed % 3), 1, 0.3, 0, 0.45, 0));
  g.add(blob(0.5, PAL.pine[3], 33 + (seed % 3), 1, 0.3, 0.55, 0.35, 0.2));
  g.add(blob(0.45, PAL.pine[1], 36 + (seed % 3), 1, 0.3, -0.5, 0.3, -0.15));
  for (let i = 0; i < 6; i++) { const a = i * 1.1 + seed; g.add(ball(0.08, 0xe0334f, Math.cos(a) * 0.62, 0.5 + (i % 2) * 0.25, Math.sin(a) * 0.55, 0)); }
  g.scale.setScalar(scale);
  return g;
}

// tiny scatter details (instanced by the world)
export function grassTuftGeo() {
  return cached('tuft', () => {
    const parts = [];
    for (let i = 0; i < 4; i++) {
      const c = new THREE.ConeGeometry(0.06, 0.45 + (i % 2) * 0.15, 3);
      c.rotateZ((i - 1.5) * 0.25); c.rotateY(i * 1.6); c.translate((i - 1.5) * 0.06, 0.22, (i % 2) * 0.05);
      parts.push(c.toNonIndexed());
    }
    return mergeGeometries(parts);
  });
}
export function flowerGeo() {
  return cached('flower', () => {
    const ni = (g) => (g.index ? g.toNonIndexed() : g);
    const parts = [];
    const stem = new THREE.CylinderGeometry(0.02, 0.025, 0.4, 4); stem.translate(0, 0.2, 0); parts.push(ni(stem));
    const leaf = new THREE.ConeGeometry(0.05, 0.18, 3); leaf.rotateZ(1.0); leaf.translate(0.06, 0.12, 0); parts.push(ni(leaf));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const p = new THREE.IcosahedronGeometry(0.065, 0); p.scale(1.3, 0.35, 0.8); p.rotateY(-a); p.translate(Math.cos(a) * 0.08, 0.42, Math.sin(a) * 0.08);
      parts.push(ni(p));
    }
    const c = new THREE.IcosahedronGeometry(0.045, 0); c.translate(0, 0.44, 0); parts.push(ni(c));
    return mergeGeometries(parts);
  });
}
export function pebbleGeo() { return cached('pebble', () => jitter(new THREE.IcosahedronGeometry(0.2, 0), 0.08, 3)); }

// ------------------------------------------------------------------ characters
// A rounder, more detailed low-poly person. Each body part is merged into one mesh,
// so a character costs ~7 draw calls.
export function humanoid({ shirt = 0x4a90d9, pants = 0x3b4a6b, skin = 0xf1c29b, hair = 0x5a3a22, hat = null, shoes = 0x4a3426, backpack = null, eyes = 0x2a2233, glowEyes = null } = {}) {
  const g = new THREE.Group();
  const body = new THREE.Group(); g.add(body);
  const shirtDark = new THREE.Color(shirt).offsetHSL(0, 0, -0.08).getHex();

  const torso = new THREE.Group();
  const chest = mesh(cached('torso', () => { const c = new THREE.CylinderGeometry(0.31, 0.25, 0.62, 8, 2); c.scale(1, 1, 0.72); return jitter(c, 0.02, 7); }), mat(shirt));
  chest.position.y = 1.27; torso.add(chest);
  torso.add(ball(0.14, shirt, -0.3, 1.52, 0, 1), ball(0.14, shirt, 0.3, 1.52, 0, 1));
  torso.add(cyl(0.13, 0.17, 0.06, 8, shirtDark, 0, 1.59, 0));                       // collar
  const belt = cyl(0.26, 0.26, 0.07, 8, 0x3a2c24, 0, 0.97, 0); belt.scale.z = 0.75; torso.add(belt);
  torso.add(box(0.08, 0.06, 0.03, PAL.yellow, 0, 0.97, 0.2));                         // buckle
  const hips = cyl(0.26, 0.24, 0.18, 8, pants, 0, 0.87, 0); hips.scale.z = 0.75; torso.add(hips);
  torso.add(cyl(0.075, 0.085, 0.14, 7, skin, 0, 1.65, 0));                          // neck
  torso.add(box(0.1, 0.09, 0.02, shirtDark, 0.12, 1.36, 0.215));                      // pocket
  for (let i = 0; i < 3; i++) torso.add(box(0.025, 0.025, 0.02, 0xffffff, 0, 1.45 - i * 0.14, 0.225));
  if (backpack) {
    const bpDark = new THREE.Color(backpack).offsetHSL(0, 0, -0.1).getHex();
    torso.add(box(0.42, 0.5, 0.2, backpack, 0, 1.28, -0.3));
    torso.add(box(0.36, 0.18, 0.08, bpDark, 0, 1.12, -0.42));
    torso.add(box(0.44, 0.12, 0.22, bpDark, 0, 1.5, -0.3));
    torso.add(cyl(0.07, 0.07, 0.46, 7, 0xd8c8a8, 0, 1.6, -0.3).rotateZ(Math.PI / 2));   // bedroll
    for (const x of [-0.17, 0.17]) torso.add(box(0.05, 0.55, 0.04, 0x3a2c24, x, 1.32, 0.2));
  }
  collapse(torso); body.add(torso);

  const head = new THREE.Group(); head.position.set(0, 1.92, 0); body.add(head);
  const hg = new THREE.Group();
  hg.add(mesh(cached('head', () => { const h = new THREE.IcosahedronGeometry(0.27, 1); h.scale(0.95, 1.05, 0.95); return h; }), mat(skin)));
  const hairM = mesh(cached('hair', () => {
    const h = new THREE.SphereGeometry(0.29, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.55); h.scale(1, 1.05, 1.02);
    return jitter(h, 0.04, 12);
  }), mat(hair));
  hairM.position.set(0, 0.02, -0.02); hairM.rotation.x = -0.35; hg.add(hairM);
  for (let i = -2; i <= 2; i++) { const t = cone(0.07, 0.16, 4, hair, i * 0.08, 0.17, 0.2 - Math.abs(i) * 0.02); t.rotation.x = 2.3; hg.add(t); }
  for (const s of [-1, 1]) {
    hg.add(ball(0.055, 0xffffff, s * 0.095, 0.03, 0.225, 0));
    if (!glowEyes) hg.add(ball(0.032, eyes, s * 0.095, 0.03, 0.265, 0));
    hg.add(box(0.1, 0.025, 0.03, hair, s * 0.1, 0.11, 0.245));                     // eyebrow
    hg.add(blob(0.065, skin, 3, 0, 0.1, s * 0.265, 0, 0));                          // ear
    if (!glowEyes) hg.add(ball(0.045, 0xf29a8a, s * 0.15, -0.07, 0.2, 0));         // cheek
  }
  const nose = cone(0.04, 0.09, 5, skin, 0, -0.04, 0.28); nose.rotation.x = Math.PI / 2; hg.add(nose);
  hg.add(box(0.09, 0.022, 0.02, 0x8a4a3a, 0, -0.13, 0.24));                       // mouth
  if (hat) {
    hg.add(place(mesh(cached('cap', () => new THREE.SphereGeometry(0.3, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2)), mat(hat)), 0, 0.08, 0));
    const brim = cyl(0.2, 0.2, 0.03, 9, hat, 0, 0.1, 0.22); brim.scale.z = 1.2; hg.add(brim);
    hg.add(ball(0.04, 0xffffff, 0, 0.38, 0, 0));
  }
  collapse(hg); head.add(hg);
  if (glowEyes) {
    const em = mat(glowEyes, { emissive: glowEyes, emissiveIntensity: 2.5 });
    for (const s of [-1, 1]) head.add(place(mesh(cached('geye', () => new THREE.IcosahedronGeometry(0.045, 0)), em, false), s * 0.095, 0.03, 0.265));
  }

  // limbs hang from pivot groups at the joints
  const arm = (side) => {
    const pivot = new THREE.Group(); pivot.position.set(side * 0.39, 1.52, 0);
    const a = new THREE.Group();
    a.add(caps(0.088, 0.24, shirt, 0, -0.18, 0, 7));
    a.add(cyl(0.095, 0.095, 0.06, 7, shirtDark, 0, -0.33, 0));                    // cuff
    a.add(caps(0.075, 0.22, skin, 0, -0.46, 0, 7));
    a.add(blob(0.085, skin, 6, 1, 0.12, 0, -0.66, 0.01));                          // hand
    a.add(caps(0.03, 0.06, skin, side * -0.06, -0.62, 0.05, 5));                   // thumb
    collapse(a); pivot.add(a);
    body.add(pivot); return pivot;
  };
  const leg = (side) => {
    const pivot = new THREE.Group(); pivot.position.set(side * 0.13, 0.86, 0);
    const l = new THREE.Group();
    l.add(caps(0.115, 0.3, pants, 0, -0.2, 0, 7));
    l.add(caps(0.1, 0.28, pants, 0, -0.52, 0, 7));
    const shoe = caps(0.095, 0.16, shoes, 0, -0.8, 0.05, 7); shoe.rotation.x = Math.PI / 2; shoe.scale.set(1.05, 1, 0.75); l.add(shoe);
    l.add(box(0.2, 0.035, 0.3, 0xeee6d8, 0, -0.875, 0.05));                       // sole
    collapse(l); pivot.add(l);
    body.add(pivot); return pivot;
  };
  const armL = arm(-1), armR = arm(1), legL = leg(-1), legR = leg(1);
  const hand = new THREE.Group(); hand.position.set(0, -0.66, 0.04); armR.add(hand);
  g.userData = { body, head, armL, armR, legL, legR, hand };
  return g;
}

export function animateWalk(h, phase, amount, swing = 0) {
  const u = h.userData;
  const s = Math.sin(phase) * 0.7 * amount;
  u.legL.rotation.x = s; u.legR.rotation.x = -s;
  u.armL.rotation.x = -s * 0.8;
  u.armR.rotation.x = swing ? -swing : s * 0.8;
  u.armL.rotation.z = -0.06; u.armR.rotation.z = 0.06;
  u.body.position.y = Math.abs(Math.cos(phase)) * 0.06 * amount;
  u.body.rotation.y = Math.sin(phase) * 0.06 * amount;
}

export function toolModel(kind) {
  const g = new THREE.Group();
  const handle = (len) => {
    g.add(place(mesh(cached(`handle${len}`, () => jitter(new THREE.CylinderGeometry(0.035, 0.045, len, 6), 0.01, 2)), mat(PAL.trunk)), 0, len / 2 - 0.1, 0));
    g.add(cyl(0.05, 0.05, 0.1, 6, 0x3a2c24, 0, 0.05, 0));
  };
  if (kind === 'iron_sword' || kind === 'wood_sword' || kind === 'sword') {
    const iron = kind === 'iron_sword';
    const blade = iron ? PAL.steel : PAL.plankLight, trim = iron ? PAL.yellow : PAL.woodDark;
    g.add(cyl(0.035, 0.04, 0.22, 6, 0x5a3a2a, 0, 0, 0));
    g.add(ball(0.055, trim, 0, -0.13, 0, 0));
    g.add(box(0.32, 0.05, 0.07, trim, 0, 0.13, 0));
    for (const s of [-1, 1]) g.add(ball(0.04, trim, s * 0.17, 0.13, 0, 0));
    const b = mesh(extrudeShape('blade', [[-0.055, 0], [0.055, 0], [0.055, 0.66], [0, 0.82], [-0.055, 0.66]], 0.025), mat(blade, { metalness: iron ? 0.5 : 0, roughness: 0.4 }));
    b.position.y = 0.15; g.add(b);
    g.add(box(0.012, 0.6, 0.03, new THREE.Color(blade).offsetHSL(0, 0, -0.15).getHex(), 0, 0.48, 0));
  } else if (kind === 'pickaxe') {
    handle(0.95);
    const head = mesh(cached('pickhead', () => new THREE.TorusGeometry(0.32, 0.045, 4, 8, Math.PI * 0.8)), mat(PAL.rockDark));
    head.rotation.z = Math.PI * 0.1; head.position.y = 0.6; g.add(head);
    g.add(box(0.1, 0.12, 0.1, 0x5a5a6a, 0, 0.86, 0));
  } else {
    handle(0.95);
    const iron = kind === 'iron_axe';
    const head = mesh(extrudeShape('axehead', [[0, -0.08], [0.18, -0.16], [0.26, -0.02], [0.26, 0.14], [0.18, 0.24], [0, 0.12]], 0.06), mat(iron ? PAL.steel : PAL.rockDark, { metalness: iron ? 0.5 : 0 }));
    head.position.set(0.02, 0.62, 0); g.add(head);
    g.add(box(0.09, 0.2, 0.09, 0x5a5a6a, 0, 0.68, 0));
  }
  g.rotation.x = Math.PI / 2;
  return g;
}

// ------------------------------------------------------------------ animals & monsters
export function sheep() {
  const g = new THREE.Group();
  [[0, 0.95, 0, 0.5], [0, 0.95, 0.4, 0.42], [0, 0.95, -0.4, 0.42], [0.28, 0.9, 0.15, 0.36], [-0.28, 0.9, 0.15, 0.36], [0.28, 0.9, -0.22, 0.36], [-0.28, 0.9, -0.22, 0.36], [0, 1.22, 0.05, 0.36], [0, 0.95, -0.7, 0.2]]
    .forEach(([x, y, z, r], i) => g.add(blob(r, i % 2 ? 0xfbf8f2 : 0xefe9df, 50 + i, 1, 0.25, x, y, z)));
  const head = blob(0.24, 0x4a4240, 3, 1, 0.15, 0, 1.1, 0.72); head.scale.set(0.85, 1, 1.25); g.add(head);
  g.add(blob(0.2, 0xfbf8f2, 59, 1, 0.3, 0, 1.3, 0.6));
  for (const s of [-1, 1]) {
    const ear = blob(0.1, 0x4a4240, 4, 0, 0.1, s * 0.25, 1.17, 0.62); ear.scale.set(1.5, 0.6, 0.8); g.add(ear);
    g.add(ball(0.04, 0xffffff, s * 0.1, 1.17, 0.95, 0), ball(0.025, 0x111111, s * 0.1, 1.17, 0.985, 0));
  }
  for (const [x, z] of [[-0.25, -0.35], [0.25, -0.35], [-0.25, 0.35], [0.25, 0.35]]) {
    g.add(cyl(0.06, 0.07, 0.55, 6, 0x4a4240, x, 0.3, z));
    g.add(cyl(0.075, 0.075, 0.08, 6, 0x2a2422, x, 0.04, z));
  }
  return g;
}
export function cow() {
  const g = new THREE.Group();
  const body = caps(0.48, 0.9, PAL.white, 0, 1.15, 0, 9); body.rotation.x = Math.PI / 2; g.add(body);
  for (const [x, y, z, r] of [[0.45, 1.25, 0.2, 0.3], [-0.45, 1.05, -0.35, 0.28], [0.42, 1.2, -0.5, 0.22], [-0.44, 1.3, 0.4, 0.2]]) {
    const s = blob(r, 0x3d3a38, 7, 1, 0.3, x, y, z); s.scale.set(0.3, 1, 1); g.add(s);
  }
  const head = blob(0.32, PAL.white, 8, 1, 0.15, 0, 1.5, 1.05); head.scale.set(0.9, 0.95, 1.1); g.add(head);
  const snout = blob(0.22, 0xf0a8a8, 9, 1, 0.1, 0, 1.35, 1.32); snout.scale.set(1.2, 0.8, 0.8); g.add(snout);
  for (const s of [-1, 1]) {
    g.add(ball(0.035, 0x6a3a3a, s * 0.08, 1.36, 1.49, 0));
    const horn = cone(0.06, 0.28, 6, 0xf2e6c8, s * 0.24, 1.82, 1.0); horn.rotation.z = -s * 0.8; g.add(horn);
    const ear = blob(0.12, 0x3d3a38, 4, 0, 0.1, s * 0.36, 1.62, 0.98); ear.scale.set(1.6, 0.5, 0.8); g.add(ear);
    g.add(ball(0.05, 0xffffff, s * 0.16, 1.6, 1.3, 0), ball(0.03, 0x111111, s * 0.16, 1.6, 1.34, 0));
  }
  g.add(ball(0.18, 0xf0a8a8, 0, 0.72, -0.25, 1));
  const tail = cyl(0.025, 0.02, 0.45, 5, PAL.white, 0, 1.2, -1.0); tail.rotation.x = 0.25; g.add(tail);
  g.add(blob(0.07, 0x3d3a38, 2, 0, 0.2, 0, 0.96, -1.06));
  for (const [x, z] of [[-0.3, -0.55], [0.3, -0.55], [-0.3, 0.55], [0.3, 0.55]]) {
    g.add(caps(0.1, 0.45, PAL.white, x, 0.45, z, 7));
    g.add(cyl(0.11, 0.12, 0.12, 7, 0x2a2422, x, 0.06, z));
  }
  return g;
}
export function chicken() {
  const g = new THREE.Group();
  const body = blob(0.28, PAL.white, 11, 1, 0.12, 0, 0.5, 0); body.scale.set(0.9, 0.9, 1.15); g.add(body);
  g.add(blob(0.17, PAL.white, 12, 1, 0.1, 0, 0.82, 0.22));
  for (const s of [-1, 1]) {
    const w = blob(0.17, 0xece4d6, 13, 1, 0.15, s * 0.24, 0.52, -0.02); w.scale.set(0.35, 0.8, 1.2); g.add(w);
    g.add(ball(0.03, 0x111111, s * 0.1, 0.86, 0.34, 0));
    g.add(cyl(0.02, 0.02, 0.28, 4, PAL.orange, s * 0.1, 0.16, 0.02));
    for (let t = -1; t <= 1; t++) { const toe = box(0.02, 0.02, 0.12, PAL.orange, s * 0.1 + t * 0.03, 0.02, 0.07); toe.rotation.y = t * 0.4; g.add(toe); }
  }
  for (let i = 0; i < 3; i++) g.add(ball(0.05, PAL.red, 0, 0.99 + (i === 1 ? 0.03 : 0), 0.16 + i * 0.06, 0));
  const beak = cone(0.05, 0.12, 4, PAL.yellow, 0, 0.8, 0.42); beak.rotation.x = Math.PI / 2; g.add(beak);
  g.add(ball(0.04, PAL.red, 0, 0.72, 0.36, 0));
  for (let i = -1; i <= 1; i++) { const f = cone(0.07, 0.3, 4, 0xece4d6, i * 0.07, 0.72, -0.32); f.rotation.x = -0.7; f.rotation.z = i * 0.3; g.add(f); }
  return g;
}

export function slime(color = 0x6fd46a) {
  const g = new THREE.Group();
  const b = mesh(cached('slime', () => jitter(new THREE.IcosahedronGeometry(0.8, 1), 0.12, 5)),
    mat(color, { transparent: true, opacity: 0.82, emissive: color, emissiveIntensity: 0.15, roughness: 0.3 }));
  b.scale.set(1, 0.75, 1); b.position.y = 0.6; g.add(b);
  g.add(blob(0.32, new THREE.Color(color).offsetHSL(0, 0, -0.2).getHex(), 4, 1, 0.3, 0, 0.55, -0.05));
  for (const s of [-1, 1]) {
    g.add(ball(0.13, 0xffffff, s * 0.24, 0.78, 0.58, 1));
    g.add(ball(0.07, 0x111111, s * 0.24, 0.78, 0.69, 0));
    g.add(ball(0.025, 0xffffff, s * 0.22, 0.81, 0.75, 0));
  }
  g.add(box(0.22, 0.05, 0.05, 0x1a3a1a, 0, 0.55, 0.7));
  g.add(blob(0.15, color, 7, 0, 0.2, 0.15, 1.2, 0.1));
  g.userData.blob = b;
  return g;
}
export function gloomWalker() {
  const h = humanoid({ shirt: 0x4b3a6b, pants: 0x2a2238, skin: 0x7a6aa0, hair: 0x1e1828, shoes: 0x1e1828, eyes: 0x000000, glowEyes: 0xff3030 });
  const spikes = new THREE.Group();
  for (let i = 0; i < 5; i++) { const s = cone(0.07, 0.32, 5, 0x2a2238, (i - 2) * 0.08, 1.2 + i * 0.09, -0.24); s.rotation.x = -1.1; spikes.add(s); }
  collapse(spikes); h.userData.body.add(spikes);
  h.userData.body.rotation.x = 0.18;
  for (const a of [h.userData.armL, h.userData.armR]) {
    const claws = new THREE.Group();
    for (let i = -1; i <= 1; i++) { const c = cone(0.025, 0.14, 4, 0xe8e0f0, i * 0.04, -0.78, 0.04); c.rotation.x = Math.PI; claws.add(c); }
    collapse(claws); a.add(claws);
  }
  h.scale.setScalar(1.1);
  return h;
}

// ------------------------------------------------------------------ buildings
function glowMat(color, emissive) { return new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.4, emissive, emissiveIntensity: 0 }); }

function windowUnit(g, x, y, z, rotY, glass) {
  const w = new THREE.Group();
  w.add(box(1.0, 0.95, 0.08, PAL.white, 0, 0, 0));
  const pane = new THREE.Mesh(cached('pane', () => new THREE.BoxGeometry(0.82, 0.78, 0.06)), glass); pane.position.z = 0.03; w.add(pane);
  w.add(box(0.06, 0.8, 0.1, PAL.white, 0, 0, 0.05), box(0.84, 0.06, 0.1, PAL.white, 0, 0, 0.05));
  for (const s of [-1, 1]) {
    w.add(box(0.3, 0.95, 0.06, 0x5a8fd0, s * 0.68, 0, 0.02));
    for (let k = -2; k <= 2; k++) w.add(box(0.26, 0.03, 0.08, 0x4a7cb8, s * 0.68, k * 0.17, 0.03));
  }
  w.add(box(1.1, 0.2, 0.25, PAL.woodDark, 0, -0.58, 0.1));
  for (let k = 0; k < 5; k++) w.add(ball(0.07, [0xff7aa8, PAL.yellow, 0xffffff, 0xff9a3c, 0xb56cff][k], -0.4 + k * 0.2, -0.43, 0.12, 0));
  w.position.set(x, y, z); w.rotation.y = rotY;
  g.add(w);
}

function lantern(g, y, ud) {
  g.add(box(0.36, 0.06, 0.36, PAL.dark, 0, y - 0.22, 0));
  const l = new THREE.Mesh(cached('lanternglass', () => new THREE.CylinderGeometry(0.15, 0.13, 0.36, 6)), glowMat(0xfff1b0, 0xffc861));
  l.position.y = y; g.add(l);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.add(box(0.025, 0.38, 0.025, PAL.dark, Math.cos(a) * 0.16, y, Math.sin(a) * 0.16)); }
  g.add(cone(0.24, 0.2, 6, PAL.dark, 0, y + 0.28, 0));
  g.add(ball(0.04, PAL.dark, 0, y + 0.42, 0, 0));
  ud.light = l;
}

export function buildModel(type) {
  const g = new THREE.Group();
  const ud = g.userData;
  switch (type) {
    case 'soil': {
      for (const [w, d, x, z] of [[1.9, 0.14, 0, -0.88], [1.9, 0.14, 0, 0.88], [0.14, 1.9, -0.88, 0], [0.14, 1.9, 0.88, 0]]) g.add(box(w, 0.3, d, PAL.wood, x, 0.15, z));
      for (const [x, z] of [[-0.88, -0.88], [0.88, -0.88], [-0.88, 0.88], [0.88, 0.88]]) g.add(box(0.18, 0.36, 0.18, PAL.woodDark, x, 0.18, z));
      g.add(box(1.62, 0.22, 1.62, 0x6e4a31, 0, 0.11, 0));
      for (let i = -1; i <= 1; i++) { const f = cyl(0.12, 0.12, 1.55, 5, 0x5a3b26, 0, 0.23, i * 0.5); f.rotation.z = Math.PI / 2; g.add(f); }
      ud.crop = new THREE.Group(); ud.crop.position.y = 0.28; g.add(ud.crop);
      break;
    }
    case 'coop': {
      g.add(box(3.0, 0.35, 2.3, PAL.woodDark, 0, 0.6, -0.45));
      for (const [x, z] of [[-1.4, -1.5], [1.4, -1.5], [-1.4, 0.6], [1.4, 0.6]]) g.add(box(0.16, 0.6, 0.16, PAL.woodDark, x, 0.3, z));
      g.add(box(2.8, 1.4, 2.1, PAL.plank, 0, 1.45, -0.45));
      for (let i = 0; i < 6; i++) g.add(box(0.04, 1.4, 2.12, PAL.wood, -1.2 + i * 0.48, 1.45, -0.45));
      const roof = prism(3.4, 1.1, 2.7, PAL.roof, 0, 2.15, -0.45); g.add(roof);
      g.add(box(0.25, 0.15, 2.8, PAL.roofDark, 0, 3.22, -0.45));
      g.add(box(0.7, 0.75, 0.06, PAL.dark, 0, 1.3, 0.62));
      g.add(box(0.85, 0.1, 0.08, PAL.white, 0, 1.72, 0.63));
      const ramp = box(0.6, 0.06, 1.2, PAL.plank, 0, 0.5, 1.15); ramp.rotation.x = 0.55; g.add(ramp);
      for (const x of [-1.6, 1.6]) g.add(box(0.08, 0.55, 3.8, PAL.plankLight, x, 0.3, 0));
      g.add(box(3.28, 0.55, 0.08, PAL.plankLight, 0, 0.3, 1.88));
      for (let i = 0; i < 9; i++) g.add(cone(0.06, 0.15, 4, PAL.plankLight, -1.6 + i * 0.4, 0.64, 1.88));
      g.add(cone(0.7, 0.25, 7, 0xe8c547, -0.9, 0.12, 1.2));
      const c1 = chicken(); c1.position.set(-0.6, 0, 1.25); g.add(c1);
      const c2 = chicken(); c2.position.set(0.8, 0, 1.0); c2.rotation.y = 2; g.add(c2);
      ud.chickens = [c1, c2];
      ud.eggs = new THREE.Group();
      for (let i = 0; i < 3; i++) { const e = ball(0.09, 0xfff8ea, 1.1 + i * 0.15, 0.1, 1.4 + (i % 2) * 0.1, 1); e.scale.y = 1.25; ud.eggs.add(e); }
      g.add(ud.eggs);
      break;
    }
    case 'wall_wood':
      for (let i = 0; i < 6; i++) {
        const h = 2.8 + (i % 3) * 0.12, col = i % 2 ? PAL.plank : PAL.plankLight;
        g.add(box(0.31, h, 0.22, col, -0.83 + i * 0.333, h / 2, 0));
        g.add(cone(0.22, 0.2, 4, col, -0.83 + i * 0.333, h + 0.1, 0).rotateY(Math.PI / 4));
      }
      for (const y of [0.6, 2.2]) g.add(box(2.02, 0.16, 0.1, PAL.woodDark, 0, y, 0.14));
      for (const s of [-1, 1]) for (const y of [0.6, 2.2]) g.add(ball(0.03, PAL.metal, s * 0.6, y, 0.2, 0));
      break;
    case 'wall_stone': {
      g.add(box(2, 0.3, 0.5, PAL.rockDark, 0, 0.15, 0));
      let row = 0;
      for (let y = 0.3; y < 2.8; y += 0.52, row++) {
        for (let x = -1 + (row % 2 ? 0.25 : 0); x < 1 - 0.1; x += 0.5) {
          const w = Math.min(0.48, 1 - x);
          const st = mesh(cached(`brick${row % 3}`, () => jitter(new THREE.BoxGeometry(0.46, 0.48, 0.42), 0.05, 20 + row)), mat([PAL.rock, PAL.rockLight, PAL.rockDark][Math.abs(row + Math.round(x * 4)) % 3]));
          st.scale.x = w / 0.46; st.position.set(x + w / 2, y + 0.25, 0); g.add(st);
        }
        if (row % 2) { const st = box(0.24, 0.48, 0.42, PAL.rock, -0.88, y + 0.25, 0); g.add(st); }
      }
      g.add(box(2.05, 0.15, 0.48, PAL.rockLight, 0, 2.95, 0));
      break;
    }
    case 'fence':
      for (const x of [-0.95, 0.95]) { g.add(box(0.16, 1.15, 0.16, PAL.woodDark, x, 0.58, 0)); g.add(cone(0.12, 0.18, 4, PAL.woodDark, x, 1.24, 0).rotateY(Math.PI / 4)); }
      for (let i = 0; i < 5; i++) { g.add(box(0.14, 0.95, 0.05, PAL.plankLight, -0.6 + i * 0.3, 0.5, 0.06)); g.add(cone(0.1, 0.14, 4, PAL.plankLight, -0.6 + i * 0.3, 1.03, 0.06).rotateY(Math.PI / 4)); }
      for (const y of [0.3, 0.75]) g.add(box(2, 0.1, 0.06, PAL.wood, 0, y, 0));
      break;
    case 'floor_wood':
      for (let i = 0; i < 5; i++) g.add(box(1.98, 0.12, 0.37, [PAL.plank, PAL.plankLight, PAL.wood][i % 3], 0, 0.06, -0.8 + i * 0.4));
      for (const z of [-0.8, 0, 0.8]) for (const x of [-0.85, 0.85]) g.add(ball(0.025, PAL.dark, x, 0.125, z, 0));
      break;
    case 'path':
      g.add(box(2, 0.05, 2, 0xcfc5b4, 0, 0.025, 0));
      for (const [x, z, r, s] of [[-0.45, -0.45, 0.42, 1], [0.48, -0.35, 0.36, 2], [-0.4, 0.5, 0.38, 3], [0.45, 0.5, 0.4, 4], [0, 0, 0.2, 5]]) {
        const st = mesh(cached(`step${s}`, () => jitter(new THREE.CylinderGeometry(r, r * 1.05, 0.12, 7), 0.06, s, { keepY: true })), mat(s % 2 ? PAL.rock : PAL.rockLight));
        st.position.set(x, 0.07, z); g.add(st);
      }
      break;
    case 'lamp':
      g.add(cyl(0.2, 0.26, 0.3, 8, PAL.dark, 0, 0.15, 0));
      g.add(cyl(0.06, 0.09, 3.0, 8, PAL.dark, 0, 1.6, 0));
      g.add(cyl(0.11, 0.11, 0.1, 8, PAL.dark, 0, 0.8, 0), cyl(0.1, 0.1, 0.08, 8, PAL.dark, 0, 2.7, 0));
      lantern(g, 3.35, ud);
      break;
    case 'tree':
      g.add(pineTree(0.8, 1));
      g.add(cyl(0.6, 0.7, 0.15, 8, 0x6e4a31, 0, 0.07, 0));
      break;
    case 'campfire': {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const l = mesh(cached('log', () => jitter(new THREE.CylinderGeometry(0.08, 0.1, 1.0, 6), 0.02, 3)), mat(i % 2 ? PAL.trunk : PAL.woodDark));
        l.position.set(Math.cos(a) * 0.22, 0.38, Math.sin(a) * 0.22);
        l.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
        g.add(l);
      }
      for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; g.add(blob(0.2 + (i % 3) * 0.04, i % 2 ? PAL.rock : PAL.rockLight, 70 + i, 0, 0.3, Math.cos(a) * 0.85, 0.1, Math.sin(a) * 0.85)); }
      const ember = mat(0xff5a1f, { emissive: 0xff3a00, emissiveIntensity: 1.5 });
      for (let i = 0; i < 6; i++) g.add(place(mesh(cached('ember', () => new THREE.IcosahedronGeometry(0.07, 0)), ember, false), Math.cos(i) * 0.25, 0.06, Math.sin(i * 1.3) * 0.25));
      const fm = mat(0xff8a2a, { emissive: 0xff6a00, emissiveIntensity: 1.3 });
      const fm2 = mat(0xffc53a, { emissive: 0xffa000, emissiveIntensity: 1.5 });
      ud.flames = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const f = mesh(cached('flame', () => jitter(new THREE.ConeGeometry(0.17, 0.8, 5, 2), 0.05, 2)), i % 2 ? fm : fm2, false);
        f.position.set(Math.cos(a) * 0.15, 0.45, Math.sin(a) * 0.15);
        f.rotation.z = Math.cos(a) * 0.35; f.rotation.x = -Math.sin(a) * 0.35;
        g.add(f); ud.flames.push(f);
      }
      const core = mesh(cached('flamec', () => jitter(new THREE.ConeGeometry(0.24, 1.15, 6, 2), 0.06, 4)), fm2, false); core.position.y = 0.6; g.add(core); ud.flames.push(core);
      break;
    }
    case 'house': {
      for (let i = 0; i < 12; i++) { // foundation stones
        const side = i % 4, k = Math.floor(i / 4), pos = -2 + k * 2;
        const st = blob(0.5, k % 2 ? PAL.rock : PAL.rockLight, 90 + i, 0, 0.2);
        st.scale.set(1.6, 0.5, 0.6);
        st.position.set(side < 2 ? pos : (side === 2 ? -2.7 : 2.7), 0.2, side < 2 ? (side === 0 ? -2.7 : 2.7) : pos);
        if (side >= 2) st.rotation.y = Math.PI / 2;
        g.add(st);
      }
      g.add(box(5.3, 0.4, 5.3, PAL.rockDark, 0, 0.2, 0));
      g.add(box(5, 2.9, 5, PAL.cream, 0, 1.85, 0));
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
        g.add(box(5.04, 0.05, 0.06, 0xe2d2b6, 0, 0.7 + i * 0.45, s * 2.51));
        g.add(box(0.06, 0.05, 5.04, 0xe2d2b6, s * 2.51, 0.7 + i * 0.45, 0));
      }
      for (const [x, z] of [[-2.5, -2.5], [2.5, -2.5], [-2.5, 2.5], [2.5, 2.5]]) g.add(box(0.28, 2.95, 0.28, PAL.woodDark, x, 1.85, z));
      g.add(box(5.2, 0.18, 5.2, PAL.woodDark, 0, 3.32, 0));
      // gable roof: ridge runs left-right, slopes face front/back
      const roof = prism(6.4, 2.3, 6.2, PAL.roof, 0, 3.4, 0); roof.rotation.y = Math.PI / 2; g.add(roof);
      const slope = Math.atan2(2.3, 3.2);
      for (let i = 1; i < 5; i++) for (const s of [-1, 1]) { // tile rows
        const t = i / 5;
        const row = box(6.25, 0.07, 0.12, PAL.roofDark, 0, 3.4 + 2.3 * t + 0.03, s * 3.2 * (1 - t));
        row.rotation.x = s * slope; g.add(row);
      }
      g.add(cyl(0.16, 0.16, 6.5, 6, PAL.roofDark, 0, 5.7, 0).rotateZ(Math.PI / 2));
      for (const s of [-1, 1]) { const gab = prism(5.0, 1.9, 0.1, PAL.cream, s * 2.5, 3.41, 0); gab.rotation.y = Math.PI / 2; g.add(gab); g.add(box(0.12, 0.55, 0.55, PAL.woodDark, s * 2.55, 4.1, 0)); g.add(box(0.14, 0.42, 0.42, PAL.glass, s * 2.56, 4.1, 0)); }
      // chimney
      g.add(box(0.7, 2.0, 0.7, PAL.rockDark, 1.5, 4.8, -1.4));
      for (let i = 0; i < 4; i++) g.add(box(0.72, 0.06, 0.72, PAL.rock, 1.5, 4.1 + i * 0.45, -1.4));
      g.add(box(0.9, 0.18, 0.9, PAL.rock, 1.5, 5.85, -1.4));
      // door + porch
      g.add(box(1.3, 2.15, 0.12, PAL.white, 0, 1.45, 2.54));
      g.add(box(1.05, 1.95, 0.12, PAL.woodDark, 0, 1.38, 2.58));
      for (let i = 0; i < 3; i++) g.add(box(0.85, 0.45, 0.04, PAL.wood, 0, 0.75 + i * 0.6, 2.65));
      g.add(ball(0.06, PAL.yellow, 0.35, 1.35, 2.68, 0));
      g.add(box(1.8, 0.2, 0.9, PAL.rockLight, 0, 0.1, 3.0));
      const awn = prism(1.9, 0.45, 1.0, PAL.roofDark, 0, 2.6, 2.95); awn.rotation.y = Math.PI / 2; g.add(awn);
      const glass = glowMat(PAL.glass, 0xffd27a);
      windowUnit(g, -1.55, 1.85, 2.55, 0, glass);
      windowUnit(g, 1.55, 1.85, 2.55, 0, glass);
      windowUnit(g, 2.55, 1.85, 0, Math.PI / 2, glass);
      windowUnit(g, -2.55, 1.85, 0, -Math.PI / 2, glass);
      windowUnit(g, 0, 1.85, -2.55, Math.PI, glass);
      for (const x of [-1.15, 1.15]) g.add(blob(0.35, PAL.pine[2], 5, 1, 0.3, x, 0.35, 3.0));
      break;
    }
    case 'workbench':
      for (let i = 0; i < 4; i++) g.add(box(1.9, 0.12, 0.29, i % 2 ? PAL.plank : PAL.plankLight, 0, 0.98, -0.44 + i * 0.29));
      for (const [x, z] of [[-0.8, -0.42], [0.8, -0.42], [-0.8, 0.42], [0.8, 0.42]]) g.add(box(0.14, 0.92, 0.14, PAL.woodDark, x, 0.46, z));
      g.add(box(1.6, 0.08, 0.08, PAL.woodDark, 0, 0.3, -0.42), box(1.6, 0.08, 0.08, PAL.woodDark, 0, 0.3, 0.42));
      g.add(box(1.6, 0.06, 0.8, PAL.wood, 0, 0.22, 0));
      g.add(box(0.3, 0.22, 0.3, PAL.metal, -0.6, 1.15, 0.2), box(0.06, 0.08, 0.4, PAL.dark, -0.6, 1.2, 0.4));
      { const s = toolModel('axe'); s.position.set(0.35, 1.08, 0.1); s.rotation.set(0, 0.4, Math.PI / 2); g.add(s); }
      { const s = mesh(extrudeShape('saw', [[0, 0], [0.7, 0.05], [0.7, 0.2], [0, 0.22]], 0.02), mat(PAL.steel)); s.rotation.x = -Math.PI / 2; s.position.set(-0.2, 1.06, -0.15); g.add(s); }
      g.add(box(0.2, 0.12, 0.14, PAL.dark, -0.25, 1.1, -0.25));
      for (let i = 0; i < 3; i++) g.add(box(0.5, 0.05, 0.3, PAL.plankLight, 0.6, 0.27 + i * 0.06, 0));
      break;
    case 'stand': {
      g.add(box(1.85, 0.95, 0.85, PAL.white, 0, 0.5, 0.1));
      for (let i = 0; i < 5; i++) g.add(box(0.06, 0.95, 0.87, PAL.yellow, -0.75 + i * 0.375, 0.5, 0.1));
      g.add(box(2.0, 0.1, 1.0, PAL.plank, 0, 1.02, 0.1));
      for (const x of [-0.88, 0.88]) g.add(cyl(0.05, 0.05, 1.5, 6, PAL.white, x, 1.8, -0.25));
      for (let i = 0; i < 6; i++) {
        const st = box(0.36, 0.05, 1.3, i % 2 ? PAL.white : PAL.yellow, -0.9 + i * 0.36, 2.5, 0.25); st.rotation.x = 0.25; g.add(st);
        g.add(cone(0.18, 0.2, 3, i % 2 ? PAL.white : PAL.yellow, -0.9 + i * 0.36, 2.25, 0.88).rotateX(Math.PI));
      }
      const c = document.createElement('canvas'); c.width = 256; c.height = 80;
      const x = c.getContext('2d'); x.fillStyle = '#fff6c2'; x.fillRect(0, 0, 256, 80); x.fillStyle = '#e0533f'; x.font = 'bold 40px sans-serif'; x.textAlign = 'center'; x.fillText('LEMONADE', 128, 54);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.44), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
      sign.position.set(0, 0.62, 0.54); g.add(sign);
      g.add(cyl(0.25, 0.2, 0.18, 8, PAL.wood, 0.6, 1.16, 0.2));
      for (let i = 0; i < 5; i++) { const l = ball(0.08, PAL.yellow, 0.6 + Math.cos(i * 1.3) * 0.12, 1.27, 0.2 + Math.sin(i * 1.3) * 0.12, 1); l.scale.set(1, 0.85, 1.25); g.add(l); }
      ud.jugs = [];
      for (let i = 0; i < 3; i++) {
        const j = new THREE.Group();
        j.add(cyl(0.11, 0.13, 0.32, 8, 0xf9e46b, 0, 0.16, 0, { transparent: true, opacity: 0.85 }));
        j.add(cyl(0.12, 0.12, 0.04, 8, PAL.white, 0, 0.33, 0));
        j.add(ball(0.04, PAL.yellow, 0.07, 0.36, 0, 0));
        j.position.set(-0.6 + i * 0.32, 1.07, 0.2); g.add(j); ud.jugs.push(j);
      }
      break;
    }
    case 'generator':
      g.add(box(1.8, 0.12, 1.3, PAL.dark, 0, 0.06, 0));
      g.add(box(1.5, 0.9, 1.0, 0xe8b43a, 0, 0.6, 0));
      g.add(box(1.52, 0.15, 1.02, PAL.dark, 0, 0.75, 0));
      for (let i = 0; i < 5; i++) g.add(box(0.05, 0.5, 1.03, 0xc8962a, -0.5 + i * 0.25, 0.45, 0));
      for (const [x, z] of [[-0.75, -0.55], [0.75, -0.55], [-0.75, 0.55], [0.75, 0.55]]) g.add(cyl(0.05, 0.05, 1.1, 6, PAL.dark, x, 0.65, z));
      g.add(box(1.6, 0.06, 0.06, PAL.dark, 0, 1.2, -0.55), box(1.6, 0.06, 0.06, PAL.dark, 0, 1.2, 0.55));
      g.add(cyl(0.08, 0.08, 0.8, 7, PAL.metal, 0.45, 1.4, -0.3), cyl(0.11, 0.08, 0.12, 7, PAL.dark, 0.45, 1.85, -0.3));
      g.add(box(0.5, 0.35, 0.06, PAL.dark, -0.35, 0.65, 0.53));
      for (let i = 0; i < 3; i++) g.add(cyl(0.04, 0.04, 0.04, 6, [PAL.red, PAL.yellow, 0xffffff][i], -0.5 + i * 0.15, 0.6, 0.57).rotateX(Math.PI / 2));
      for (const x of [-0.6, 0.6]) { const w = cyl(0.16, 0.16, 0.1, 8, 0x222222, x, 0.16, 0.6); w.rotation.x = Math.PI / 2; g.add(w); }
      ud.light = new THREE.Mesh(cached('genlight', () => new THREE.IcosahedronGeometry(0.06, 0)), glowMat(0x9dff8a, 0x4aff3a));
      ud.light.position.set(-0.35, 0.76, 0.58); g.add(ud.light);
      break;
    case 'solar': {
      g.add(cyl(0.08, 0.1, 0.9, 6, PAL.dark, 0, 0.45, 0));
      g.add(box(0.5, 0.1, 0.5, PAL.dark, 0, 0.05, 0));
      const p = new THREE.Group();
      p.add(box(1.9, 0.08, 1.45, PAL.metal, 0, 0, 0));
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) p.add(box(0.42, 0.03, 0.42, 0x2e4f8f, -0.69 + i * 0.46, 0.05, -0.47 + j * 0.47));
      p.position.y = 0.95; p.rotation.x = -0.5; g.add(p);
      break;
    }
    case 'pc': {
      for (let i = 0; i < 3; i++) g.add(box(1.9, 0.08, 0.3, i % 2 ? PAL.plankLight : PAL.plank, 0, 0.82, -0.3 + i * 0.3));
      for (const x of [-0.85, 0.85]) g.add(box(0.1, 0.8, 0.8, PAL.woodDark, x, 0.4, 0));
      g.add(box(0.36, 0.75, 0.7, PAL.dark, 0.62, 1.24, 0));
      for (let i = 0; i < 4; i++) g.add(box(0.3, 0.03, 0.02, 0x555a68, 0.62, 1.05 + i * 0.1, 0.36));
      g.add(box(0.95, 0.62, 0.06, PAL.dark, -0.25, 1.33, -0.15));
      g.add(box(0.08, 0.25, 0.06, PAL.dark, -0.25, 0.98, -0.18), box(0.35, 0.03, 0.22, PAL.dark, -0.25, 0.87, -0.15));
      ud.screen = new THREE.Mesh(cached('screen', () => new THREE.BoxGeometry(0.85, 0.52, 0.02)), glowMat(0x163020, 0x2bff6a)); ud.screen.position.set(-0.25, 1.33, -0.11); g.add(ud.screen);
      g.add(box(0.6, 0.03, 0.2, 0x444a58, -0.25, 0.87, 0.18));
      for (let i = 0; i < 4; i++) g.add(box(0.55, 0.01, 0.02, 0x6a7080, -0.25, 0.89, 0.11 + i * 0.045));
      g.add(box(0.1, 0.03, 0.14, 0x444a58, 0.15, 0.87, 0.2));
      g.add(cyl(0.3, 0.3, 0.08, 8, 0x3a5a9a, -0.25, 0.55, 0.75), box(0.55, 0.6, 0.08, 0x3a5a9a, -0.25, 0.9, 1.02));
      g.add(cyl(0.04, 0.04, 0.45, 6, PAL.dark, -0.25, 0.3, 0.75));
      for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28; const leg = box(0.3, 0.04, 0.05, PAL.dark, -0.25 + Math.cos(a) * 0.15, 0.06, 0.75 + Math.sin(a) * 0.15); leg.rotation.y = -a; g.add(leg); }
      break;
    }
    case 'rig': {
      for (const [x, z] of [[-1.75, -0.55], [1.75, -0.55], [-1.75, 0.55], [1.75, 0.55]]) g.add(box(0.08, 1.7, 0.08, PAL.metal, x, 0.85, z));
      for (const y of [0.1, 0.85, 1.65]) g.add(box(3.6, 0.06, 1.2, PAL.metal, 0, y, 0));
      ud.fans = [];
      const fm = glowMat(0x7fe3ff, 0x2bb7ff);
      for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) {
        const x = -1.3 + i * 0.86, y = 0.48 + r * 0.78;
        g.add(box(0.7, 0.55, 0.9, 0x2d3140, x, y, 0));
        g.add(box(0.72, 0.08, 0.92, 0x7b4fd1, x, y + 0.24, 0));
        const ring = cyl(0.22, 0.22, 0.04, 10, 0x111111, x, y, 0.46); ring.rotation.x = Math.PI / 2; g.add(ring);
        const f = new THREE.Group();
        for (let b = 0; b < 4; b++) { const bl = new THREE.Mesh(cached('blade4', () => new THREE.BoxGeometry(0.36, 0.06, 0.02)), fm); bl.rotation.z = (b / 4) * Math.PI; f.add(bl); }
        f.position.set(x, y, 0.49); g.add(f); ud.fans.push(f);
      }
      ud.fanMat = fm;
      for (let i = 0; i < 6; i++) g.add(cyl(0.02, 0.02, 1.0, 4, [PAL.red, PAL.yellow, 0x2bb7ff][i % 3], -1.5 + i * 0.6, 0.85, -0.6).rotateZ(Math.PI / 2));
      break;
    }
    default:
      g.add(box(1.8, 1.8, 1.8, 0xff00ff, 0, 0.9, 0));
  }
  return g;
}

// crop visuals by growth stage (0..1)
export function cropModel(crop, stage, color) {
  const g = new THREE.Group();
  const green = PAL.pine[3], dk = PAL.pine[1];
  const spots = [[-0.45, -0.45], [0.45, 0.45], [0.45, -0.45], [-0.45, 0.45], [0, 0]];
  if (stage < 0.33) {
    for (const [x, z] of spots) { g.add(cone(0.05, 0.25, 4, green, x - 0.05, 0.12, z)); g.add(cone(0.05, 0.2, 4, dk, x + 0.05, 0.1, z).rotateZ(-0.4)); }
    return g;
  }
  const grown = stage >= 1;
  const s = grown ? 1 : 0.6;
  for (const [x, z] of spots) {
    if (crop === 'wheat') {
      for (let k = 0; k < 4; k++) {
        const ox = x + Math.cos(k * 1.7) * 0.1, oz = z + Math.sin(k * 1.7) * 0.1;
        const stalk = cyl(0.015, 0.02, 0.9 * s, 4, grown ? 0xd8b84a : green, ox, 0.45 * s, oz); stalk.rotation.z = (k - 1.5) * 0.08; g.add(stalk);
        if (stage >= 0.66) { const h = ball(0.06, grown ? color : 0xb8c860, ox, 0.95 * s, oz, 0); h.scale.set(0.8, 2.2, 0.8); g.add(h); }
      }
    } else if (crop === 'carrot') {
      for (let k = 0; k < 4; k++) { const l = cone(0.05, 0.45 * s, 4, k % 2 ? green : dk, x + Math.cos(k * 1.6) * 0.06, 0.22 * s, z + Math.sin(k * 1.6) * 0.06); l.rotation.z = (k - 1.5) * 0.3; g.add(l); }
      if (grown) g.add(cone(0.12, 0.25, 6, color, x, 0.04, z).rotateX(Math.PI));
    } else if (crop === 'lemon') {
      if (x === 0 && z === 0) continue;
      g.add(blob(0.36 * s, (Math.round(x * 10) + Math.round(z * 10)) % 2 === 0 ? green : dk, 40 + Math.round(x * 3 + z * 7), 1, 0.3, x, 0.3 * s, z));
      if (grown) for (let k = 0; k < 3; k++) { const l = ball(0.08, color, x + Math.cos(k * 2.1) * 0.25, 0.4 + (k % 2) * 0.15, z + Math.sin(k * 2.1) * 0.25, 1); l.scale.set(1, 0.85, 1.3); g.add(l); }
    } else if (crop === 'pumpkin') {
      const v = cyl(0.03, 0.03, 0.8, 4, green, x * 0.6, 0.05, z * 0.6); v.rotation.z = Math.PI / 2; v.rotation.y = Math.atan2(z, x); g.add(v);
      g.add(cone(0.14, 0.18, 4, dk, x, 0.08, z));
    }
  }
  if (crop === 'pumpkin' && stage >= 0.66) {
    const p = new THREE.Group();
    const col = grown ? color : 0x9cc95a;
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const lobe = ball(0.3, col, Math.cos(a) * 0.17, 0.3, Math.sin(a) * 0.17, 1); lobe.scale.set(0.7, 0.85, 0.7); p.add(lobe); }
    p.add(cyl(0.04, 0.06, 0.2, 5, 0x6b5a2a, 0, 0.6, 0));
    p.scale.setScalar(grown ? 1.15 : 0.7);
    g.add(p);
  }
  return g;
}

export function forSaleSign(text) {
  const g = new THREE.Group();
  for (const x of [-0.7, 0.7]) { g.add(box(0.12, 1.7, 0.12, PAL.wood, x, 0.85, 0)); g.add(cone(0.09, 0.14, 4, PAL.wood, x, 1.77, 0).rotateY(Math.PI / 4)); }
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#fff8ec'; x.fillRect(0, 0, 256, 128);
  x.fillStyle = '#e0533f'; x.fillRect(0, 0, 256, 40);
  x.fillStyle = '#fff'; x.font = 'bold 28px sans-serif'; x.textAlign = 'center'; x.fillText('FOR SALE', 128, 30);
  x.fillStyle = '#333'; x.font = 'bold 34px sans-serif'; x.fillText(text, 128, 92);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 0.08), [
    mat(PAL.white), mat(PAL.white), mat(PAL.white), mat(PAL.white),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }),
  ]);
  board.position.y = 1.5; board.castShadow = true; g.add(board);
  g.add(box(1.9, 0.08, 0.12, PAL.woodDark, 0, 1.98, 0));
  return g;
}

export function textBoard(lines, w = 512, h = 256, bg = '#2d6cdf', fg = '#fff') {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  const grd = x.createLinearGradient(0, 0, w, h); grd.addColorStop(0, bg); grd.addColorStop(1, '#ff8a4c');
  x.fillStyle = grd; x.fillRect(0, 0, w, h);
  x.fillStyle = fg; x.textAlign = 'center';
  lines.forEach((l) => { x.font = `bold ${l.size}px sans-serif`; x.fillText(l.text, w / 2, l.y); });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
