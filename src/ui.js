// HUD, phone apps, modals, toasts and floating text.
import * as THREE from 'three';
import { game } from './game.js';
import {
  ITEMS, BUILDS, RECIPES, KNOWLEDGE, TIERS, KNODES, PRESTIGE_KEEP, SEED_TIERS, CROPS, STARTER, CREDIT,
  ELECTRIC_PRICE, WATER_PRICE, PLOT_TAX, CITY_NAME, xpForLevel, STORY,
} from './config.js';
import {
  fmtMoney, count, canPay, pay, costText, addItem, takeItem, addXp, kLevels, kEffect, save, wipeSave, spend, canAfford,
} from './state.js';
import { market, buyItem, sellItem, buyPrice, sellPrice, buyStock, sellStock, buyCrypto, sellCrypto, portfolioValue } from './economy.js';
import { builder, setBuildMode, setDemolish, plant, nearType, power } from './builds.js';
import { player, maxHp, input } from './player.js';
import { currentStory, rewardText } from './quests.js';
import { allPlotIds, plotCenter, refreshPlotVisuals, biomeAt, biomeLabel, plotAt } from './world.js';
import { creatures } from './creatures.js';
import { sfx, muted, setMuted } from './audio.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export const ui = {
  phoneOpen: false, app: 'home', tab: {}, modalOpen: false,
  toast, banner, floatText, openApp, openSeedPicker, setBuildHint, closeAll,
};

// ------------------------------------------------------------------ toasts / banner / floaters
function toast(text, kind = '') {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = text;
  const box = $('toasts');
  box.prepend(el);
  while (box.children.length > 6) box.lastChild.remove();
  setTimeout(() => el.classList.add('fade'), 3800);
  setTimeout(() => el.remove(), 4400);
}
let bannerT = 0;
function banner(title, sub = '') {
  $('banner-title').textContent = title; $('banner-sub').textContent = sub;
  const b = $('banner'); b.classList.remove('hidden');
  b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  bannerT = 2.8;
}
const floaters = [];
function floatText(text, x, y, z, color = '#fff') {
  const el = document.createElement('div');
  el.className = 'floater'; el.textContent = text; el.style.color = color;
  $('floaters').appendChild(el);
  floaters.push({ el, pos: new THREE.Vector3(x, y, z), life: 1.2 });
}
function updateFloaters(dt) {
  const v = new THREE.Vector3();
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.life -= dt; f.pos.y += dt * 1.2;
    v.copy(f.pos).project(game.camera);
    if (f.life <= 0 || v.z > 1) { f.el.remove(); floaters.splice(i, 1); continue; }
    f.el.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`;
    f.el.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`;
    f.el.style.opacity = Math.min(1, f.life * 2);
  }
}

// ------------------------------------------------------------------ modal
function modal(html, onMount) {
  ui.modalOpen = true;
  $('modal-card').innerHTML = html;
  $('modal').classList.remove('hidden');
  onMount?.($('modal-card'));
}
function closeModal() { ui.modalOpen = false; $('modal').classList.add('hidden'); }
ui.modal = modal; ui.closeModal = closeModal;

export function showStartScreen(hasSave, onStart) {
  modal(`
    <h1>🪐 Plot Planet</h1>
    <div class="muted">Own plots · build · farm · trade · mine crypto · survive the night</div>
    <div style="margin:18px 0 6px;font-weight:700">Single-player MVP</div>
    ${hasSave ? `<button class="primary" id="m-continue" style="font-size:18px;padding:12px 28px;width:100%">Continue</button><div class="muted small" style="margin:10px 0">— or start again —</div>` : ''}
    <input id="m-name" maxlength="18" placeholder="Your name" value="${hasSave ? '' : 'Player One'}" />
    <button class="${hasSave ? '' : 'primary'}" id="m-new" style="font-size:16px;padding:10px 24px;width:100%">${hasSave ? 'New game (erases save)' : 'Start playing'}</button>
    <div class="muted small" style="margin-top:14px">Best with keyboard &amp; mouse. Progress saves in this browser.</div>
  `, (c) => {
    c.querySelector('#m-continue')?.addEventListener('click', () => { closeModal(); onStart(false); });
    c.querySelector('#m-new').addEventListener('click', () => {
      const btn = c.querySelector('#m-new');
      if (hasSave && !btn.dataset.armed) { btn.dataset.armed = '1'; btn.textContent = 'Click again to erase your save'; btn.classList.add('red'); return; }
      const name = c.querySelector('#m-name').value.trim() || 'Player One';
      closeModal(); onStart(true, name);
    });
    const inp = c.querySelector('#m-name');
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') c.querySelector('#m-new').click(); });
  });
}

export function showStarterGift(onClaim) {
  const gifts = [['💵', `$${STARTER.money.toLocaleString()}`], ['🏡', 'A plot'], ['📱', 'A phone'], ['🛡️', 'Security wall'], ['💳', 'Debit card'], ['🪵', `${STARTER.items.wood} wood`]];
  modal(`
    <h2>🎁 Starter Gift</h2>
    <div class="muted">Welcome to ${CITY_NAME}, ${esc(game.state.name)}! Here's everything you need to get going.</div>
    <div class="gift-grid">${gifts.map(([i, t]) => `<div class="gift"><span class="ic">${i}</span>${t}</div>`).join('')}</div>
    <div class="muted small">Bonus: a few wheat &amp; carrot seeds to start your farm.</div>
    <br><button class="primary" id="m-claim" style="font-size:18px;padding:12px 28px">Claim gift</button>
  `, (c) => c.querySelector('#m-claim').addEventListener('click', () => { closeModal(); sfx('level'); onClaim(); }));
}

function showHelp() {
  modal(`
    <h2>Controls</h2>
    <div class="controls">
      <kbd>W A S D</kbd><span>Move (Shift to sprint, Space to jump)</span>
      <kbd>Right-drag</kbd><span>Rotate camera (or Q / Z) · Mouse wheel to zoom</span>
      <kbd>Left click</kbd><span>Chop trees, mine rocks, attack creatures</span>
      <kbd>E</kbd><span>Interact (plant, harvest, talk, buy plots, sleep…)</span>
      <kbd>B</kbd><span>Build mode (click to place, R rotate, X demolish)</span>
      <kbd>P</kbd><span>Phone: market, stocks, crypto, bank, plots, skills…</span>
      <kbd>I</kbd><span>Inventory · <kbd>K</kbd> Knowledge tree · <kbd>J</kbd> Quests</span>
      <kbd>1-5</kbd><span>Eat food from the hotbar to heal</span>
      <kbd>Esc</kbd><span>Close menus / exit build mode</span>
    </div>
    <p class="muted small">Monsters spawn at night everywhere except on plots. Install your Security Wall to keep them out of your plot!</p>
    <button class="primary" id="m-ok">Got it</button>
  `, (c) => c.querySelector('#m-ok').addEventListener('click', closeModal));
}
ui.showHelp = showHelp;

function openSeedPicker(b) {
  const seeds = Object.keys(game.state.inv).filter((k) => ITEMS[k]?.seed && count(k) > 0);
  if (!seeds.length) { toast('No seeds! Buy some on the Market (phone) or find them in wild bushes.', 'bad'); sfx('error'); return; }
  modal(`
    <h2>🌱 Plant a seed</h2>
    <div class="seed-grid">${seeds.map((k) => {
      const s = ITEMS[k].seed; const c = CROPS[s.crop]; const t = SEED_TIERS[s.tier];
      return `<button data-seed="${k}" style="border-left:6px solid ${t.color};text-align:left"><b>${esc(ITEMS[k].name)}</b><br><span class="muted small">×${count(k)} · ${Math.round(c.grow * t.speed)}s · yields ${c.yield * t.yield}</span></button>`;
    }).join('')}</div>
    <button id="m-cancel">Cancel</button>
  `, (c) => {
    c.querySelectorAll('[data-seed]').forEach((el) => el.addEventListener('click', () => { plant(b, el.dataset.seed); closeModal(); }));
    c.querySelector('#m-cancel').addEventListener('click', closeModal);
  });
}

export function showDeath(lost, onRespawn) {
  modal(`<h2>💀 You were knocked out</h2><p>The night got the better of you. You dropped <b>${fmtMoney(lost)}</b>.</p><button class="primary" id="m-r">Respawn at your plot</button>`,
    (c) => c.querySelector('#m-r').addEventListener('click', () => { closeModal(); onRespawn(); }));
}

// ------------------------------------------------------------------ HUD
const RES_KEYS = ['wood', 'stone', 'metal', 'crystal'];
const FOOD_KEYS = ['bread', 'meat', 'carrot', 'egg', 'lemonade'];
function renderRes() {
  const food = FOOD_KEYS.filter((k) => count(k) > 0).slice(0, 5);
  $('res').innerHTML = RES_KEYS.map((k) => `<div class="res" title="${ITEMS[k].name}"><span class="ic">${ITEMS[k].icon}</span>${count(k)}</div>`).join('')
    + food.map((k, i) => `<div class="res" title="Press ${i + 1} to eat ${ITEMS[k].name}" style="background:#fff3d6"><span class="ic">${ITEMS[k].icon}</span>${count(k)} <small class="muted">${i + 1}</small></div>`).join('');
  ui.foodSlots = food;
}
export function eat(k) {
  const it = ITEMS[k];
  if (!it || !(it.heal || it.boost) || !takeItem(k)) return;
  player.hp = Math.min(maxHp(), player.hp + (it.heal || 0));
  if (it.boost) { game.state.boosts[it.boost.id] = game.state.clock + it.boost.secs; toast(`⚡ ${it.boost.name} for ${it.boost.secs / 60} minutes!`, 'good'); }
  floatText(`+${it.heal} HP`, player.pos.x, player.pos.y + 2.4, player.pos.z, '#ff8a8a');
  sfx('pickup');
}

function renderQuestTracker() {
  const q = currentStory();
  const s = game.state.quests;
  let html = '';
  if (q) {
    html += `<h4>Story · ${s.story + 1}/${STORY.length}</h4><div class="q"><b>${esc(q.title)}</b><span class="muted">${esc(q.text)}</span>
      <div class="prog"><div style="width:${(s.progress / q.obj.n) * 100}%"></div></div><span class="small muted">${s.progress}/${q.obj.n}</span></div>`;
  } else html += `<h4>Story</h4><div class="q muted">Story complete! More chapters coming soon.</div>`;
  html += `<h4>Daily</h4>` + s.daily.map((d) => `<div class="daily ${d.done ? 'done' : ''}"><span>${esc(d.title)}</span><span>${d.progress}/${d.obj.n}</span></div>`).join('');
  $('quest-tracker').innerHTML = html;
}

function clockText() {
  const t = game.state.tod * 24;
  const h = Math.floor(t), m = Math.floor((t - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

let hudT = 0;
export function updateHud(dt) {
  updateFloaters(dt);
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $('banner').classList.add('hidden'); }
  hudT -= dt;
  if (hudT > 0) return;
  hudT = 0.1;
  const s = game.state;
  $('h-name').textContent = s.name;
  $('h-level').textContent = `Lv ${s.level}`;
  const need = xpForLevel(s.level);
  $('h-xp').style.width = `${(s.xp / need) * 100}%`;
  $('h-xp-t').textContent = `${s.xp} / ${need} XP${s.kp ? ` · ${s.kp} KP!` : ''}`;
  const mh = maxHp();
  $('h-hp').style.width = `${(Math.max(0, player.hp) / mh) * 100}%`;
  $('h-hp-t').textContent = `${Math.ceil(Math.max(0, player.hp))} / ${mh} HP`;
  $('h-money').textContent = fmtMoney(s.money);
  $('h-money').style.color = s.money < 0 ? 'var(--bad)' : '';
  $('h-plc').textContent = `${s.plc.toFixed(3)} PLC`;
  const boosts = Object.entries(s.boosts).filter(([, t]) => t > s.clock).map(([k]) => (k === 'xp2' ? '⚡2xXP' : '💪STR')).join(' ');
  $('h-day').textContent = `Day ${s.day} · ${clockText()} ${game.isNight() ? '🌙' : '☀️'} ${boosts}`;
  const bio = biomeAt(player.pos.x, player.pos.z);
  const pid = plotAt(player.pos.x, player.pos.z);
  $('h-biome').textContent = pid ? (s.plots[pid].owner === 'me' ? 'Your plot' : s.plots[pid].owner === 'city' ? 'Town Plaza' : `Plot ${pid}`) : biomeLabel(bio);
  drawMinimap();
  if (ui.phoneOpen && ['crypto', 'stocks', 'bank'].includes(ui.app)) { ui.liveT = (ui.liveT || 0) + 0.1; if (ui.liveT > 1) { ui.liveT = 0; renderPhone(); } }
}

function drawMinimap() {
  const c = $('minimap'), x = c.getContext('2d');
  const W = c.width, scale = W / 220; // shows ±110 units around the player
  const px = player.pos.x, pz = player.pos.z;
  x.save();
  x.clearRect(0, 0, W, W);
  x.beginPath(); x.arc(W / 2, W / 2, W / 2, 0, Math.PI * 2); x.clip();
  x.fillStyle = game.isNight() ? '#3d4a63' : '#e9c49c'; x.fillRect(0, 0, W, W);
  const tx = (wx) => W / 2 + (wx - px) * scale, tz = (wz) => W / 2 + (wz - pz) * scale;
  x.fillStyle = '#d9d2c5'; x.fillRect(tx(-74), tz(-74), 148 * scale, 148 * scale);
  for (const id of allPlotIds()) {
    const p = game.state.plots[id]; const { x: cx, z: cz } = plotCenter(id);
    x.fillStyle = p.owner === 'me' ? '#f28a3c' : p.owner === null ? '#f7d24a' : p.owner === 'city' ? '#b9b1a3' : '#9cc95a';
    x.fillRect(tx(cx - 10), tz(cz - 10), 20 * scale, 20 * scale);
  }
  x.fillStyle = '#e0533f';
  for (const m of creatures.monsters) { x.beginPath(); x.arc(tx(m.pos.x), tz(m.pos.z), 2.5, 0, 7); x.fill(); }
  x.fillStyle = '#fff';
  for (const a of creatures.animals) { x.beginPath(); x.arc(tx(a.pos.x), tz(a.pos.z), 1.8, 0, 7); x.fill(); }
  x.fillStyle = '#7b4fd1'; x.beginPath(); x.arc(tx(4.5), tz(-4.5), 3, 0, 7); x.fill();
  // player arrow
  x.translate(W / 2, W / 2); x.rotate(-player.facing + Math.PI);
  x.fillStyle = '#2b2433'; x.beginPath(); x.moveTo(0, -7); x.lineTo(5, 5); x.lineTo(-5, 5); x.closePath(); x.fill();
  x.restore();
  x.strokeStyle = 'rgba(255,255,255,.8)'; x.lineWidth = 3; x.beginPath(); x.arc(W / 2, W / 2, W / 2 - 1.5, 0, 7); x.stroke();
  x.fillStyle = '#3a3246'; x.font = 'bold 11px sans-serif'; x.textAlign = 'center'; x.fillText('N', W / 2, 12);
}

export function setPrompt(text) {
  const p = $('prompt');
  if (!text) { p.classList.add('hidden'); return; }
  p.innerHTML = text; p.classList.remove('hidden');
}

// ------------------------------------------------------------------ build bar
const CATS = ['Farm', 'Build', 'Craft', 'Business', 'Power', 'Crypto'];
let buildCat = 'Farm';
function setBuildHint(t) { $('build-hint').textContent = t; }
function renderBuildBar() {
  const bar = $('buildbar');
  bar.classList.toggle('hidden', !builder.active);
  document.querySelector('[data-hot="build"]').classList.toggle('on', builder.active);
  if (!builder.active) return;
  $('build-cats').innerHTML = CATS.map((c) => `<button data-bcat="${c}" class="${c === buildCat && !builder.demolish ? 'on' : ''}">${c}</button>`).join('')
    + `<button data-bdemo class="${builder.demolish ? 'on red' : ''}">🧹 Demolish (X)</button>`;
  $('build-items').innerHTML = Object.entries(BUILDS).filter(([, d]) => d.cat === buildCat).map(([k, d]) => {
    const locked = (d.level || 1) > game.state.level;
    const afford = canPay(d.cost);
    return `<button class="bitem ${builder.type === k && !builder.demolish ? 'on' : ''} ${locked ? 'locked' : ''}" data-build="${k}" title="${esc(d.desc || '')}">
      <b>${d.name}</b><span class="${afford ? '' : 'down'}">${costText(d.cost)}</span>${locked ? `<br><span class="down">🔒 Level ${d.level}</span>` : ''}
      ${d.desc ? `<br><span class="muted">${esc(d.desc)}</span>` : ''}</button>`;
  }).join('');
  if (builder.demolish) setBuildHint('Click one of your builds to remove it (50% refund). Press X to go back.');
}

// ------------------------------------------------------------------ phone
const APPS = [
  ['market', '🛒', 'Market', '#ffd9a8'], ['stocks', '📈', 'Stocks', '#c9f0d2'], ['crypto', '🪙', 'Crypto', '#ffe9a0'], ['bank', '💳', 'Bank', '#cfe3ff'],
  ['plots', '🏡', 'Plots', '#ffd0c4'], ['skills', '🧠', 'Knowledge', '#e5d4ff'], ['quests', '📜', 'Quests', '#fff0c4'], ['craft', '🔨', 'Craft', '#e8d6c3'],
  ['seedlab', '🧬', 'Seed Lab', '#d4f5c4'], ['inv', '🎒', 'Inventory', '#ffe0ef'], ['profile', '🪪', 'Profile', '#d6f0ff'], ['settings', '⚙️', 'Settings', '#e6e6e6'],
];
function openApp(name) {
  ui.phoneOpen = true; ui.app = name;
  $('phone').classList.remove('hidden');
  document.querySelector('[data-hot="phone"]').classList.add('on');
  renderPhone(true);
}
function closePhone() {
  ui.phoneOpen = false; $('phone').classList.add('hidden');
  document.querySelector('[data-hot="phone"]').classList.remove('on');
}
function closeAll() {
  if (ui.modalOpen) { closeModal(); return true; }
  if (ui.phoneOpen) { closePhone(); return true; }
  if (builder.active) { setBuildMode(false); return true; }
  return false;
}

function renderPhone(resetScroll = false) {
  if (!ui.phoneOpen) return;
  const body = $('phone-body');
  const scroll = body.scrollTop;
  const app = APPS.find((a) => a[0] === ui.app);
  $('phone-title').textContent = app ? `${app[1]} ${app[2]}` : `📱 ${game.state.name}'s phone`;
  $('phone-back').style.visibility = ui.app === 'home' ? 'hidden' : 'visible';
  body.innerHTML = (RENDER[ui.app] || RENDER.home)();
  body.scrollTop = resetScroll ? 0 : scroll;
}
ui.renderPhone = renderPhone;

const spark = (hist, w = 120, h = 34) => {
  const mn = Math.min(...hist), mx = Math.max(...hist);
  const pts = hist.map((v, i) => `${(i / (hist.length - 1)) * w},${h - ((v - mn) / (mx - mn || 1)) * (h - 4) - 2}`).join(' ');
  const up = hist[hist.length - 1] >= hist[0];
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><polyline fill="none" stroke="${up ? '#3fb56b' : '#e0533f'}" stroke-width="2" points="${pts}"/></svg>`;
};
const pct = (hist) => { const a = hist[Math.max(0, hist.length - 15)], b = hist[hist.length - 1]; const p = ((b - a) / a) * 100; return `<span class="${p >= 0 ? 'up' : 'down'}">${p >= 0 ? '▲' : '▼'} ${Math.abs(p).toFixed(1)}%</span>`; };

const RENDER = {
  home() {
    const s = game.state;
    return `<div class="card" style="text-align:center"><div class="muted small">${CITY_NAME} · Day ${s.day} · ${clockText()}</div>
      <div class="big">${fmtMoney(s.money)}</div><div class="muted">${s.card === 'credit' ? '💳 Credit card' : '💳 Debit card'} · ${s.plc.toFixed(3)} PLC</div></div>
      <div class="apps">${APPS.map(([k, i, n, c]) => `<button class="app" data-app="${k}"><span class="ico" style="background:${c}">${i}</span>${n}</button>`).join('')}</div>
      <div class="card small muted">🚧 Coming later: social media, fundraisers, billboards, pets, vehicles, multiplayer & VR.</div>`;
  },
  market() {
    const tab = ui.tab.market || 'Sell';
    const cats = ['Sell', 'Materials', 'Seeds', 'Food', 'Security'];
    let rows;
    if (tab === 'Sell') {
      const owned = Object.keys(game.state.inv).filter((k) => count(k) > 0 && ITEMS[k]);
      rows = owned.length ? owned.map((k) => itemRow(k, false)).join('') : '<p class="muted">Nothing to sell yet. Gather, farm or hunt!</p>';
    } else {
      rows = Object.keys(ITEMS).filter((k) => ITEMS[k].cat === tab && !ITEMS[k].noBuy && (!ITEMS[k].seed || (CROPS[ITEMS[k].seed.crop].level || 1) <= game.state.level)).map((k) => itemRow(k, true)).join('');
      if (tab === 'Seeds') rows += '<p class="muted small">More seed types unlock as you level up. Merge seeds in the Seed Lab for rarer tiers!</p>';
    }
    return `<div class="tabs">${cats.map((c) => `<button data-tab="market:${c}" class="${c === tab ? 'on' : ''}">${c}</button>`).join('')}</div><div class="card">${rows}</div>
      <p class="muted small">Prices move with supply &amp; demand. Selling pays ${Math.round(75 * (1 + kEffect('business')))}% of market price (Business knowledge raises this).</p>`;
  },
  stocks() {
    const rows = Object.values(market.stocks).map((s) => {
      const own = game.state.stocks[s.id] || 0;
      return `<div class="card"><div class="row"><div><b>${s.id}</b> <span class="muted small">${esc(s.name)}</span><div class="big" style="font-size:18px">${fmtMoney(s.price)} ${pct(s.hist)}</div></div>${spark(s.hist)}</div>
      <div class="row small"><span>Own: <b>${own}</b> (${fmtMoney(own * s.price)})</span><span>
      <button data-act="buyStock" data-k="${s.id}" data-n="1">Buy 1</button><button data-act="buyStock" data-k="${s.id}" data-n="10">Buy 10</button>
      <button data-act="sellStock" data-k="${s.id}" data-n="1" ${own ? '' : 'disabled'}>Sell 1</button><button data-act="sellStock" data-k="${s.id}" data-n="${own}" ${own ? '' : 'disabled'}>Sell all</button></span></div></div>`;
    }).join('');
    const news = market.news.map((n) => `<div class="${n.up ? 'up' : 'down'} small">Day ${n.day}: ${esc(n.text)}</div>`).join('') || '<div class="muted small">No news yet…</div>';
    return `<div class="card row"><span>Portfolio value</span><b>${fmtMoney(portfolioValue())}</b></div>${rows}<div class="card"><h3>📰 News</h3>${news}</div>`;
  },
  crypto() {
    const c = market.crypto, s = game.state;
    const mineRate = power.rate * 0.0012 * (1 + kEffect('engineering'));
    return `<div class="card"><div class="row"><div><b>PLC</b> <span class="muted small">PlotCoin</span><div class="big">${fmtMoney(c.price)} ${pct(c.hist)}</div></div></div>${spark(c.hist, 330, 80)}</div>
      <div class="card"><h3>👛 Wallet</h3><div class="row"><span>${s.plc.toFixed(4)} PLC</span><b>${fmtMoney(s.plc * c.price)}</b></div>
      <div class="row" style="margin-top:6px"><button data-act="buyCrypto" data-n="0.1">Buy 0.1</button><button data-act="buyCrypto" data-n="1">Buy 1</button>
      <button data-act="sellCrypto" data-n="0.1">Sell 0.1</button><button data-act="sellCrypto" data-n="all" class="primary">Sell all</button></div></div>
      <div class="card"><h3>⛏️ Mining farm</h3>
        <div class="row"><span>Power supply</span><b>${power.used} / ${power.supply} used</b></div>
        <div class="row"><span>Machines running</span><b>${power.pcsOn} / ${power.pcsTotal}</b></div>
        <div class="row"><span>Mining speed</span><b>${(mineRate * 300).toFixed(3)} PLC / day</b></div>
        <p class="muted small">Build a <b>Generator</b> (or Solar Panels) and <b>Mining PCs</b> on your plot (Build → Power / Crypto, level 4+). Generators cost $${ELECTRIC_PRICE}/power/day in electricity.</p></div>`;
  },
  bank() {
    const s = game.state;
    const bill = s.lastBill;
    return `<div class="card" style="background:linear-gradient(135deg,${s.card === 'credit' ? '#2b2433,#7b4fd1' : '#4aa3ff,#2bb7a5'});color:#fff">
        <div class="small">${s.card === 'credit' ? 'CREDIT CARD' : 'DEBIT CARD'}</div><div class="big">${fmtMoney(s.money)}</div>
        <div class="small">${esc(s.name.toUpperCase())} · •••• ${String(s.created).slice(-4)}</div></div>
      ${s.card === 'debit' ? `<div class="card"><h3>Upgrade to credit card</h3><p class="small muted">Spend up to ${fmtMoney(CREDIT.limit)} more than you have. Daily fee ${fmtMoney(CREDIT.fee)}, ${CREDIT.interest * 100}% daily interest on debt.</p>
        <button class="blue" data-act="credit" ${s.level >= CREDIT.level ? '' : 'disabled'}>${s.level >= CREDIT.level ? `Upgrade for ${fmtMoney(CREDIT.cost)}` : `Requires level ${CREDIT.level}`}</button></div>`
        : `<div class="card row"><span>Credit available</span><b>${fmtMoney(CREDIT.limit + Math.min(0, s.money))}</b></div>`}
      <div class="card"><h3>🧾 Bills (charged every morning)</h3>
        <div class="row small"><span>Water (per crop watered + per plot)</span><b>${fmtMoney(WATER_PRICE)}</b></div>
        <div class="row small"><span>Electricity (per power unit per day)</span><b>${fmtMoney(ELECTRIC_PRICE)}</b></div>
        <div class="row small"><span>Property tax (per plot per day)</span><b>${fmtMoney(PLOT_TAX)}</b></div>
        <div class="row small"><span>Usage so far today</span><b>${s.usage.water} 💧 · ${s.usage.power.toFixed(1)} ⚡</b></div>
        ${bill ? `<hr><div class="small"><b>Day ${bill.day} bill: ${fmtMoney(bill.total)}</b>${Object.entries(bill.items).map(([k, v]) => `<div class="row"><span>${k}</span><span>${fmtMoney(v)}</span></div>`).join('')}</div>` : ''}
      </div>`;
  },
  plots() {
    const s = game.state;
    const mine = allPlotIds().filter((id) => s.plots[id].owner === 'me');
    const sale = allPlotIds().filter((id) => s.plots[id].owner === null);
    const kit = count('security_wall');
    return `<div class="card"><h3>Your plots (${mine.length})</h3>${mine.map((id) => {
        const p = s.plots[id];
        return `<div class="list-item"><span class="ic">🏡</span><div class="grow"><b>Plot ${id}</b><span class="muted small">${s.builds.filter((b) => b.plot === id).length} builds · ${p.security ? '🛡️ secured' : '⚠️ unsecured'}</span></div>
        ${p.security ? '' : `<button class="blue" data-act="secure" data-k="${id}" ${kit ? '' : 'disabled'}>Install wall${kit ? ` (${kit})` : ''}</button>`}
        <button data-act="goto" data-k="${id}">Go</button></div>`;
      }).join('')}
      ${kit ? '' : '<p class="muted small">Need more Security Wall Kits? Buy them on the market or craft them (level 5).</p>'}</div>
      <div class="card"><h3>For sale (${sale.length})</h3>${sale.map((id) => {
        const p = s.plots[id];
        return `<div class="list-item"><span class="ic">${p.prebuilt ? '🏠' : '🟨'}</span><div class="grow"><b>Plot ${id}${p.prebuilt ? ' · prebuilt house' : ''}</b><span class="muted small">${fmtMoney(p.price)}</span></div>
        <button class="primary" data-act="buyPlot" data-k="${id}" ${canAfford(p.price) ? '' : 'disabled'}>Buy</button><button data-act="goto" data-k="${id}">Go</button></div>`;
      }).join('') || '<p class="muted">Every plot in the city is owned!</p>'}</div>
      <p class="muted small">Plot owners pay $${PLOT_TAX}/day property tax. Buying from other players, sharing & renting arrive with multiplayer.</p>`;
  },
  skills() {
    const s = game.state;
    return `<div class="card row"><span>Knowledge points</span><b class="big" style="font-size:18px">${s.kp} KP</b></div>
      <p class="muted small">Earn 1 KP per level. Each node also needs stats. Finish all ${KNODES} nodes to <b>Prestige</b>: the branch resets to a stronger tier (up to 3× power) and keeps ${PRESTIGE_KEEP * 100}% of the old tier.</p>
      ${Object.entries(KNOWLEDGE).map(([k, d]) => {
        const st = s.knowledge[k]; const tier = TIERS[st.tier];
        const req = nodeReq(k);
        let nodes = '';
        for (let i = 0; i < KNODES; i++) {
          const on = i < st.nodes;
          nodes += `${i ? '<div class="knode-link" style="background:' + (on ? tier.color : '#ddd') + '"></div>' : ''}<div class="knode ${on ? 'on' : ''}" style="${on ? `background:${tier.color};border-color:${tier.color}` : ''}">${i + 1}</div>`;
        }
        const full = st.nodes >= KNODES;
        const canPrestige = full && st.tier < TIERS.length - 1;
        return `<div class="kbranch"><div class="row"><b>${d.icon} ${d.name}</b><span class="tier" style="background:${tier.color}">${tier.name} ×${tier.mult}</span></div>
          <div class="small muted">${d.desc} · now <b>+${Math.round(kEffect(k) * 100)}%</b></div>
          <div class="knodes">${nodes}</div>
          ${full ? (canPrestige ? `<button class="primary" data-act="prestige" data-k="${k}">✨ Prestige to ${TIERS[st.tier + 1].name}</button>` : '<b class="up">MAXED OUT!</b>')
            : `<div class="row small"><span>Next: Lv ${req.level} · ${req.stat} ${d.statName} <span class="muted">(you: ${Math.floor(s.stats[d.stat])})</span></span>
              <button class="blue" data-act="unlock" data-k="${k}" ${req.ok ? '' : 'disabled'}>Unlock (1 KP)</button></div>`}
        </div>`;
      }).join('')}`;
  },
  quests() {
    const s = game.state;
    const q = currentStory();
    const done = STORY.slice(0, s.quests.story);
    return `<div class="card"><h3>📖 Story</h3>${q ? `<b>${esc(q.title)}</b><p>${esc(q.text)}</p><div class="row small"><span>Progress ${s.quests.progress}/${q.obj.n}</span><span class="muted">Reward: ${rewardText(q.reward)}</span></div>` : '<p>All story chapters complete!</p>'}</div>
      <div class="card"><h3>📅 Daily quests (Day ${s.day})</h3>${s.quests.daily.map((d) => `<div class="list-item"><span class="ic">${d.done ? '✅' : '⏳'}</span><div class="grow"><b>${esc(d.title)}</b><span class="muted small">${objText(d.obj)} · ${rewardText(d.reward)}</span></div><b>${d.progress}/${d.obj.n}</b></div>`).join('')}
      <p class="muted small">Dailies refresh every morning.</p></div>
      <div class="card"><h3>Completed</h3>${done.map((d) => `<div class="small">✅ ${esc(d.title)}</div>`).join('') || '<span class="muted small">None yet</span>'}</div>`;
  },
  craft() {
    const bench = nearType('workbench', player.pos, 6);
    return `<div class="card small">${bench ? '✅ Workbench nearby — all recipes available.' : '🔨 Stand near a <b>Workbench</b> for advanced recipes (build one from the Craft tab in build mode).'}</div>
      <div class="card">${RECIPES.map((r, i) => {
        const it = ITEMS[r.out];
        const lock = (r.level || 1) > game.state.level;
        const owned = r.once && count(r.out) > 0;
        const ok = canPay(r.cost) && (!r.bench || bench) && !lock && !owned;
        return `<div class="list-item"><span class="ic">${it.icon}</span><div class="grow"><b>${r.n > 1 ? r.n + '× ' : ''}${esc(it.name)}</b>
          <span class="small ${canPay(r.cost) ? 'muted' : 'down'}">${costText(r.cost)}${r.bench ? ' · 🔨 bench' : ''}${lock ? ` · 🔒 Lv ${r.level}` : ''}${it.heal ? ` · heals ${it.heal}` : ''}${it.boost ? ` · ⚡ ${it.boost.name}` : ''}</span></div>
          <button class="${ok ? 'primary' : ''}" data-act="craft" data-k="${i}" ${ok ? '' : 'disabled'}>${owned ? 'Owned' : 'Craft'}</button></div>`;
      }).join('')}</div>`;
  },
  seedlab() {
    const seeds = Object.keys(ITEMS).filter((k) => ITEMS[k].seed && count(k) > 0);
    return `<div class="card small">Merge <b>2 seeds</b> of the same type and tier into <b>1 seed of the next tier</b>. Higher tiers grow faster and yield much more: ${SEED_TIERS.slice(1).map((t) => `<span style="color:${t.color};font-weight:800">${t.name} ×${t.yield}</span>`).join(' → ')}</div>
      <div class="card">${seeds.map((k) => {
        const { crop, tier } = ITEMS[k].seed;
        return `<div class="list-item"><span class="ic" style="color:${SEED_TIERS[tier].color}">🌱</span><div class="grow"><b style="color:${SEED_TIERS[tier].color}">${esc(ITEMS[k].name)}</b><span class="muted small">You have ${count(k)}</span></div>
          ${tier < 4 ? `<button class="green" data-act="merge" data-k="${k}" ${count(k) >= 2 ? '' : 'disabled'}>Merge 2 → ${SEED_TIERS[tier + 1].name}</button>` : '<b>MAX</b>'}</div>`;
      }).join('') || '<p class="muted">No seeds. Buy some on the Market!</p>'}</div>`;
  },
  inv() {
    const keys = Object.keys(game.state.inv).filter((k) => count(k) > 0 && ITEMS[k]);
    const cats = {};
    for (const k of keys) (cats[ITEMS[k].cat] ||= []).push(k);
    return Object.entries(cats).map(([c, ks]) => `<div class="card"><h3>${c}</h3>${ks.map((k) => {
      const it = ITEMS[k];
      return `<div class="list-item"><span class="ic">${it.icon}</span><div class="grow"><b>${esc(it.name)}</b><span class="muted small">Sells for ${fmtMoney(sellPrice(k))}${it.heal ? ` · heals ${it.heal}` : ''}</span></div><b>×${count(k)}</b>${it.heal || it.boost ? `<button class="green" data-act="eat" data-k="${k}">Use</button>` : ''}</div>`;
    }).join('')}</div>`).join('') || '<p class="muted">Your inventory is empty.</p>';
  },
  profile() {
    const s = game.state;
    const net = s.money + s.plc * market.crypto.price + portfolioValue() + allPlotIds().filter((id) => s.plots[id].owner === 'me').reduce((a, id) => a + (s.plots[id].price || 2000), 0);
    const st = s.stats;
    return `<div class="card" style="text-align:center"><div style="font-size:48px">🧑‍🌾</div><div class="big">${esc(s.name)}</div><div class="muted">Level ${s.level} · ${CITY_NAME}</div><div>Net worth <b>${fmtMoney(net)}</b></div></div>
      <div class="card"><h3>Knowledge</h3>${Object.entries(KNOWLEDGE).map(([k, d]) => `<div class="row small"><span>${d.icon} ${d.name}</span><span class="tier" style="background:${TIERS[s.knowledge[k].tier].color}">${TIERS[s.knowledge[k].tier].name} ${s.knowledge[k].nodes}/${KNODES}</span></div>`).join('')}</div>
      <div class="card"><h3>Stats</h3>${[['Resources gathered', st.gathered], ['Crops harvested', st.harvested], ['Creatures defeated', st.kills], ['Things built', st.built], ['Items sold', st.sold], ['Earned from sales', fmtMoney(st.earned)], ['PlotCoin mined', st.mined.toFixed(3)], ['Items crafted', st.crafted], ['Days survived', s.day], ['Knock-outs', st.deaths]].map(([a, b]) => `<div class="row small"><span>${a}</span><b>${typeof b === 'number' ? Math.floor(b) : b}</b></div>`).join('')}</div>`;
  },
  settings() {
    return `<div class="card"><h3>Game</h3>
      <div class="row"><span>Sound effects</span><button data-act="mute">${muted ? '🔇 Off' : '🔊 On'}</button></div>
      <div class="row" style="margin-top:6px"><span>Save game</span><button data-act="save">💾 Save now</button></div>
      <div class="row" style="margin-top:6px"><span>Controls</span><button data-act="help">❔ Show</button></div>
      <p class="muted small">The game autosaves every 20 seconds in this browser.</p></div>
      <div class="card"><h3>Danger zone</h3><button class="red" data-act="reset">Delete save &amp; restart</button></div>
      <div class="card small muted">Plot Planet MVP · single-player. Designed by Liam Medlyn.</div>`;
  },
};

function itemRow(k, buying) {
  const it = ITEMS[k];
  const n = count(k);
  if (buying) {
    const p = buyPrice(k);
    return `<div class="list-item"><span class="ic">${it.icon}</span><div class="grow"><b>${esc(it.name)}</b><span class="muted small">${fmtMoney(p)} each · you have ${n}</span></div>
      <button data-act="buy" data-k="${k}" data-n="1" ${canAfford(p) ? '' : 'disabled'}>Buy 1</button><button data-act="buy" data-k="${k}" data-n="10" ${canAfford(p * 10) ? '' : 'disabled'}>×10</button></div>`;
  }
  const p = sellPrice(k);
  return `<div class="list-item"><span class="ic">${it.icon}</span><div class="grow"><b>${esc(it.name)}</b><span class="muted small">${fmtMoney(p)} each · you have ${n}</span></div>
    <button data-act="sell" data-k="${k}" data-n="1">Sell 1</button><button class="primary" data-act="sell" data-k="${k}" data-n="${n}">All ${fmtMoney(p * n)}</button></div>`;
}

function objText(o) {
  switch (o.type) {
    case 'gather': return `Gather ${o.n} ${o.item}`;
    case 'kill': return `Defeat ${o.n} ${o.kind}s`;
    case 'harvest': return `Harvest ${o.n} times`;
    case 'earn': return `Earn $${o.n} from sales`;
    case 'build': return `Build ${o.n} things`;
    case 'stand_sale': return `Sell ${o.n} lemonades at stands`;
    case 'craft': return `Craft ${o.n} items`;
    default: return '';
  }
}

export function nodeReq(k) {
  const s = game.state, st = s.knowledge[k], d = KNOWLEDGE[k];
  const n = st.nodes;
  const level = 1 + n * 2 + st.tier * 4;
  const stat = Math.round(d.statBase * (n + 1) * (st.tier + 1) * (1 + st.tier * 0.5));
  return { level, stat, ok: s.kp >= 1 && s.level >= level && s.stats[d.stat] >= stat };
}

// ------------------------------------------------------------------ actions
const ACTIONS = {
  buy: (k, n) => buyItem(k, +n),
  sell: (k, n) => { const v = sellItem(k, +n); if (v) floatText(`+${fmtMoney(v)}`, player.pos.x, player.pos.y + 2.6, player.pos.z, '#7dff8a'); },
  buyStock: (k, n) => buyStock(k, +n),
  sellStock: (k, n) => sellStock(k, +n),
  buyCrypto: (_, n) => buyCrypto(+n),
  sellCrypto: (_, n) => sellCrypto(n === 'all' ? game.state.plc : +n),
  credit: () => {
    if (!spend(CREDIT.cost)) { toast('Not enough money', 'bad'); return; }
    game.state.card = 'credit'; toast('💳 Upgraded to a credit card!', 'good'); sfx('level');
  },
  buyPlot: (id) => game.buyPlot(id),
  secure: (id) => {
    if (!takeItem('security_wall')) return;
    game.state.plots[id].security = true;
    refreshPlotVisuals();
    game.events.emit('security');
    toast('🛡️ Security wall installed — monsters can no longer enter this plot.', 'good'); sfx('place');
  },
  goto: (id) => { const c = plotCenter(id); player.pos.set(c.x, 0.1, c.z + 12); toast(`Teleported to plot ${id} (fast travel)`); closePhone(); },
  unlock: (k) => {
    const r = nodeReq(k); if (!r.ok) return;
    game.state.kp--; game.state.knowledge[k].nodes++;
    toast(`🧠 ${KNOWLEDGE[k].name} upgraded!`, 'good'); sfx('level');
    game.events.emit('inv');
  },
  prestige: (k) => {
    const st = game.state.knowledge[k];
    st.kept += KNODES * TIERS[st.tier].mult * PRESTIGE_KEEP;
    st.tier++; st.nodes = 0;
    banner('PRESTIGE!', `${KNOWLEDGE[k].name} is now ${TIERS[st.tier].name} tier`); sfx('level');
  },
  craft: (i) => {
    const r = RECIPES[+i];
    if (!pay(r.cost)) return;
    addItem(r.out, r.n);
    game.state.stats.crafted += r.n;
    addXp(3 + Object.values(r.cost).reduce((a, b) => a + b, 0) * 0.3);
    game.events.emit('craft', r.out, r.n);
    toast(`🔨 Crafted ${r.n}× ${ITEMS[r.out].name}`, 'good'); sfx('place');
  },
  merge: (k) => {
    const { crop, tier } = ITEMS[k].seed;
    if (!takeItem(k, 2)) return;
    addItem(`seed_${crop}_${tier + 1}`, 1, true);
    toast(`🧬 Created a ${SEED_TIERS[tier + 1].name} ${CROPS[crop].name} seed!`, 'good'); sfx('harvest');
    addXp(4 * tier);
  },
  eat: (k) => eat(k),
  mute: () => setMuted(!muted),
  save: () => { save(); toast('💾 Game saved'); },
  help: () => showHelp(),
  reset: () => {
    if (!ui.resetArmed) { ui.resetArmed = true; toast('Press "Delete save" again to confirm — this cannot be undone.', 'bad'); setTimeout(() => { ui.resetArmed = false; }, 5000); return; }
    wipeSave(); game.noSave = true; location.reload();
  },
};

// ------------------------------------------------------------------ init
export function initUi() {
  game.ui = ui;
  $('hud').classList.remove('hidden');
  $('phone-back').addEventListener('click', () => { ui.app = 'home'; renderPhone(true); sfx('click'); });
  $('phone-close').addEventListener('click', closePhone);
  $('phone-body').addEventListener('click', (e) => {
    const appBtn = e.target.closest('[data-app]');
    if (appBtn) { ui.app = appBtn.dataset.app; renderPhone(true); sfx('click'); return; }
    const tab = e.target.closest('[data-tab]');
    if (tab) { const [a, t] = tab.dataset.tab.split(':'); ui.tab[a] = t; renderPhone(true); return; }
    const act = e.target.closest('[data-act]');
    if (act && !act.disabled) { ACTIONS[act.dataset.act]?.(act.dataset.k, act.dataset.n); renderPhone(); }
  });
  document.querySelector('.hot-buttons').addEventListener('click', (e) => {
    const b = e.target.closest('[data-hot]'); if (!b) return;
    const h = b.dataset.hot;
    if (h === 'build') setBuildMode(!builder.active);
    if (h === 'phone') ui.phoneOpen && ui.app !== 'inv' ? closePhone() : openApp('home');
    if (h === 'inv') ui.phoneOpen && ui.app === 'inv' ? closePhone() : openApp('inv');
    if (h === 'help') showHelp();
  });
  $('buildbar').addEventListener('click', (e) => {
    const c = e.target.closest('[data-bcat]');
    if (c) { buildCat = c.dataset.bcat; setDemolish(false); const first = Object.entries(BUILDS).find(([, d]) => d.cat === buildCat); if (first) builder.type = first[0]; renderBuildBar(); return; }
    if (e.target.closest('[data-bdemo]')) { setDemolish(!builder.demolish); renderBuildBar(); return; }
    const b = e.target.closest('[data-build]');
    if (b) { builder.type = b.dataset.build; setDemolish(false); renderBuildBar(); sfx('click'); }
  });
  // stop clicks on UI from reaching the game
  for (const id of ['phone', 'buildbar', 'hotbar', 'stats', 'quest-tracker', 'minimap-wrap']) $(id).addEventListener('pointerdown', (e) => e.stopPropagation());

  game.events.on('inv', () => { renderRes(); if (builder.active) renderBuildBar(); if (ui.phoneOpen) renderPhone(); });
  game.events.on('money', () => { if (builder.active) renderBuildBar(); if (ui.phoneOpen && !['crypto', 'stocks'].includes(ui.app)) renderPhone(); });
  game.events.on('buildMode', renderBuildBar);
  game.events.on('questProgress', renderQuestTracker);
  game.events.on('itemGained', (k, n) => {
    floatText(`+${n} ${ITEMS[k]?.icon || ''}`, player.pos.x, player.pos.y + 2.3, player.pos.z, '#fff');
    sfx('pickup');
  });
  game.events.on('levelUp', (l) => {
    banner(`Level ${l}!`, '+1 Knowledge Point · fully healed');
    player.hp = maxHp();
    sfx('level');
    const unlocks = Object.values(BUILDS).filter((d) => d.level === l).map((d) => d.name);
    if (unlocks.length) toast(`🔓 Unlocked: ${unlocks.join(', ')}`, 'good');
    renderQuestTracker();
  });
  game.events.on('hurt', () => { const v = $('vignette'); v.classList.add('hurt'); setTimeout(() => v.classList.remove('hurt'), 200); });
  renderRes();
  renderQuestTracker();
  setInterval(renderQuestTracker, 2000);
}

export function uiKey(code) {
  if (code === 'Escape') { closeAll(); return; }
  if (ui.modalOpen) return;
  if (code === 'KeyP') { ui.phoneOpen ? closePhone() : openApp('home'); }
  if (code === 'KeyI') { ui.phoneOpen && ui.app === 'inv' ? closePhone() : openApp('inv'); }
  if (code === 'KeyK') openApp('skills');
  if (code === 'KeyJ') openApp('quests');
  if (code === 'KeyH') showHelp();
  if (code === 'KeyB') setBuildMode(!builder.active);
  if (builder.active) {
    if (code === 'KeyR') { builder.rot = (builder.rot + 1) % 4; }
    if (code === 'KeyX') { setDemolish(!builder.demolish); renderBuildBar(); }
  }
  const num = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4 }[code];
  if (num !== undefined && ui.foodSlots?.[num]) eat(ui.foodSlots[num]);
}
