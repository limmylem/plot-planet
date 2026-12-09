// Terrain, sky, water, the city grid and harvestable nature.
import * as THREE from 'three';
import { game } from './game.js';
import { fbm, mulberry32, smoothstep, clamp } from './noise.js';
import { PLOT, CELL, GRID, CITY } from './config.js';
import * as M from './models.js';
import { circle, aabb, removeCollider } from './physics.js';

const SIZE = 660, SEG = 180, STEP = SIZE / SEG, N = SEG + 1;
export const WATER_Y = -1.4;
const H = new Float32Array(N * N);

// ------------------------------------------------------------------ biomes / height
const BIOMES = {
  forest: { center: -Math.PI / 2, ground: M.PAL.sand, label: 'Canyon Forest' },
  desert: { center: 0, ground: M.PAL.desert, label: 'Sunscorch Desert' },
  snow:   { center: Math.PI / 2, ground: M.PAL.snow, label: 'Frostpeak Tundra' },
  hills:  { center: Math.PI, ground: M.PAL.grass, label: 'Copper Hills' },
};
export function biomeAt(x, z) {
  const d = Math.max(Math.abs(x), Math.abs(z));
  if (d < CITY + 6) return 'city';
  const a = Math.atan2(z, x) + (fbm(x * 0.01, z * 0.01, 2, 99) - 0.5) * 1.2;
  let best = 'forest', bv = -9;
  for (const [k, b] of Object.entries(BIOMES)) {
    const v = Math.cos(a - b.center);
    if (v > bv) { bv = v; best = k; }
  }
  return best;
}
export const biomeLabel = (b) => (b === 'city' ? 'Greenhaven City' : BIOMES[b].label);

function computeHeight(x, z) {
  const d = Math.max(Math.abs(x), Math.abs(z));
  const r = Math.hypot(x, z);
  const a = Math.atan2(z, x);
  const wHills = Math.max(0, -Math.cos(a)) ** 2;
  const wSnow = Math.max(0, Math.sin(a)) ** 2;
  const wForest = Math.max(0, -Math.sin(a)) ** 2;
  const base = (fbm(x * 0.016 + 100, z * 0.016, 4) - 0.42) * 9;
  const ridgeN = fbm(x * 0.009, z * 0.009, 3, 7);
  const ridge = Math.pow(ridgeN, 2.3) * 75 * (0.2 + wHills * 0.9 + wSnow * 0.6 + wForest * 0.55);
  const facets = (fbm(x * 0.21, z * 0.21, 2, 31) - 0.5) * 1.6; // small bumps = more visible facets
  let h = base + ridge * smoothstep(105, 175, d) + facets;
  h *= smoothstep(CITY + 8, CITY + 40, d);
  const edge = smoothstep(255, 305, r);
  return h * (1 - edge) - 8 * edge;
}

export function heightAt(x, z) {
  const gx = (x + SIZE / 2) / STEP, gz = (z + SIZE / 2) / STEP;
  const i = clamp(Math.floor(gx), 0, SEG - 1), j = clamp(Math.floor(gz), 0, SEG - 1);
  const fx = clamp(gx - i, 0, 1), fz = clamp(gz - j, 0, 1);
  const h00 = H[j * N + i], h10 = H[j * N + i + 1], h01 = H[(j + 1) * N + i], h11 = H[(j + 1) * N + i + 1];
  if (fx + fz <= 1) return h00 + (h10 - h00) * fx + (h01 - h00) * fz;
  return h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
}

// ------------------------------------------------------------------ plots
export function plotCenter(id) {
  const [i, j] = id.split(',').map(Number);
  return { x: (i - 2) * CELL, z: (j - 2) * CELL };
}
export function plotAt(x, z) {
  const i = Math.round(x / CELL + 2), j = Math.round(z / CELL + 2);
  if (i < 0 || j < 0 || i >= GRID || j >= GRID) return null;
  const c = plotCenter(`${i},${j}`);
  if (Math.abs(x - c.x) < PLOT / 2 && Math.abs(z - c.z) < PLOT / 2) return `${i},${j}`;
  return null;
}
export function isSidewalk(x, z) {
  if (Math.abs(x) > CITY || Math.abs(z) > CITY || plotAt(x, z)) return false;
  if (Math.abs(x) > CITY - 2 || Math.abs(z) > CITY - 2) return true;
  const i = Math.round(x / CELL + 2), j = Math.round(z / CELL + 2);
  const c = plotCenter(`${i},${j}`);
  return Math.abs(x - c.x) < PLOT / 2 + 2 && Math.abs(z - c.z) < PLOT / 2 + 2;
}
export const inCity = (x, z) => Math.abs(x) <= CITY && Math.abs(z) <= CITY;
export const allPlotIds = () => { const o = []; for (let i = 0; i < GRID; i++) for (let j = 0; j < GRID; j++) o.push(`${i},${j}`); return o; };

// ------------------------------------------------------------------ build
export const world = { nodes: [], plotVis: {}, lamps: [], water: null, sky: null, stars: null, clouds: [] };

export function buildWorld(scene) {
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) H[j * N + i] = computeHeight(-SIZE / 2 + i * STEP, -SIZE / 2 + j * STEP);
  scene.add(makeTerrain());
  makeSky(scene);
  makeWater(scene);
  makeCity(scene);
  makePlaza(scene);
  makeNature(scene);
}

function makeTerrain() {
  const pos = [], col = [];
  const c = new THREE.Color(), tmp = new THREE.Color();
  const rnd = mulberry32(42);
  const v = (i, j) => [-SIZE / 2 + i * STEP, H[j * N + i], -SIZE / 2 + j * STEP];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), n = new THREE.Vector3();
  const face = (p0, p1, p2) => {
    pos.push(...p0, ...p1, ...p2);
    a.fromArray(p0); b.fromArray(p1); d.fromArray(p2);
    n.subVectors(b, a).cross(d.clone().sub(a)).normalize();
    const cx = (p0[0] + p1[0] + p2[0]) / 3, cz = (p0[2] + p1[2] + p2[2]) / 3, cy = (p0[1] + p1[1] + p2[1]) / 3;
    const bio = biomeAt(cx, cz);
    const slope = 1 - Math.abs(n.y);
    if (bio === 'city') c.setHex(M.PAL.grass);
    else {
      c.setHex(BIOMES[bio].ground);
      if (bio === 'hills' && cy > 14) c.lerp(tmp.setHex(M.PAL.peach), smoothstep(14, 24, cy));
      if (bio === 'snow' && slope > 0.35) c.setHex(M.PAL.ice);
      else if (slope > 0.32) c.setHex(bio === 'snow' ? M.PAL.ice : bio === 'hills' && cy < 12 ? M.PAL.grassDark : M.PAL.cliff);
      if (bio === 'forest' && cy > 18) c.lerp(tmp.setHex(M.PAL.peach), 0.6);
    }
    if (cy < WATER_Y + 0.7) c.setHex(M.PAL.desert);
    const j = 1 + (rnd() - 0.5) * 0.07;
    c.r *= j; c.g *= j; c.b *= j;
    for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
  };
  for (let j = 0; j < SEG; j++)
    for (let i = 0; i < SEG; i++) {
      const p00 = v(i, j), p10 = v(i + 1, j), p01 = v(i, j + 1), p11 = v(i + 1, j + 1);
      face(p00, p01, p10);
      face(p10, p01, p11);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
  m.receiveShadow = true;
  m.name = 'terrain';
  return m;
}

function makeSky(scene) {
  const g = new THREE.SphereGeometry(900, 24, 12);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(M.PAL.sky) }, bottom: { value: new THREE.Color(M.PAL.horizon) } },
    vertexShader: 'varying vec3 vp; void main(){ vp = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
    fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vp; void main(){ float h = clamp(normalize(vp).y*1.6+0.1,0.0,1.0); gl_FragColor = vec4(mix(bottom, top, h),1.0);} ',
  });
  world.sky = new THREE.Mesh(g, mat);
  scene.add(world.sky);
  // stars
  const sp = [], rnd = mulberry32(7);
  for (let i = 0; i < 700; i++) {
    const th = rnd() * Math.PI * 2, ph = Math.acos(rnd() * 0.95);
    sp.push(Math.sin(ph) * Math.cos(th) * 850, Math.cos(ph) * 850, Math.sin(ph) * Math.sin(th) * 850);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  world.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  scene.add(world.stars);
  // puffy low-poly clouds
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 1 });
  for (let i = 0; i < 18; i++) {
    const cg = new THREE.Group();
    const n = 4 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) {
      const r = 5 + rnd() * 5;
      const b = new THREE.Mesh(M.jitter(new THREE.IcosahedronGeometry(r, 1), r * 0.25, i * 10 + k), cloudMat);
      b.position.set(k * 7 - n * 3.5, (k % 2) * 2.5 + rnd() * 2, rnd() * 6 - 3);
      b.scale.y = 0.7;
      cg.add(b);
    }
    cg.position.set((rnd() - 0.5) * 700, 90 + rnd() * 40, (rnd() - 0.5) * 700);
    cg.userData.speed = 1 + rnd() * 2;
    world.clouds.push(cg); scene.add(cg);
  }
}

function makeWater(scene) {
  const g = new THREE.PlaneGeometry(1600, 1600, 60, 60);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.MeshStandardMaterial({ color: 0x4fb8e0, flatShading: true, transparent: true, opacity: 0.85, roughness: 0.3, metalness: 0.1 });
  world.water = new THREE.Mesh(g, m);
  world.water.position.y = WATER_Y;
  world.water.receiveShadow = true;
  world.waterBase = Float32Array.from(g.attributes.position.array);
  scene.add(world.water);
}

function plane(w, d, color, y, x = 0, z = 0, offset = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({
    color, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 - offset, polygonOffsetUnits: -4 - offset * 4,
  }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true;
  return m;
}

const ROADS = [-70, -42, -14, 14, 42, 70];
function makeCity(scene) {
  const city = new THREE.Group(); city.name = 'city';
  city.add(plane(CITY * 2, CITY * 2, M.PAL.sidewalk, 0.02, 0, 0, 0));
  for (const c of ROADS) {
    city.add(plane(4, CITY * 2, M.PAL.asphalt, 0.03, c, 0, 1));
    city.add(plane(CITY * 2, 4, M.PAL.asphalt, 0.03, 0, c, 1));
  }
  // lane dashes (instanced)
  const dashGeo = new THREE.BoxGeometry(1.4, 0.02, 0.18);
  const dashes = new THREE.InstancedMesh(dashGeo, M.mat(0xf3e9b5), 2000);
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), rot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  let n = 0;
  const nearRoad = (v) => ROADS.some((r) => Math.abs(v - r) < 2.6);
  for (const c of ROADS)
    for (let t = -CITY + 1; t < CITY; t += 3) {
      if (nearRoad(t)) continue;
      mtx.compose(new THREE.Vector3(t, 0.05, c), q, new THREE.Vector3(1, 1, 1)); dashes.setMatrixAt(n++, mtx);
      mtx.compose(new THREE.Vector3(c, 0.05, t), rot, new THREE.Vector3(1, 1, 1)); dashes.setMatrixAt(n++, mtx);
    }
  dashes.count = n; dashes.receiveShadow = true;
  city.add(dashes);
  // plots
  for (const id of allPlotIds()) {
    const { x, z } = plotCenter(id);
    const grass = plane(PLOT, PLOT, M.PAL.grass, 0.04, x, z, 2);
    city.add(grass);
    const border = new THREE.Group();
    const bm = new THREE.MeshStandardMaterial({ color: 0xd8cbb2, flatShading: true });
    for (const [w, d, ox, oz] of [[PLOT + 0.3, 0.3, 0, -PLOT / 2], [PLOT + 0.3, 0.3, 0, PLOT / 2], [0.3, PLOT, -PLOT / 2, 0], [0.3, PLOT, PLOT / 2, 0]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.18, d), bm); b.position.set(x + ox, 0.09, z + oz); b.receiveShadow = true; border.add(b);
    }
    city.add(border);
    world.plotVis[id] = { grass, borderMat: bm, sign: null, wall: null };
  }
  // street lamps at intersections
  for (const a of ROADS) for (const b of ROADS) {
    const l = M.buildModel('lamp'); l.position.set(a + 2.6, 0, b + 2.6); city.add(l);
    world.lamps.push(l.userData.light);
    circle(a + 2.6, b + 2.6, 0.2);
  }
  scene.add(city);
  world.city = city;
}

export function refreshPlotVisuals() {
  const s = game.state;
  for (const id of allPlotIds()) {
    const p = s.plots[id]; const v = world.plotVis[id];
    const { x, z } = plotCenter(id);
    const mine = p.owner === 'me';
    v.grass.material.color.setHex(mine ? 0xa7d465 : p.owner === 'city' ? M.PAL.sidewalk : M.PAL.grass);
    v.borderMat.color.setHex(mine ? 0xf28a3c : p.owner === null ? 0xf7d24a : 0xd8cbb2);
    if (v.sign) { world.city.remove(v.sign); v.sign = null; }
    if (p.owner === null) {
      v.sign = M.forSaleSign('$' + p.price.toLocaleString());
      v.sign.position.set(x, 0, z + PLOT / 2 - 0.8);
      world.city.add(v.sign);
    }
    if (v.wall) { world.city.remove(v.wall); v.wall = null; }
    if (p.security) {
      const g = new THREE.Group();
      const m = new THREE.MeshStandardMaterial({ color: 0x6fd8ff, emissive: 0x39b6ff, emissiveIntensity: 0.6, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
      for (const [w, d, ox, oz] of [[PLOT, 0.05, 0, -PLOT / 2], [PLOT, 0.05, 0, PLOT / 2], [0.05, PLOT, -PLOT / 2, 0], [0.05, PLOT, PLOT / 2, 0]]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, 1.6, d), m); b.position.set(x + ox, 0.8, z + oz); g.add(b);
      }
      for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(M.box(0.4, 1.9, 0.4, 0x5d6b7a, x + ox * PLOT / 2, 0.95, z + oz * PLOT / 2));
      v.wall = g; world.city.add(g);
    }
  }
}

function makePlaza(scene) {
  const g = new THREE.Group();
  // fountain
  g.add(M.cyl(4, 4.3, 0.7, 18, M.PAL.rock, 0, 0.35, 0));
  for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; g.add(M.blob(0.42, i % 2 ? M.PAL.rockLight : M.PAL.rock, 100 + (i % 4), 0, 0.2, Math.cos(a) * 3.95, 0.75, Math.sin(a) * 3.95)); }
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.add(M.blob(0.5, M.PAL.pine[2 + (i % 2)], 7 + (i % 3), 1, 0.3, Math.cos(a) * 5, 0.35, Math.sin(a) * 5)); }
  const water = M.cyl(3.6, 3.6, 0.1, 18, 0x6cc8ef, 0, 0.66, 0, { emissive: 0x1a6b8f, emissiveIntensity: 0.2 }); g.add(water);
  g.add(M.cyl(0.6, 0.8, 2.2, 10, M.PAL.rock, 0, 1.4, 0));
  g.add(M.cyl(1.6, 1.2, 0.3, 8, M.PAL.rock, 0, 2.5, 0));
  g.add(M.cone(0.5, 1.4, 6, 0x8fdcff, 0, 3.3, 0, { emissive: 0x4fb8e0, emissiveIntensity: 0.3 }));
  circle(0, 0, 4.4);
  // billboard
  const tex = M.textBoard([
    { text: 'PLOT PLANET', size: 74, y: 110 },
    { text: 'Your plot. Your planet.', size: 34, y: 170 },
    { text: 'Billboard space for rent!', size: 24, y: 220 },
  ]);
  const bb = new THREE.Group();
  bb.add(M.box(0.3, 5, 0.3, M.PAL.dark, -3.2, 2.5, 0), M.box(0.3, 5, 0.3, M.PAL.dark, 3.2, 2.5, 0));
  const board = new THREE.Mesh(new THREE.BoxGeometry(8, 4, 0.3), [M.mat(M.PAL.dark), M.mat(M.PAL.dark), M.mat(M.PAL.dark), M.mat(M.PAL.dark),
    new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.25 }), M.mat(M.PAL.dark)]);
  board.position.y = 6.5; board.castShadow = true; bb.add(board);
  bb.position.set(0, 0, -8.5);
  g.add(bb);
  circle(-3.2, -8.5, 0.3); circle(3.2, -8.5, 0.3);
  // market kiosk
  const k = new THREE.Group();
  k.add(M.box(3, 1.1, 1.4, M.PAL.white, 0, 0.55, 0));
  k.add(M.box(3.1, 0.12, 1.5, M.PAL.orange, 0, 1.12, 0));
  for (const x of [-1.4, 1.4]) k.add(M.box(0.12, 1.6, 0.12, M.PAL.wood, x, 1.9, -0.5));
  for (let i = 0; i < 5; i++) k.add(M.box(0.62, 0.08, 1.8, i % 2 ? M.PAL.white : M.PAL.orange, -1.24 + i * 0.62, 2.7, -0.1));
  for (let i = 0; i < 4; i++) k.add(M.box(0.35, 0.35, 0.35, [0xe8c547, 0xf08a24, 0x9cc95a, 0xe0533f][i], -1 + i * 0.66, 1.35, 0.1));
  k.position.set(6.5, 0, 4); k.rotation.y = -Math.PI / 2;
  g.add(k);
  aabb(5.8, 2.5, 7.2, 5.5);
  world.kiosk = { x: 6.5, z: 4 };
  // planters with trees
  for (const [x, z] of [[-7.5, -7.5], [7.5, -7.5], [-7.5, 7.5], [7.5, 7.5]]) {
    g.add(M.box(1.8, 0.5, 1.8, M.PAL.rockDark, x, 0.25, z));
    const t = M.roundTree(0.9, (x + z) & 3); t.position.set(x, 0.4, z); g.add(t);
    aabb(x - 0.9, z - 0.9, x + 0.9, z + 0.9);
  }
  // benches
  for (const [x, z, r] of [[-6, 0, Math.PI / 2], [0, 6, 0]]) {
    const b = new THREE.Group();
    b.add(M.box(2, 0.12, 0.6, M.PAL.plank, 0, 0.5, 0), M.box(2, 0.5, 0.1, M.PAL.plank, 0, 0.8, -0.28));
    for (const sx of [-0.8, 0.8]) b.add(M.box(0.1, 0.5, 0.5, M.PAL.dark, sx, 0.25, 0));
    b.position.set(x, 0, z); b.rotation.y = r; g.add(b);
  }
  scene.add(g);
}

// ------------------------------------------------------------------ nature
const NODE_TYPES = {
  pine:    { item: 'wood', hp: 3, yield: 3, r: 0.5, make: (s, v) => M.pineTree(s, v), label: 'Pine Tree' },
  snowpine:{ item: 'wood', hp: 3, yield: 3, r: 0.5, make: (s, v) => M.pineTree(s, v, true), label: 'Snowy Pine' },
  oak:     { item: 'wood', hp: 4, yield: 4, r: 0.5, make: (s, v) => M.roundTree(s, v), label: 'Tree' },
  cactus:  { item: 'wood', hp: 2, yield: 2, r: 0.45, make: (s, v) => M.cactus(s, v), label: 'Cactus' },
  rock:    { item: 'stone', hp: 4, yield: 3, r: 0.9, make: (s, v) => M.rock(s, v), label: 'Rock' },
  sandrock:{ item: 'stone', hp: 4, yield: 3, r: 0.9, make: (s, v) => M.rock(s, v, M.PAL.peach), label: 'Sandstone' },
  ore:     { item: 'metal', hp: 6, yield: 2, r: 0.9, tool: 'stone_pickaxe', make: (s, v) => M.oreRock(s, v), label: 'Copper Ore' },
  crystal: { item: 'crystal', hp: 6, yield: 1, r: 0.7, tool: 'stone_pickaxe', make: (s) => M.crystalCluster(s), label: 'Crystal' },
  bush:    { item: 'seed', hp: 1, yield: 1, r: 0.4, make: (s, v) => M.bush(s, v), label: 'Wild Bush' },
};
export { NODE_TYPES };

function pick(rnd, table) {
  let t = rnd() * table.reduce((a, b) => a + b[1], 0);
  for (const [k, w] of table) { if ((t -= w) <= 0) return k; }
  return table[0][0];
}
const SPAWN = {
  forest: [['pine', 70], ['rock', 12], ['sandrock', 8], ['bush', 10]],
  desert: [['cactus', 40], ['sandrock', 40], ['crystal', 4], ['bush', 4]],
  snow:   [['snowpine', 58], ['rock', 25], ['crystal', 10], ['ore', 7]],
  hills:  [['oak', 26], ['rock', 30], ['ore', 32], ['crystal', 4], ['bush', 8]],
};

function makeNature(scene) {
  const rnd = mulberry32(1337);
  const group = new THREE.Group(); group.name = 'nature';
  let placed = 0;
  for (let tries = 0; tries < 6000 && placed < 950; tries++) {
    const x = (rnd() - 0.5) * 520, z = (rnd() - 0.5) * 520;
    const d = Math.max(Math.abs(x), Math.abs(z));
    if (d < CITY + 14 || Math.hypot(x, z) > 250) continue;
    const h = heightAt(x, z);
    if (h < WATER_Y + 0.6) continue;
    const slope = Math.abs(heightAt(x + 1, z) - h) + Math.abs(heightAt(x, z + 1) - h);
    if (slope > 1.4) continue;
    const bio = biomeAt(x, z);
    // denser near the city edge so early game is quick
    const type = pick(rnd, SPAWN[bio]);
    const T = NODE_TYPES[type];
    const scale = 0.8 + rnd() * 0.6;
    const v = Math.floor(rnd() * 4);
    const obj = M.baked(`${type}|${v}`, () => T.make(1, v));
    obj.scale.setScalar(scale);
    obj.position.set(x, h - 0.05, z);
    obj.rotation.y = rnd() * Math.PI * 2;
    group.add(obj);
    const node = { type, x, z, y: h, hp: T.hp, maxHp: T.hp, alive: true, obj, scale, respawnAt: 0, stump: null };
    node.col = circle(x, z, T.r * scale, { node });
    world.nodes.push(node);
    placed++;
  }
  scene.add(group);
  world.natureGroup = group;
  makeScatter(scene, rnd);
}

// Thousands of tiny instanced details: grass tufts, wild flowers and pebbles.
function makeScatter(scene, rnd) {
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const make = (geo, count, accept, color) => {
    const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ flatShading: true, roughness: 1 }), count);
    let n = 0;
    for (let tries = 0; tries < count * 6 && n < count; tries++) {
      const x = (rnd() - 0.5) * 520, z = (rnd() - 0.5) * 520;
      const h = heightAt(x, z);
      if (h < WATER_Y + 0.5 || Math.hypot(x, z) > 252) continue;
      const bio = biomeAt(x, z);
      if (!accept(bio, x, z, h)) continue;
      dummy.position.set(x, h - 0.02, z);
      dummy.rotation.set(0, rnd() * 6.28, 0);
      dummy.scale.setScalar(0.7 + rnd() * 0.8);
      dummy.updateMatrix();
      m.setMatrixAt(n, dummy.matrix);
      m.setColorAt(n, col.setHex(color(bio)));
      n++;
    }
    m.count = n;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  const wild = (x, z) => Math.max(Math.abs(x), Math.abs(z)) > CITY + 4;
  make(M.grassTuftGeo(), 6000, (b, x, z) => wild(x, z) && b !== 'desert', (b) => b === 'snow' ? 0xdfe9ef : b === 'forest' ? [0x9cc95a, 0xb3c46a, 0x8fbf4e][Math.floor(rnd() * 3)] : [0x7fb94a, 0x93c95a][Math.floor(rnd() * 2)]);
  make(M.grassTuftGeo(), 1500, (b, x, z) => !wild(x, z) && !inCity(x, z), () => 0x8fc252);
  const flowers = [0xff7aa8, 0xffd24a, 0xffffff, 0xb56cff, 0xff8a3c, 0x7fd0ff];
  make(M.flowerGeo(), 1800, (b, x, z) => wild(x, z) && (b === 'hills' || b === 'forest'), () => flowers[Math.floor(rnd() * flowers.length)]);
  make(M.pebbleGeo(), 1500, (b, x, z) => wild(x, z), (b) => b === 'desert' ? 0xe2b07a : b === 'snow' ? 0xa9b4c8 : [0xb8b7cb, 0xcfcedd, 0x9a99b2][Math.floor(rnd() * 3)]);
}

export function killNode(node) {
  node.alive = false;
  node.obj.visible = false;
  removeCollider(node.col);
  if (['pine', 'snowpine', 'oak'].includes(node.type)) {
    node.stump = M.stump(); node.stump.position.set(node.x, node.y, node.z); node.stump.scale.setScalar(node.scale);
    world.natureGroup.add(node.stump);
  }
  node.respawnAt = game.state.clock + 120 + Math.random() * 60;
}

export function updateWorld(dt) {
  const t = game.time;
  // respawn nodes
  for (const n of world.nodes) {
    if (!n.alive && game.state.clock > n.respawnAt) {
      n.alive = true; n.hp = n.maxHp; n.obj.visible = true; n.obj.scale.setScalar(0.01);
      n.grow = 0;
      if (n.stump) { world.natureGroup.remove(n.stump); n.stump = null; }
      n.col = circle(n.x, n.z, NODE_TYPES[n.type].r * n.scale, { node: n });
    }
    if (n.alive && n.grow !== undefined) {
      n.grow = Math.min(1, n.grow + dt * 1.5);
      n.obj.scale.setScalar(Math.max(0.01, n.grow));
      if (n.grow >= 1) delete n.grow;
    }
    if (n.shake) {
      n.shake -= dt;
      n.obj.rotation.z = Math.sin(n.shake * 50) * 0.06 * Math.max(0, n.shake) * 4;
      if (n.shake <= 0) { n.shake = 0; n.obj.rotation.z = 0; }
    }
  }
  // water waves
  const p = world.water.geometry.attributes.position;
  const b = world.waterBase;
  for (let i = 0; i < p.count; i++) {
    const x = b[i * 3], z = b[i * 3 + 2];
    p.setY(i, Math.sin(x * 0.05 + t * 1.2) * 0.25 + Math.cos(z * 0.06 + t) * 0.25);
  }
  p.needsUpdate = true;
  world.water.geometry.computeVertexNormals();
  for (const c of world.clouds) {
    c.position.x += c.userData.speed * dt;
    if (c.position.x > 400) c.position.x = -400;
  }
}
