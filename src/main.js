// Plot Planet — entry point: renderer, lighting/day-night, game loop and glue.
import * as THREE from 'three';
import './style.css';
import { game } from './game.js';
import { DAY_LENGTH, STARTER, PLOT } from './config.js';
import { newState, load, save, grantStarter, spend, canAfford, fmtMoney, addXp } from './state.js';
import { buildWorld, updateWorld, world, refreshPlotVisuals, allPlotIds, plotCenter, plotAt, heightAt } from './world.js';
import { initPlayer, updatePlayer, player, input, maxHp } from './player.js';
import { spawnAllBuilds, updateBuilds, addBuildRecord, builder, tryPlace, tryDemolish, nearestBuildInteraction } from './builds.js';
import { initCreatures, updateCreatures, playerAttack, nearMayor, clearMonstersNear, creatures } from './creatures.js';
import { initEconomy, updateEconomy, chargeBills } from './economy.js';
import { initQuests, rollDailies } from './quests.js';
import { initUi, updateHud, setPrompt, showStartScreen, showStarterGift, showDeath, uiKey, ui } from './ui.js';
import { mulberry32, clamp, lerp } from './noise.js';
import { PAL } from './models.js';
import { sfx } from './audio.js';

// ------------------------------------------------------------------ renderer & scene
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 2000);
scene.fog = new THREE.Fog(PAL.horizon, 140, 480);
Object.assign(game, { renderer, scene, camera });

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// warm, soft lighting to match the pastel low-poly look
const hemi = new THREE.HemisphereLight(0xcfeaff, 0xe9b48a, 1.25);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d8, 2.3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 300 });
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
const ambient = new THREE.AmbientLight(0xffffff, 0.15);
scene.add(ambient);

// ------------------------------------------------------------------ time of day
game.isNight = () => game.state.tod < 0.23 || game.state.tod > 0.77;
const C = (h) => new THREE.Color(h);
const SKY = {
  day: { top: C(PAL.sky), bottom: C(PAL.horizon), hemi: 1.25, sun: 2.3, sunCol: C(0xfff0d8) },
  dusk: { top: C(0x6f8fd6), bottom: C(0xffb38a), hemi: 0.8, sun: 1.4, sunCol: C(0xffa868) },
  night: { top: C(0x0d1533), bottom: C(0x2a3563), hemi: 0.35, sun: 0.45, sunCol: C(0x9db4ff) },
};
const tmpTop = new THREE.Color(), tmpBot = new THREE.Color(), tmpSun = new THREE.Color();
function mixSky(a, b, t) {
  tmpTop.copy(a.top).lerp(b.top, t); tmpBot.copy(a.bottom).lerp(b.bottom, t); tmpSun.copy(a.sunCol).lerp(b.sunCol, t);
  return { hemi: lerp(a.hemi, b.hemi, t), sun: lerp(a.sun, b.sun, t) };
}
function updateSky() {
  const tod = game.state.tod;
  const ang = (tod - 0.25) * Math.PI * 2;
  const elev = Math.sin(ang);
  // blend: night (elev<-0.15) → dusk (elev≈0) → day (elev>0.3)
  let k;
  if (elev > 0.3) k = mixSky(SKY.day, SKY.day, 0);
  else if (elev > 0) k = mixSky(SKY.dusk, SKY.day, elev / 0.3);
  else if (elev > -0.2) k = mixSky(SKY.night, SKY.dusk, (elev + 0.2) / 0.2);
  else k = mixSky(SKY.night, SKY.night, 0);
  world.sky.material.uniforms.top.value.copy(tmpTop);
  world.sky.material.uniforms.bottom.value.copy(tmpBot);
  scene.fog.color.copy(tmpBot);
  hemi.intensity = k.hemi;
  sun.intensity = k.sun;
  sun.color.copy(tmpSun);
  // the moon shares the light when the sun is down
  const dir = elev > -0.05
    ? new THREE.Vector3(Math.cos(ang) * 0.8, Math.max(0.15, elev), 0.45).normalize()
    : new THREE.Vector3(-Math.cos(ang) * 0.6, Math.max(0.3, -elev), -0.4).normalize();
  sun.position.copy(player.pos).addScaledVector(dir, 120);
  sun.target.position.copy(player.pos);
  world.stars.material.opacity = clamp(-elev * 3, 0, 1);
  world.sky.position.copy(camera.position);
  world.stars.position.copy(camera.position);
}

function advanceTime(dt) {
  const s = game.state;
  const speed = game.isNight() ? 2 : 1;
  const before = s.tod;
  s.tod += (dt * speed) / DAY_LENGTH;
  s.clock += dt;
  if (s.tod >= 1) s.tod -= 1;
  if (before < 0.25 && s.tod >= 0.25) newDay();
  if (before < 0.77 && s.tod >= 0.77) { game.ui.toast('🌙 Night falls… monsters are coming out!', 'bad'); }
}
function newDay() {
  const s = game.state;
  s.day++;
  chargeBills();
  rollDailies();
  game.ui.banner(`Day ${s.day}`, 'Good morning, Greenhaven!');
}
game.sleep = () => {
  const s = game.state;
  const skip = s.tod > 0.5 ? 1.25 - s.tod : 0.25 - s.tod;
  s.clock += (skip * DAY_LENGTH) / 2;
  s.tod = 0.2499;
  player.hp = maxHp();
  clearMonstersNear(player.pos.x, player.pos.z, 999);
  game.ui.toast('😴 You slept through the night.', 'good');
};

// ------------------------------------------------------------------ plots
const NPC_PLOTS = ['0,0', '4,0', '0,4', '4,4', '3,0', '1,4'];
const PREBUILT_FOR_SALE = ['3,2'];
function setupPlots(s) {
  const rnd = mulberry32(99);
  for (const id of allPlotIds()) {
    const [i, j] = id.split(',').map(Number);
    const ring = Math.max(Math.abs(i - 2), Math.abs(j - 2));
    s.plots[id] = { owner: null, security: false, price: (ring === 1 ? 3000 : 2000) + Math.round(rnd() * 5) * 100 };
  }
  s.plots['2,2'].owner = 'city';
  s.plots[STARTER.plot] = { owner: 'me', security: false, price: 2000 };
  for (const id of NPC_PLOTS) s.plots[id].owner = 'npc';
  for (const id of PREBUILT_FOR_SALE) { s.plots[id].prebuilt = true; s.plots[id].price += 1500; }
}
function decorate(id, rnd) {
  const { x, z } = plotCenter(id);
  addBuildRecord('house', x + 1, z - 3, 0, id);
  for (let k = 1; k <= 9; k += 2) addBuildRecord('path', x + 1, z + k, 0, id);
  addBuildRecord('tree', x - 7, z - 7, 0, id);
  addBuildRecord('tree', x + 7, z - 7, 0, id);
  addBuildRecord('lamp', x - 3, z + 7, 0, id);
  if (rnd() < 0.6) for (let k = -9; k <= -3; k += 2) addBuildRecord('fence', x + k, z + 9, 0, id);
  if (rnd() < 0.5) { addBuildRecord('soil', x + 5, z + 5, 0, id); addBuildRecord('soil', x + 7, z + 5, 0, id); }
}
function setupNewWorld(s) {
  setupPlots(s);
  const rnd = mulberry32(5);
  for (const id of [...NPC_PLOTS, ...PREBUILT_FOR_SALE]) decorate(id, rnd);
  // a cosy corner on the starter plot
  const { x, z } = plotCenter(STARTER.plot);
  addBuildRecord('campfire', x - 5, z - 5, 0, STARTER.plot);
  addBuildRecord('tree', x - 9, z - 9, 0, STARTER.plot);
  addBuildRecord('tree', x - 9, z + 9, 0, STARTER.plot);
  s.player = { x, z: z + 2, hp: 100 };
}

game.buyPlot = (id) => {
  const p = game.state.plots[id];
  if (!p || p.owner !== null) return;
  if (!canAfford(p.price)) { game.ui.toast(`You need ${fmtMoney(p.price)} to buy this plot`, 'bad'); sfx('error'); return; }
  spend(p.price);
  p.owner = 'me';
  refreshPlotVisuals();
  game.events.emit('buy_plot', id);
  addXp(100);
  game.ui.banner('Plot purchased!', `Plot ${id} is yours`);
  sfx('level');
};

// ------------------------------------------------------------------ interaction
function currentInteraction() {
  if (nearMayor(player.pos)) return { label: 'Talk to Mayor Bloom', fn: talkMayor };
  const k = world.kiosk;
  if (Math.hypot(player.pos.x - k.x, player.pos.z - k.z) < 3.2) return { label: 'Open the Market', fn: () => game.ui.openApp('market') };
  const pid = plotAt(player.pos.x, player.pos.z);
  if (pid && game.state.plots[pid].owner === null) {
    const c = plotCenter(pid);
    if (Math.hypot(player.pos.x - c.x, player.pos.z - (c.z + PLOT / 2 - 0.8)) < 3.5)
      return { label: `Buy plot ${pid} for ${fmtMoney(game.state.plots[pid].price)}`, fn: () => game.buyPlot(pid) };
  }
  return nearestBuildInteraction(player.pos);
}
const MAYOR_LINES = [
  'Welcome to Greenhaven! Plots are the heart of this planet — build, farm and grow your fortune.',
  'Monsters creep out at night, but they never spawn on plots. A Security Wall keeps them out entirely!',
  'The market kiosk is right here — or just use your phone. Prices change with supply and demand.',
  'Level up to earn Knowledge Points. Master a branch, then Prestige it for even more power!',
  'Rumour has it there are other planets out there… you\'d need one heck of a rocket.',
];
let mayorIdx = 0;
function talkMayor() {
  game.ui.toast(`🎩 Mayor Bloom: "${MAYOR_LINES[mayorIdx++ % MAYOR_LINES.length]}"`);
  game.events.emit('talk', 'mayor');
}

let promptT = 0, currentIt = null;
function updatePrompt(dt) {
  promptT -= dt;
  if (promptT > 0) return;
  promptT = 0.12;
  if (builder.active || ui.modalOpen) { setPrompt(null); currentIt = null; return; }
  currentIt = currentInteraction();
  setPrompt(currentIt ? (currentIt.fn ? `<kbd>E</kbd>${currentIt.label}` : currentIt.label) : null);
}

// ------------------------------------------------------------------ death
let deathShown = false;
game.events.on('death', () => {
  if (deathShown) return;
  deathShown = true; player.dead = true;
  const s = game.state;
  const lost = Math.max(0, Math.round(s.money * 0.1));
  s.money -= lost;
  s.stats.deaths++;
  showDeath(lost, () => {
    const home = allPlotIds().find((id) => s.plots[id].owner === 'me');
    const c = plotCenter(home);
    player.pos.set(c.x, 0.1, c.z);
    player.hp = maxHp(); player.dead = false; deathShown = false;
    clearMonstersNear(c.x, c.z, 40);
  });
});

// ------------------------------------------------------------------ input glue
game.events.on('key', (code, e) => {
  if (ui.modalOpen && code !== 'Escape') return;
  if (code === 'KeyE' && currentIt?.fn) { currentIt.fn(); promptT = 0; sfx('click'); }
  if (code === 'Tab') e.preventDefault();
  uiKey(code);
});
game.events.on('click', () => {
  if (ui.modalOpen) return;
  if (builder.active) { builder.demolish ? tryDemolish() : tryPlace(); return; }
  playerAttack();
});

// ------------------------------------------------------------------ boot
function start(fresh, name) {
  let s = fresh ? null : load();
  const isNew = !s;
  if (isNew) s = newState(name);
  game.state = s;
  buildWorld(scene);
  if (isNew) setupNewWorld(s);
  initEconomy();
  initPlayer(scene);
  spawnAllBuilds();
  refreshPlotVisuals();
  initCreatures(scene);
  initUi();
  initQuests();
  if (!s.gifted) showStarterGift(() => { grantStarter(s); game.events.emit('inv'); game.events.emit('money'); setTimeout(() => ui.showHelp(), 400); });
  setInterval(() => { if (!game.noSave) save(); }, 20000);
  addEventListener('beforeunload', () => { if (!game.noSave) save(); });
  game.player = player;
  game.world = world;
  game.creatures = creatures;
  window.__game = game; // handy for debugging in the console
  loop();
}

const timer = new THREE.Timer();
function loop(ts) {
  requestAnimationFrame(loop);
  timer.update(ts);
  const dt = Math.min(0.05, timer.getDelta());
  game.time += dt;
  game.uiBlocking = ui.modalOpen;
  if (!ui.modalOpen || game.state.gifted) {
    advanceTime(dt);
    updatePlayer(dt);
    updateBuilds(dt, dt);
    updateCreatures(dt);
    updateEconomy(dt);
    updateWorld(dt);
  }
  updateSky();
  updatePrompt(dt);
  updateHud(dt);
  renderer.render(scene, camera);
}

// show a pretty backdrop behind the title screen
const hasSave = !!localStorage.getItem('plot-planet-save-v1');
camera.position.set(60, 40, 90); camera.lookAt(0, 0, 0);
showStartScreen(hasSave, (fresh, name) => {
  if (fresh) localStorage.removeItem('plot-planet-save-v1');
  start(fresh, name);
});
