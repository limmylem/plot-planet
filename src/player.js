// Player character, third-person camera and keyboard/mouse controls.
import * as THREE from 'three';
import { game } from './game.js';
import * as M from './models.js';
import { heightAt, WATER_Y, plotAt } from './world.js';
import { resolve } from './physics.js';
import { has, kEffect, boostActive } from './state.js';
import { ITEMS } from './config.js';

export const input = { keys: new Set(), mouse: new THREE.Vector2(), ndc: new THREE.Vector2(), rmb: false, lastX: 0, lastY: 0, typing: false };

export const player = {
  pos: new THREE.Vector3(),
  vel: new THREE.Vector3(),
  facing: 0,
  onGround: true,
  hp: 100,
  model: null,
  walkPhase: 0,
  swing: 0,
  attackCd: 0,
  hurtT: 0,
  lastHurt: -99,
  camYaw: -Math.PI / 2 + 0.35, // camera behind the player, looking toward the plaza
  camPitch: 0.42,
  camDist: 11,
  toolKey: null,
  dead: false,
};

export function maxHp() { return Math.round(100 + kEffect('combat') * 100); }

export function initPlayer(scene) {
  const s = game.state;
  player.model = M.humanoid({ shirt: 0xf28a3c, pants: 0x3b5a8b, hair: 0x6b3e1f, shoes: 0x5a3a26, backpack: 0x8a5a3a });
  scene.add(player.model);
  player.pos.set(s.player.x, 0, s.player.z);
  player.pos.y = heightAt(player.pos.x, player.pos.z);
  player.hp = Math.min(s.player.hp ?? 100, maxHp());
  refreshTool();
  game.events.on('inv', refreshTool);

  const canvas = game.renderer.domElement;
  window.addEventListener('keydown', (e) => {
    if (input.typing || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    input.keys.add(e.code);
    game.events.emit('key', e.code, e);
  });
  window.addEventListener('keyup', (e) => input.keys.delete(e.code));
  window.addEventListener('blur', () => input.keys.clear());
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button === 2 || (e.button === 0 && e.altKey)) { input.rmb = true; input.lastX = e.clientX; input.lastY = e.clientY; canvas.setPointerCapture(e.pointerId); }
    else if (e.button === 0) game.events.emit('click', e);
  });
  window.addEventListener('pointerup', (e) => { if (e.button === 2 || e.button === 0) input.rmb = false; });
  window.addEventListener('pointermove', (e) => {
    input.mouse.set(e.clientX, e.clientY);
    input.ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    if (input.rmb) {
      player.camYaw -= (e.clientX - input.lastX) * 0.006;
      player.camPitch = THREE.MathUtils.clamp(player.camPitch + (e.clientY - input.lastY) * 0.004, 0.08, 1.25);
      input.lastX = e.clientX; input.lastY = e.clientY;
    }
  });
  canvas.addEventListener('wheel', (e) => {
    player.camDist = THREE.MathUtils.clamp(player.camDist + Math.sign(e.deltaY) * 1.2, 4, 30);
  }, { passive: true });
}

export function refreshTool() {
  const key = has('iron_sword') ? 'iron_sword' : has('wood_sword') ? 'wood_sword' : has('iron_axe') ? 'iron_axe' : has('stone_pickaxe') ? 'pickaxe' : 'axe';
  if (key === player.toolKey) return;
  player.toolKey = key;
  const hand = player.model.userData.hand;
  hand.clear();
  hand.add(M.toolModel(key));
}

export function playerDamage() {
  let d = 10;
  for (const k of ['wood_sword', 'iron_sword']) if (has(k)) d = Math.max(d, ITEMS[k].dmg);
  d *= 1 + kEffect('combat');
  if (boostActive('str')) d *= 1.5;
  return Math.round(d);
}

export function hurtPlayer(n) {
  if (player.dead) return;
  player.hp -= n;
  player.lastHurt = game.time;
  player.hurtT = 0.25;
  game.events.emit('hurt', n);
  if (player.hp <= 0) game.events.emit('death');
}

const tmpV = new THREE.Vector3();
export function updatePlayer(dt) {
  const k = input.keys;
  const busy = game.uiBlocking;
  // camera rotation via keyboard too
  if (!busy) {
    if (k.has('KeyQ')) player.camYaw += dt * 2;
    if (k.has('KeyZ')) player.camYaw -= dt * 2;
  }
  let fx = 0, fz = 0;
  if (!busy && !player.dead) {
    if (k.has('KeyW') || k.has('ArrowUp')) fz -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) fz += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) fx -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) fx += 1;
  }
  const moving = fx || fz;
  const sprint = k.has('ShiftLeft') || k.has('ShiftRight');
  const speed = sprint ? 10 : 6;
  if (moving) {
    const len = Math.hypot(fx, fz); fx /= len; fz /= len;
    // camera-relative: camYaw points from target to camera
    const yaw = player.camYaw;
    const dx = fx * Math.cos(yaw) + fz * Math.sin(yaw);
    const dz = -fx * Math.sin(yaw) + fz * Math.cos(yaw);
    player.vel.x = dx * speed; player.vel.z = dz * speed;
    const target = Math.atan2(dx, dz);
    let diff = target - player.facing;
    while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2;
    player.facing += diff * Math.min(1, dt * 12);
  } else { player.vel.x *= 0.7; player.vel.z *= 0.7; }

  if (k.has('Space') && player.onGround && !busy) { player.vel.y = 8; player.onGround = false; }
  player.vel.y -= 24 * dt;

  const old = tmpV.copy(player.pos);
  player.pos.x += player.vel.x * dt;
  player.pos.z += player.vel.z * dt;
  player.pos.y += player.vel.y * dt;
  resolve(player.pos, 0.4);
  // block deep water & world edge
  const gh = heightAt(player.pos.x, player.pos.z);
  if (gh < WATER_Y - 0.6 || Math.hypot(player.pos.x, player.pos.z) > 300) { player.pos.x = old.x; player.pos.z = old.z; }
  // steep climb limit
  const ground = heightAt(player.pos.x, player.pos.z);
  if (ground - old.y > 1.2 && player.onGround) { player.pos.x = old.x; player.pos.z = old.z; }
  const g2 = Math.max(heightAt(player.pos.x, player.pos.z), plotAt(player.pos.x, player.pos.z) ? 0.04 : -99);
  if (player.pos.y <= g2) { player.pos.y = g2; player.vel.y = 0; player.onGround = true; }
  else if (player.pos.y - g2 > 0.3) player.onGround = false;

  // animation
  const hs = Math.hypot(player.vel.x, player.vel.z);
  player.walkPhase += dt * hs * 1.6;
  if (player.swing > 0) player.swing = Math.max(0, player.swing - dt * 4);
  const swingAngle = player.swing > 0 ? Math.sin((1 - player.swing) * Math.PI) * 2.2 : 0;
  M.animateWalk(player.model, player.walkPhase, Math.min(1, hs / 6), swingAngle);
  player.model.position.copy(player.pos);
  player.model.rotation.y = player.facing;
  if (player.hurtT > 0) { player.hurtT -= dt; player.model.visible = Math.floor(player.hurtT * 30) % 2 === 0; } else player.model.visible = true;
  player.attackCd -= dt;

  // regen
  const mh = maxHp();
  if (game.time - player.lastHurt > 5 && player.hp < mh && !player.dead) player.hp = Math.min(mh, player.hp + dt * 3);
  if (player.hp > mh) player.hp = mh;

  // camera
  const cam = game.camera;
  const target = tmpV.set(player.pos.x, player.pos.y + 1.8, player.pos.z);
  const cp = Math.cos(player.camPitch);
  cam.position.set(
    target.x + Math.sin(player.camYaw) * cp * player.camDist,
    target.y + Math.sin(player.camPitch) * player.camDist,
    target.z + Math.cos(player.camYaw) * cp * player.camDist,
  );
  const ch = heightAt(cam.position.x, cam.position.z) + 0.6;
  if (cam.position.y < ch) cam.position.y = ch;
  cam.lookAt(target);

  const s = game.state.player; s.x = player.pos.x; s.z = player.pos.z; s.hp = player.hp;
}

export function facingDir() { return new THREE.Vector3(Math.sin(player.facing), 0, Math.cos(player.facing)); }
