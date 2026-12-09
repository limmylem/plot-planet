// Player/game state, persistence and core helpers (inventory, money, XP, knowledge).
import { game } from './game.js';
import { ITEMS, STARTER, KNOWLEDGE, TIERS, CREDIT, xpForLevel } from './config.js';

const SAVE_KEY = 'plot-planet-save-v1';

export function newState(name) {
  const knowledge = {};
  for (const k of Object.keys(KNOWLEDGE)) knowledge[k] = { tier: 0, nodes: 0, kept: 0 };
  return {
    version: 1,
    name: name || 'Player One',
    created: Date.now(),
    money: 0,
    plc: 0,                 // PlotCoin
    card: 'debit',
    inv: {},
    xp: 0,
    level: 1,
    kp: 0,                  // knowledge points
    knowledge,
    stats: { gathered: 0, harvested: 0, kills: 0, earned: 0, built: 0, mined: 0, crafted: 0, planted: 0, sold: 0, deaths: 0 },
    plots: {},              // id -> { owner: 'me' | 'npc' | 'city' | null, security: bool, price }
    builds: [],             // { id, type, x, z, rot, plot, data }
    nextId: 1,
    day: 1,
    tod: 0.3,               // time of day 0..1 (0 = midnight)
    clock: 0,               // game seconds elapsed (drives crops etc.)
    usage: { water: 0, power: 0 },
    quests: { story: 0, progress: 0, daily: [], dailyDay: 0 },
    stocks: {},             // id -> shares
    boosts: {},             // id -> expiry (clock)
    player: { x: -28, z: 10, hp: 100 },
    gifted: false,
    log: [],
  };
}

export function grantStarter(s) {
  s.money += STARTER.money;
  for (const [k, n] of Object.entries(STARTER.items)) s.inv[k] = (s.inv[k] || 0) + n;
  s.gifted = true;
}

export function save() {
  const s = game.state;
  if (!s) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch (e) { console.warn('save failed', e); }
}
export function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    // merge defaults for forward compatibility
    const d = newState(s.name);
    for (const k of Object.keys(d)) if (s[k] === undefined) s[k] = d[k];
    for (const k of Object.keys(d.stats)) if (s.stats[k] === undefined) s.stats[k] = 0;
    for (const k of Object.keys(d.knowledge)) if (!s.knowledge[k]) s.knowledge[k] = d.knowledge[k];
    return s;
  } catch (e) { console.warn('load failed', e); return null; }
}
export function wipeSave() { try { localStorage.removeItem(SAVE_KEY); } catch { /* storage unavailable */ } }
export function hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch { return false; } }

// ---- inventory ----
export const has = (item, n = 1) => (game.state.inv[item] || 0) >= n;
export const count = (item) => game.state.inv[item] || 0;
export function addItem(item, n = 1, quiet = false) {
  const s = game.state;
  s.inv[item] = (s.inv[item] || 0) + n;
  if (s.inv[item] <= 0) delete s.inv[item];
  if (!quiet && n > 0) game.events.emit('itemGained', item, n);
  game.events.emit('inv');
}
export function takeItem(item, n = 1) {
  if (!has(item, n)) return false;
  addItem(item, -n, true);
  return true;
}

// ---- money ----
export const creditLimit = () => (game.state.card === 'credit' ? CREDIT.limit : 0);
export const canAfford = (amt) => game.state.money - amt >= -creditLimit() - 1e-6;
export function spend(amt) {
  if (!canAfford(amt)) return false;
  game.state.money -= amt;
  game.events.emit('money', -amt);
  return true;
}
export function earn(amt, fromSale = false) {
  game.state.money += amt;
  if (fromSale) { game.state.stats.earned += amt; game.events.emit('earn', amt); }
  game.events.emit('money', amt);
}

// Cost objects look like { wood: 4, money: 50 }
export function canPay(cost) {
  for (const [k, n] of Object.entries(cost)) {
    if (k === 'money') { if (!canAfford(n)) return false; }
    else if (!has(k, n)) return false;
  }
  return true;
}
export function pay(cost) {
  if (!canPay(cost)) return false;
  for (const [k, n] of Object.entries(cost)) {
    if (k === 'money') spend(n); else takeItem(k, n);
  }
  return true;
}
export function costText(cost) {
  return Object.entries(cost)
    .map(([k, n]) => (k === 'money' ? `$${n}` : `${n} ${ITEMS[k]?.icon || k}`))
    .join('  ');
}

// ---- XP & levels ----
export function boostActive(id) { return (game.state.boosts[id] || 0) > game.state.clock; }
export function addXp(n) {
  const s = game.state;
  if (boostActive('xp2')) n *= 2;
  s.xp += Math.round(n);
  let lvl = false;
  while (s.xp >= xpForLevel(s.level)) {
    s.xp -= xpForLevel(s.level);
    s.level += 1; s.kp += 1; lvl = true;
    game.events.emit('levelUp', s.level);
  }
  game.events.emit('xp', n, lvl);
}

// ---- knowledge ----
export function kLevels(branch) {
  const k = game.state.knowledge[branch];
  return k.nodes * TIERS[k.tier].mult + k.kept;
}
export function kEffect(branch) { return kLevels(branch) * KNOWLEDGE[branch].per; }

export function fmtMoney(n) {
  const neg = n < 0; n = Math.abs(n);
  const s = n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'k' : n.toFixed(n % 1 ? 2 : 0);
  return (neg ? '-$' : '$') + s;
}
