// Build mode, placed objects and their behaviour (farming, power, crypto, businesses).
import * as THREE from 'three';
import { game } from './game.js';
import * as M from './models.js';
import { BUILDS, CROPS, SEED_TIERS, ITEMS, MINE_RATE, TILE } from './config.js';
import { plotAt, isSidewalk } from './world.js';
import { aabb, removeCollider } from './physics.js';
import { canPay, pay, costText, addItem, takeItem, count, addXp, kEffect, kLevels, earn } from './state.js';
import { input, player } from './player.js';
import { sfx } from './audio.js';

export const builder = { active: false, type: 'soil', rot: 0, ghost: null, ghostKey: '', demolish: false, valid: false, target: null, helper: null };
const rt = new Map();     // build id -> { obj, col }
const occ = new Map();    // cell key -> build id
const ck = (ix, iz) => `${ix},${iz}`;
const raycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const BAKEABLE = new Set(['wall_wood', 'wall_stone', 'fence', 'floor_wood', 'path', 'tree', 'house', 'workbench', 'solar']);
export const power = { supply: 0, demand: 0, used: 0, pcsOn: 0, pcsTotal: 0, rate: 0 };

export function footprint(type, rot) {
  const [w, d] = BUILDS[type].size;
  return rot % 2 ? [d, w] : [w, d];
}
function cellsAt(x, z, w, d) {
  const ix0 = Math.round(x / TILE - w / 2), iz0 = Math.round(z / TILE - d / 2);
  const out = [];
  for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) out.push([ix0 + i, iz0 + j]);
  return { ix0, iz0, cells: out, cx: (ix0 + w / 2) * TILE, cz: (iz0 + d / 2) * TILE };
}

export const buildById = (id) => game.state.builds.find((b) => b.id === id);
export const isMine = (b) => b.plot === 'sidewalk' ? b.owner === 'me' : game.state.plots[b.plot]?.owner === 'me';

// ------------------------------------------------------------------ spawn / remove
export function spawnBuild(b) {
  const def = BUILDS[b.type];
  const obj = BAKEABLE.has(b.type) ? M.baked(`build|${b.type}`, () => M.buildModel(b.type)) : M.buildModel(b.type);
  if (b.type === 'house') obj.userData.windows = obj.userData.extras;
  obj.position.set(b.x, b.plot === 'sidewalk' ? 0.03 : 0.04, b.z);
  obj.rotation.y = (b.rot * Math.PI) / 2;
  game.scene.add(obj);
  const [w, d] = footprint(b.type, b.rot);
  const { cells } = cellsAt(b.x, b.z, w, d);
  for (const [i, j] of cells) occ.set(ck(i, j), b.id);
  let col = null;
  if (def.solid) {
    let hx = (w * TILE) / 2 - 0.1, hz = (d * TILE) / 2 - 0.1;
    if (def.thin) { if (b.rot % 2) hx = 0.22; else hz = 0.22; }
    if (b.type === 'lamp') { hx = hz = 0.2; }
    if (b.type === 'tree') { hx = hz = 0.4; }
    if (b.type === 'campfire') { hx = hz = 0.6; }
    col = aabb(b.x - hx, b.z - hz, b.x + hx, b.z + hz, { build: b.id, maxY: b.type === 'fence' ? 1.0 : b.type === 'floor_wood' ? 0 : undefined });
  }
  rt.set(b.id, { obj, col, stage: -1 });
  return obj;
}

function despawnBuild(b) {
  const r = rt.get(b.id);
  if (!r) return;
  game.scene.remove(r.obj);
  removeCollider(r.col);
  const [w, d] = footprint(b.type, b.rot);
  for (const [i, j] of cellsAt(b.x, b.z, w, d).cells) if (occ.get(ck(i, j)) === b.id) occ.delete(ck(i, j));
  rt.delete(b.id);
}

export function spawnAllBuilds() { for (const b of game.state.builds) spawnBuild(b); }

export function addBuildRecord(type, x, z, rot, plot, data = {}) {
  const s = game.state;
  const b = { id: s.nextId++, type, x, z, rot, plot, data };
  if (plot === 'sidewalk') b.owner = 'me';
  s.builds.push(b);
  spawnBuild(b);
  return b;
}

export function removeBuild(b) {
  despawnBuild(b);
  const s = game.state;
  s.builds = s.builds.filter((x) => x !== b);
}

// ------------------------------------------------------------------ placement
function checkPlacement(type, x, z, rot) {
  const def = BUILDS[type];
  const [w, d] = footprint(type, rot);
  const fp = cellsAt(x, z, w, d);
  if ((def.level || 1) > game.state.level) return { ...fp, ok: false, why: `Requires level ${def.level}` };
  let plot;
  for (const [i, j] of fp.cells) {
    const px = i * TILE + 1, pz = j * TILE + 1;
    const p = plotAt(px, pz);
    let here = p;
    if (!p) {
      if (def.sidewalk && isSidewalk(px, pz)) here = 'sidewalk';
      else return { ...fp, ok: false, why: def.sidewalk ? 'Must be on your plot or a sidewalk' : 'Must be on your plot' };
    } else if (game.state.plots[p].owner !== 'me') return { ...fp, ok: false, why: 'You do not own this plot' };
    if (plot && plot !== here) return { ...fp, ok: false, why: 'Must fit inside one plot' };
    plot = here;
    if (occ.has(ck(i, j))) return { ...fp, ok: false, why: 'Space occupied' };
  }
  if (plot === 'sidewalk' && game.state.builds.filter((b) => b.plot === 'sidewalk').length >= 3) return { ...fp, ok: false, why: 'Max 3 walkway businesses' };
  if (!canPay(def.cost)) return { ...fp, plot, ok: false, why: `Need ${costText(def.cost)}` };
  return { ...fp, plot, ok: true };
}

export function tryPlace() {
  const t = builder.target;
  if (!t) return;
  if (!t.ok) { game.ui.toast(t.why, 'bad'); sfx('error'); return; }
  const def = BUILDS[builder.type];
  pay(def.cost);
  const b = addBuildRecord(builder.type, t.cx, t.cz, builder.rot, t.plot, initialData(builder.type));
  game.state.stats.built++;
  addXp(def.cost.money ? 8 : 2);
  game.events.emit('build', b.type);
  sfx('place');
  builder.ghostKey = '';
}

function initialData(type) {
  if (type === 'stand') return { stock: 0, sales: 0 };
  if (type === 'coop') return { last: game.state.clock };
  return {};
}

export function setBuildMode(on, type) {
  builder.active = on;
  builder.demolish = false;
  if (type) builder.type = type;
  if (!on && builder.ghost) { game.scene.remove(builder.ghost); builder.ghost = null; builder.ghostKey = ''; }
  if (!on) clearHelper();
  game.events.emit('buildMode', on);
}
export function setDemolish(on) {
  builder.demolish = on;
  if (on && builder.ghost) { game.scene.remove(builder.ghost); builder.ghost = null; builder.ghostKey = ''; }
  if (!on) clearHelper();
  game.events.emit('buildMode', builder.active);
}
function clearHelper() { if (builder.helper) { game.scene.remove(builder.helper); builder.helper = null; } }

function makeGhost(type, rot, ok) {
  const g = M.buildModel(type);
  const m = new THREE.MeshBasicMaterial({ color: ok ? 0x5dff8a : 0xff5d5d, transparent: true, opacity: 0.45, depthWrite: false });
  g.traverse((o) => { if (o.isMesh) { o.material = m; o.castShadow = false; } });
  g.rotation.y = (rot * Math.PI) / 2;
  return g;
}

function mouseGround() {
  raycaster.setFromCamera(input.ndc, game.camera);
  const p = new THREE.Vector3();
  return raycaster.ray.intersectPlane(groundPlane, p) ? p : null;
}

export function demolishTarget() {
  const p = mouseGround();
  if (!p) return null;
  const id = occ.get(ck(Math.floor(p.x / TILE), Math.floor(p.z / TILE)));
  const b = id && buildById(id);
  return b && isMine(b) ? b : null;
}

export function tryDemolish() {
  const b = demolishTarget();
  if (!b) return;
  const def = BUILDS[b.type];
  for (const [k, n] of Object.entries(def.cost)) {
    const back = Math.floor(n * 0.5);
    if (!back) continue;
    if (k === 'money') earn(back); else addItem(k, back, true);
  }
  if (b.type === 'stand' && b.data.stock) addItem('lemonade', b.data.stock, true);
  removeBuild(b);
  sfx('remove');
  game.ui.toast(`Removed ${def.name} (50% refunded)`);
}

function updateBuilder() {
  if (!builder.active) return;
  if (builder.demolish) {
    const b = demolishTarget();
    clearHelper();
    if (b) {
      builder.helper = new THREE.BoxHelper(rt.get(b.id).obj, 0xff4444);
      game.scene.add(builder.helper);
    }
    return;
  }
  const p = mouseGround();
  if (!p) return;
  const t = checkPlacement(builder.type, p.x, p.z, builder.rot);
  builder.target = t;
  const key = `${builder.type}|${builder.rot}|${t.ok}`;
  if (key !== builder.ghostKey) {
    if (builder.ghost) game.scene.remove(builder.ghost);
    builder.ghost = makeGhost(builder.type, builder.rot, t.ok);
    builder.ghostKey = key;
    game.scene.add(builder.ghost);
  }
  builder.ghost.position.set(t.cx, 0.06, t.cz);
  game.ui.setBuildHint(t.ok ? `${BUILDS[builder.type].name} — click to place (R rotate)` : t.why);
}

// ------------------------------------------------------------------ farming
export function cropStage(b) {
  const d = b.data;
  if (!d.crop) return -1;
  return Math.min(1, (game.state.clock - d.t0) / d.grow);
}

export function plant(b, seedKey) {
  const seed = ITEMS[seedKey]?.seed;
  if (!seed || !takeItem(seedKey)) return;
  const crop = CROPS[seed.crop];
  const speed = SEED_TIERS[seed.tier].speed * Math.max(0.4, 1 - kEffect('farming') * 0.8);
  b.data = { crop: seed.crop, tier: seed.tier, t0: game.state.clock, grow: crop.grow * speed };
  game.state.usage.water += 1;
  game.state.stats.planted++;
  game.events.emit('plant', seed.crop);
  rt.get(b.id).stage = -2;
  sfx('plant');
  addXp(2);
}

export function harvest(b) {
  const d = b.data;
  const crop = CROPS[d.crop];
  const n = Math.max(1, Math.round(crop.yield * SEED_TIERS[d.tier].yield * (1 + kEffect('farming'))));
  addItem(d.crop, n);
  // seeds back
  if (Math.random() < 0.75) addItem(`seed_${d.crop}_${d.tier}`, 1);
  if (d.tier < 4 && Math.random() < 0.08) { addItem(`seed_${d.crop}_${d.tier + 1}`, 1); game.ui.toast(`Lucky! Found a ${SEED_TIERS[d.tier + 1].name} seed`, 'good'); }
  game.state.stats.harvested++;
  game.events.emit('harvest', d.crop, n);
  addXp(5 * d.tier + crop.grow / 20);
  b.data = {};
  rt.get(b.id).stage = -2;
  sfx('harvest');
}

// ------------------------------------------------------------------ interaction
export function interactFor(b) {
  if (!isMine(b)) return null;
  const def = BUILDS[b.type];
  const d = b.data;
  switch (b.type) {
    case 'soil': {
      const st = cropStage(b);
      if (st < 0) return { label: 'Plant a seed', fn: () => game.ui.openSeedPicker(b) };
      if (st < 1) return { label: `${SEED_TIERS[d.tier].name} ${CROPS[d.crop].name} — ${Math.floor(st * 100)}% grown` };
      return { label: `Harvest ${CROPS[d.crop].name}`, fn: () => harvest(b) };
    }
    case 'stand': {
      const have = count('lemonade');
      return { label: `Lemonade Stand — ${d.stock} in stock${have ? ` · Stock ${have} 🧃` : ' · craft lemonade from lemons'}`, fn: have ? () => { takeItem('lemonade', have); d.stock += have; sfx('place'); } : null };
    }
    case 'coop': {
      const eggs = coopEggs(b);
      return { label: eggs ? `Collect ${eggs} eggs` : 'Chickens are busy laying…', fn: eggs ? () => collectCoop(b) : null };
    }
    case 'workbench': return { label: 'Use Workbench (craft)', fn: () => game.ui.openApp('craft') };
    case 'house': return game.isNight() ? { label: 'Sleep until morning', fn: () => game.sleep() } : { label: 'Your house (sleep here at night)' };
    case 'pc': case 'rig': return { label: `${def.name} — ${b._on ? 'mining ⛏️' : 'NO POWER'}`, fn: () => game.ui.openApp('crypto') };
    case 'generator': case 'solar': return { label: `${def.name} — power ${power.used}/${power.supply}`, fn: () => game.ui.openApp('crypto') };
    case 'campfire': return { label: 'Campfire — stand close to heal' };
    default: return null;
  }
}

function coopEggs(b) { return Math.min(8, Math.floor((game.state.clock - b.data.last) / 45)); }
function collectCoop(b) {
  const n = coopEggs(b);
  if (!n) return;
  addItem('egg', n);
  if (Math.random() < 0.6) addItem('feather', 1 + Math.floor(n / 3));
  b.data.last = game.state.clock;
  game.state.stats.harvested++;
  game.events.emit('harvest', 'egg', n);
  addXp(n * 2);
  sfx('harvest');
}

export function standSale(b) {
  if (!b.data.stock) return false;
  b.data.stock--;
  b.data.sales = (b.data.sales || 0) + 1;
  const price = Math.round(12 * (1 + kEffect('business')));
  earn(price, true);
  game.events.emit('stand_sale', price);
  game.ui.floatText(`+$${price}`, b.x, 3, b.z, '#7dff8a');
  addXp(2);
  return true;
}

export function nearestBuildInteraction(pos) {
  let best = null, bd = 1e9;
  for (const b of game.state.builds) {
    const [w, d] = footprint(b.type, b.rot);
    const reach = Math.max(w, d) * TILE * 0.5 + 1.4;
    const dist = Math.hypot(b.x - pos.x, b.z - pos.z);
    if (dist < reach && dist - reach < bd) {
      const it = interactFor(b);
      if (it) { best = it; bd = dist - reach; }
    }
  }
  return best;
}

export function nearType(type, pos, r) {
  return game.state.builds.some((b) => b.type === type && isMine(b) && Math.hypot(b.x - pos.x, b.z - pos.z) < r);
}

// ------------------------------------------------------------------ per-frame update
export function updateBuilds(dt, gdt) {
  updateBuilder();
  const s = game.state;
  const night = game.isNight();
  // power grid
  let supply = 0, genSupply = 0;
  const engBonus = Math.floor(kLevels('engineering'));
  for (const b of s.builds) {
    if (!isMine(b)) continue;
    if (b.type === 'generator') { const p = BUILDS.generator.power + engBonus; supply += p; genSupply += p; }
    if (b.type === 'solar' && !night) supply += BUILDS.solar.power;
  }
  let used = 0, on = 0, total = 0, rate = 0;
  const solarSupply = supply - genSupply;
  for (const b of s.builds) {
    if ((b.type !== 'pc' && b.type !== 'rig') || !isMine(b)) continue;
    total++;
    const def = BUILDS[b.type];
    b._on = used + def.draw <= supply;
    if (b._on) { used += def.draw; on++; rate += def.rate; }
  }
  Object.assign(power, { supply, demand: total, used, pcsOn: on, pcsTotal: total, rate });
  const mined = rate * MINE_RATE * (1 + kEffect('engineering')) * gdt;
  if (mined > 0) { s.plc += mined; s.stats.mined += mined; }
  const billable = Math.max(0, used - solarSupply);
  s.usage.power += (billable * gdt) / 300;   // power-days

  const t = game.time;
  for (const b of s.builds) {
    const r = rt.get(b.id); if (!r) continue;
    const u = r.obj.userData;
    switch (b.type) {
      case 'soil': {
        const st = cropStage(b);
        const bucket = st < 0 ? -1 : st >= 1 ? 3 : st >= 0.66 ? 2 : st >= 0.33 ? 1 : 0;
        if (bucket !== r.stage) {
          r.stage = bucket;
          u.crop.clear();
          if (bucket >= 0) u.crop.add(M.cropModel(b.data.crop, bucket === 3 ? 1 : bucket === 2 ? 0.7 : bucket === 1 ? 0.4 : 0.1, CROPS[b.data.crop].color));
          if (bucket === 3 && b.data.tier > 1) {
            const tc = new THREE.Color(SEED_TIERS[b.data.tier].color).getHex();
            const glow = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), new THREE.MeshStandardMaterial({ color: tc, emissive: tc, emissiveIntensity: 1.2, flatShading: true }));
            glow.position.y = 1.3; glow.scale.y = 1.6;
            glow.name = 'glow'; u.crop.add(glow);
          }
        }
        const glow = u.crop.getObjectByName('glow');
        if (glow) { glow.rotation.y = t * 2; glow.position.y = 1.3 + Math.sin(t * 3) * 0.1; }
        break;
      }
      case 'coop':
        u.eggs.visible = coopEggs(b) > 0;
        u.chickens.forEach((c, i) => { c.position.y = Math.max(0, Math.sin(t * 6 + i * 2) * 0.08); c.rotation.y += Math.sin(t + i) * dt; });
        break;
      case 'stand':
        u.jugs.forEach((j, i) => { j.visible = b.data.stock > i; });
        break;
      case 'pc':
        u.screen.material.emissiveIntensity = b._on ? 0.8 + Math.sin(t * 8) * 0.2 : 0;
        break;
      case 'rig':
        u.fans.forEach((f, i) => { if (b._on) f.rotation.z = t * 15 + i; }); u.fanMat.emissiveIntensity = b._on ? 1 : 0.05;
        break;
      case 'generator':
        u.light.material.emissiveIntensity = isMine(b) ? 1.5 : 0;
        r.obj.position.y = 0.04 + (isMine(b) ? Math.sin(t * 40) * 0.008 : 0);
        break;
      case 'lamp':
        u.light.material.emissiveIntensity = night ? 2 : 0;
        break;
      case 'house':
        u.windows.forEach((w) => { w.material.emissiveIntensity = night ? 0.9 : 0; });
        break;
      case 'campfire':
        u.flames.forEach((f, i) => { f.scale.y = 0.8 + Math.sin(t * 12 + i * 1.7) * 0.25; });
        if (isMine(b) && Math.hypot(player.pos.x - b.x, player.pos.z - b.z) < 4) player.hp += dt * 6;
        break;
    }
  }
}
