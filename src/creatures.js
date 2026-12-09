// Animals (day), monsters (night), city pedestrians, the Mayor, combat & gathering.
import * as THREE from 'three';
import { game } from './game.js';
import * as M from './models.js';
import { heightAt, plotAt, plotCenter, WATER_Y, world, killNode, NODE_TYPES, biomeAt } from './world.js';
import { circle, resolve } from './physics.js';
import { player, playerDamage, hurtPlayer, facingDir } from './player.js';
import { addItem, addXp, earn, has, kEffect } from './state.js';
import { standSale } from './builds.js';
import { CROPS, CELL, GRID } from './config.js';
import { sfx } from './audio.js';

export const creatures = { animals: [], monsters: [], peds: [], particles: [], mayor: null };

const ANIMALS = {
  sheep:   { make: M.sheep, hp: 20, speed: 2.2, loot: { meat: 1, wool: 2 }, xp: 6, r: 0.6 },
  cow:     { make: M.cow, hp: 30, speed: 2.0, loot: { meat: 3 }, xp: 8, r: 0.8 },
  chicken: { make: M.chicken, hp: 8, speed: 2.8, loot: { meat: 1, feather: 2, egg: 1 }, xp: 4, r: 0.35 },
};
const MONSTERS = {
  slime:  { make: () => M.slime(), hp: 30, speed: 3.2, dmg: 8, loot: { goo: [1, 2] }, cash: [5, 15], xp: 12, r: 0.6 },
  walker: { make: () => M.gloomWalker(), hp: 65, speed: 4.3, dmg: 14, loot: { bone: [1, 2], goo: [0, 1] }, cash: [15, 35], xp: 25, r: 0.45, crystal: 0.12 },
};

const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));

// ------------------------------------------------------------------ particles
const pGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
export function burst(x, y, z, color, n = 8, speed = 4) {
  const m = M.mat(color);
  for (let i = 0; i < n; i++) {
    const p = new THREE.Mesh(pGeo, m);
    p.position.set(x, y, z);
    p.userData.v = new THREE.Vector3(rand(-1, 1) * speed, rand(2, 5), rand(-1, 1) * speed);
    p.userData.life = rand(0.5, 0.9);
    game.scene.add(p);
    creatures.particles.push(p);
  }
}
function updateParticles(dt) {
  creatures.particles = creatures.particles.filter((p) => {
    p.userData.life -= dt;
    p.userData.v.y -= 15 * dt;
    p.position.addScaledVector(p.userData.v, dt);
    p.rotation.x += dt * 8; p.rotation.y += dt * 6;
    p.scale.setScalar(Math.max(0.01, p.userData.life * 1.4));
    if (p.userData.life <= 0) { game.scene.remove(p); return false; }
    return true;
  });
}

// ------------------------------------------------------------------ setup
export function initCreatures(scene) {
  // Mayor Bloom at the plaza
  const mayor = M.humanoid({ shirt: 0x7b4fd1, pants: 0x2d2d3a, hair: 0xdedede, hat: 0x2d2d3a });
  mayor.position.set(4.5, 0.04, -4.5);
  mayor.rotation.y = -Math.PI / 4;
  scene.add(mayor);
  circle(4.5, -4.5, 0.5);
  creatures.mayor = { obj: mayor, x: 4.5, z: -4.5 };
  // floating "!" marker over the mayor
  const mark = M.box(0.25, 0.7, 0.25, M.PAL.yellow, 0, 3.1, 0, { emissive: 0xffc800, emissiveIntensity: 0.8 });
  mark.add(M.box(0.25, 0.25, 0.25, M.PAL.yellow, 0, -0.65, 0, { emissive: 0xffc800, emissiveIntensity: 0.8 }));
  mayor.add(mark); creatures.mayor.mark = mark;

  // pedestrians walk around blocks on the sidewalks
  const shirts = [0xe0533f, 0x4a90d9, 0x9cc95a, 0xf7d24a, 0xb56cff, 0x2bb7a5, 0xf28a3c, 0xffffff];
  for (let i = 0; i < 12; i++) {
    const h = M.humanoid({ shirt: shirts[i % shirts.length], pants: [0x3b4a6b, 0x5a4636, 0x2d2d3a][i % 3], hair: [0x5a3a22, 0x222222, 0xd9b26b, 0xa0522d][i % 4], skin: [0xf1c29b, 0xc68a5a, 0x8d5a3b, 0xffdbc0][i % 4] });
    scene.add(h);
    const ped = { obj: h, ring: randomRing(), corner: randi(0, 3), dir: Math.random() < 0.5 ? 1 : -1, t: 0, buyCd: rand(0, 5), phase: 0, speed: rand(1.6, 2.4) };
    const c = ringCorner(ped.ring, ped.corner);
    h.position.set(c.x, 0.03, c.z);
    creatures.peds.push(ped);
  }
}

function randomRing() {
  let id;
  do { id = `${randi(0, GRID - 1)},${randi(0, GRID - 1)}`; } while (id === '2,2' && Math.random() < 0.7);
  return id;
}
function ringCorner(ring, k) {
  const { x, z } = plotCenter(ring);
  const o = 11;
  return [{ x: x - o, z: z - o }, { x: x + o, z: z - o }, { x: x + o, z: z + o }, { x: x - o, z: z + o }][((k % 4) + 4) % 4];
}

function spawnAnimal() {
  for (let tries = 0; tries < 20; tries++) {
    const a = Math.random() * Math.PI * 2, r = rand(95, 230);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.max(Math.abs(x), Math.abs(z)) < 96) continue;
    const h = heightAt(x, z);
    if (h < WATER_Y + 0.5) continue;
    const bio = biomeAt(x, z);
    const kind = bio === 'desert' ? 'chicken' : bio === 'snow' ? 'sheep' : ['sheep', 'cow', 'chicken'][randi(0, 2)];
    const T = ANIMALS[kind];
    const obj = T.make();
    obj.position.set(x, h, z);
    game.scene.add(obj);
    creatures.animals.push({ kind, obj, pos: obj.position, hp: T.hp, maxHp: T.hp, dir: Math.random() * 6.28, timer: rand(1, 4), flee: 0, T, isAnimal: true });
    return;
  }
}

function spawnMonster() {
  for (let tries = 0; tries < 20; tries++) {
    const a = Math.random() * Math.PI * 2, r = rand(28, 60);
    const x = player.pos.x + Math.cos(a) * r, z = player.pos.z + Math.sin(a) * r;
    if (plotAt(x, z)) continue;                 // never spawn on plots
    if (Math.hypot(x, z) > 270) continue;
    const h = heightAt(x, z);
    if (h < WATER_Y + 0.3) continue;
    const kind = game.state.day >= 3 && Math.random() < 0.35 ? 'walker' : 'slime';
    const T = MONSTERS[kind];
    const obj = T.make();
    obj.position.set(x, h, z);
    obj.scale.multiplyScalar(0.01);
    game.scene.add(obj);
    creatures.monsters.push({ kind, obj, pos: obj.position, hp: T.hp, maxHp: T.hp, dir: Math.random() * 6.28, timer: 0, attackCd: 1, T, spawnT: 0, baseScale: kind === 'walker' ? 1.1 : 1 });
    return;
  }
}

function removeCreature(list, c) {
  game.scene.remove(c.obj);
  const i = list.indexOf(c); if (i >= 0) list.splice(i, 1);
}

function securityBlocks(x, z) {
  const p = plotAt(x, z);
  return p && game.state.plots[p]?.security;
}

// ------------------------------------------------------------------ update
export function updateCreatures(dt) {
  const night = game.isNight();
  updateParticles(dt);
  if (creatures.mayor) {
    creatures.mayor.mark.visible = game.state.quests.story === 0;
    creatures.mayor.mark.rotation.y += dt * 2;
    creatures.mayor.obj.rotation.y = Math.atan2(player.pos.x - 4.5, player.pos.z + 4.5);
  }

  // animals
  if (creatures.animals.length < 26 && Math.random() < dt * 0.5) spawnAnimal();
  for (const a of [...creatures.animals]) {
    a.timer -= dt;
    if (a.timer <= 0) { a.dir = Math.random() * Math.PI * 2; a.timer = rand(2, 6); a.moving = Math.random() < 0.6; }
    let speed = a.moving ? a.T.speed * 0.5 : 0;
    if (a.flee > 0) {
      a.flee -= dt; speed = a.T.speed * 2.2;
      a.dir = Math.atan2(a.pos.x - player.pos.x, a.pos.z - player.pos.z);
    }
    moveCreature(a, speed, dt, false);
    a.obj.position.y = heightAt(a.pos.x, a.pos.z) + (speed ? Math.abs(Math.sin(game.time * 10)) * 0.08 : 0);
    if (Math.hypot(a.pos.x - player.pos.x, a.pos.z - player.pos.z) > 320) removeCreature(creatures.animals, a);
  }

  // monsters
  const cap = 6 + Math.min(10, game.state.day);
  if (night && creatures.monsters.length < cap && Math.random() < dt * 0.6) spawnMonster();
  for (const m of [...creatures.monsters]) {
    m.spawnT = Math.min(1, m.spawnT + dt * 2);
    const s = m.spawnT * m.baseScale;
    if (!night) { // burn away at dawn
      m.hp -= dt * 30;
      if (Math.random() < dt * 8) burst(m.pos.x, m.pos.y + 1, m.pos.z, 0xffa040, 2, 2);
      if (m.hp <= 0) { burst(m.pos.x, m.pos.y + 0.8, m.pos.z, 0x555555, 10); removeCreature(creatures.monsters, m); continue; }
    }
    const dx = player.pos.x - m.pos.x, dz = player.pos.z - m.pos.z;
    const dist = Math.hypot(dx, dz);
    let speed = 0;
    if (dist < 26 && !player.dead) { m.dir = Math.atan2(dx, dz); speed = m.T.speed; }
    else { m.timer -= dt; if (m.timer <= 0) { m.dir = Math.random() * 6.28; m.timer = rand(2, 5); } speed = m.T.speed * 0.35; }
    if (dist > 1.3) moveCreature(m, speed, dt, true);
    m.attackCd -= dt;
    if (dist < 1.6 && m.attackCd <= 0 && !player.dead && Math.abs(player.pos.y - m.pos.y) < 2) {
      m.attackCd = 1.1;
      hurtPlayer(m.T.dmg);
      sfx('hurt');
      m.lunge = 0.2;
    }
    const gy = heightAt(m.pos.x, m.pos.z);
    if (m.kind === 'slime') {
      const hop = Math.abs(Math.sin(game.time * 6 + m.dir));
      m.obj.position.y = Math.max(gy, plotAt(m.pos.x, m.pos.z) ? 0.04 : gy) + hop * 0.6;
      m.obj.scale.set(s * (1 + (1 - hop) * 0.2), s * (0.8 + hop * 0.3), s * (1 + (1 - hop) * 0.2));
    } else {
      m.obj.position.y = gy;
      m.obj.scale.setScalar(s);
      m.phase = (m.phase || 0) + dt * speed * 1.8;
      M.animateWalk(m.obj, m.phase, speed ? 1 : 0, m.lunge > 0 ? 1.5 : 0);
      if (m.lunge > 0) m.lunge -= dt;
    }
    if (dist > 120) removeCreature(creatures.monsters, m);
  }

  // pedestrians
  for (const p of creatures.peds) {
    const target = ringCorner(p.ring, p.corner + p.dir);
    const dx = target.x - p.obj.position.x, dz = target.z - p.obj.position.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.3) {
      p.corner += p.dir;
      if (Math.random() < 0.25) { // hop to the neighbouring block's ring
        const [i, j] = p.ring.split(',').map(Number);
        const ni = Math.max(0, Math.min(GRID - 1, i + randi(-1, 1))), nj = Math.max(0, Math.min(GRID - 1, j + randi(-1, 1)));
        const c = ringCorner(p.ring, p.corner);
        p.ring = `${ni},${nj}`;
        // pick the corner of the new ring nearest to where we stand
        let best = 0, bd = 1e9;
        for (let k = 0; k < 4; k++) { const q = ringCorner(p.ring, k); const dd = Math.hypot(q.x - c.x, q.z - c.z); if (dd < bd) { bd = dd; best = k; } }
        p.corner = best - p.dir; // so that the next target is the nearest corner
      }
    } else {
      const sp = p.speed * dt;
      p.obj.position.x += (dx / d) * Math.min(sp, d);
      p.obj.position.z += (dz / d) * Math.min(sp, d);
      p.obj.rotation.y = Math.atan2(dx, dz);
      p.phase += dt * p.speed * 2.2;
      M.animateWalk(p.obj, p.phase, 0.8);
    }
    p.buyCd -= dt;
    if (p.buyCd <= 0) {
      for (const b of game.state.builds) {
        if (b.type !== 'stand' || !b.data.stock) continue;
        if (Math.hypot(b.x - p.obj.position.x, b.z - p.obj.position.z) < 4.5) {
          if (Math.random() < 0.55 + kEffect('business')) standSale(b);
          p.buyCd = rand(15, 30);
          break;
        }
      }
      if (p.buyCd <= 0) p.buyCd = 0.5;
    }
  }
}

function moveCreature(c, speed, dt, isMonster) {
  if (!speed) return;
  const nx = c.pos.x + Math.sin(c.dir) * speed * dt, nz = c.pos.z + Math.cos(c.dir) * speed * dt;
  const h = heightAt(nx, nz);
  if (h < WATER_Y + 0.2) { c.dir += Math.PI; return; }
  if (isMonster && securityBlocks(nx, nz)) { c.dir += rand(1, 2); return; }
  if (!isMonster && Math.max(Math.abs(nx), Math.abs(nz)) < 90) { c.dir += Math.PI; return; } // animals stay out of town
  c.pos.x = nx; c.pos.z = nz;
  const tmp = { x: c.pos.x, z: c.pos.z, y: c.pos.y };
  resolve(tmp, c.T.r);
  c.pos.x = tmp.x; c.pos.z = tmp.z;
  c.obj.rotation.y = c.dir;
}

export function clearMonstersNear(x, z, r) {
  for (const m of [...creatures.monsters]) if (Math.hypot(m.pos.x - x, m.pos.z - z) < r) removeCreature(creatures.monsters, m);
}

// ------------------------------------------------------------------ attacking / gathering
export function playerAttack() {
  if (player.attackCd > 0 || player.dead) return;
  player.attackCd = 0.42;
  player.swing = 1;
  sfx('swing');
  const f = facingDir();
  const px = player.pos.x, pz = player.pos.z;
  let best = null, bs = 1e9;
  const consider = (obj, x, z, r) => {
    const dx = x - px, dz = z - pz;
    const d = Math.hypot(dx, dz) - r;
    if (d > 2.2) return;
    const dot = d < 0.6 ? 1 : (dx * f.x + dz * f.z) / Math.max(0.01, Math.hypot(dx, dz));
    if (dot < 0.25) return;
    const score = d - dot;
    if (score < bs) { bs = score; best = obj; }
  };
  for (const m of creatures.monsters) consider(m, m.pos.x, m.pos.z, m.T.r);
  for (const a of creatures.animals) consider(a, a.pos.x, a.pos.z, a.T.r);
  for (const n of world.nodes) if (n.alive && Math.abs(n.x - px) < 6 && Math.abs(n.z - pz) < 6) consider(n, n.x, n.z, NODE_TYPES[n.type].r * n.scale);
  if (!best) return;
  if (best.T) hitCreature(best);
  else hitNode(best);
}

function hitCreature(c) {
  const dmg = playerDamage();
  c.hp -= dmg;
  sfx('hit');
  game.ui.floatText(`-${dmg}`, c.pos.x, c.pos.y + 2.2, c.pos.z, '#ffdd55');
  burst(c.pos.x, c.pos.y + 0.8, c.pos.z, c.isAnimal ? 0xffffff : c.kind === 'slime' ? 0x6fd46a : 0x6b4fa0, 5, 3);
  // knockback
  const a = Math.atan2(c.pos.x - player.pos.x, c.pos.z - player.pos.z);
  c.pos.x += Math.sin(a) * 0.8; c.pos.z += Math.cos(a) * 0.8;
  if (c.isAnimal) c.flee = 4;
  if (c.hp > 0) return;
  // dead!
  const list = c.isAnimal ? creatures.animals : creatures.monsters;
  removeCreature(list, c);
  burst(c.pos.x, c.pos.y + 0.8, c.pos.z, c.isAnimal ? 0xf7f3ea : 0x6fd46a, 14, 5);
  for (const [item, n] of Object.entries(c.T.loot)) {
    const k = Array.isArray(n) ? randi(n[0], n[1]) : n;
    if (k > 0) addItem(item, k);
  }
  if (c.T.cash) { const cash = randi(...c.T.cash); earn(cash); game.ui.floatText(`+$${cash}`, c.pos.x, c.pos.y + 2.6, c.pos.z, '#7dff8a'); }
  if (c.T.crystal && Math.random() < c.T.crystal) addItem('crystal', 1);
  game.state.stats.kills++;
  game.events.emit('kill', c.isAnimal ? 'animal' : 'monster', c.kind);
  addXp(c.T.xp);
}

function hitNode(n) {
  const T = NODE_TYPES[n.type];
  if (T.tool && !has(T.tool)) { game.ui.toast('You need a Stone Pickaxe (craft at a Workbench)', 'bad'); sfx('error'); return; }
  const woody = T.item === 'wood';
  n.hp -= woody && has('iron_axe') ? 2 : 1;
  n.shake = 0.25;
  sfx(woody ? 'chop' : 'mine');
  burst(n.x, n.y + 1, n.z, woody ? M.PAL.trunk : T.item === 'crystal' ? 0x7fe3ff : M.PAL.rock, 4, 2.5);
  if (n.hp > 0) return;
  let item = T.item, amount;
  if (item === 'seed') {
    const crops = Object.keys(CROPS).filter((k) => (CROPS[k].level || 1) <= game.state.level + 1);
    item = `seed_${crops[randi(0, crops.length - 1)]}_1`;
    amount = 1;
  } else {
    amount = Math.max(1, Math.round(T.yield * n.scale * (1 + kEffect('gathering'))));
    if (woody && has('iron_axe')) amount += 1;
  }
  addItem(item, amount);
  game.state.stats.gathered += amount;
  game.events.emit('gather', item, amount);
  addXp(T.item === 'crystal' ? 12 : T.item === 'metal' ? 6 : 2);
  burst(n.x, n.y + 1.2, n.z, woody ? M.PAL.pine[1] : M.PAL.rock, 12, 4);
  killNode(n);
}

export function nearMayor(pos) {
  const m = creatures.mayor;
  return m && Math.hypot(pos.x - m.x, pos.z - m.z) < 2.8;
}
