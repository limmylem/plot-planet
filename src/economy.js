// Market prices, stocks, PlotCoin and daily bills.
import { game } from './game.js';
import { ITEMS, STOCKS, CRYPTO, ELECTRIC_PRICE, WATER_PRICE, PLOT_TAX, CREDIT } from './config.js';
import { addItem, takeItem, count, spend, earn, canAfford, kEffect, fmtMoney } from './state.js';
import { sfx } from './audio.js';

export const market = { factors: {}, stocks: {}, crypto: { price: CRYPTO.price, hist: [] }, t: 0, news: [] };

export function initEconomy() {
  for (const k of Object.keys(ITEMS)) market.factors[k] = 0.9 + Math.random() * 0.2;
  for (const s of STOCKS) {
    let p = s.price; const hist = [];
    for (let i = 0; i < 60; i++) { p *= 1 + (Math.random() - 0.5) * s.vol * 2 + s.drift; hist.push(p); }
    market.stocks[s.id] = { ...s, price: p, hist };
  }
  let p = CRYPTO.price;
  for (let i = 0; i < 60; i++) { p *= 1 + (Math.random() - 0.5) * CRYPTO.vol * 2; market.crypto.hist.push(p); }
  market.crypto.price = p;
}

export const buyPrice = (k) => Math.max(1, Math.round(ITEMS[k].price * market.factors[k] * 100) / 100);
export const sellPrice = (k) => Math.max(0.5, Math.round(ITEMS[k].price * market.factors[k] * 0.75 * (1 + kEffect('business')) * 100) / 100);

export function buyItem(k, n = 1) {
  const cost = buyPrice(k) * n;
  if (!canAfford(cost)) { game.ui.toast('Not enough money', 'bad'); sfx('error'); return false; }
  spend(cost); addItem(k, n, true);
  market.factors[k] = Math.min(1.6, market.factors[k] * (1 + 0.003 * n));
  sfx('coin');
  return true;
}
export function sellItem(k, n = 1) {
  n = Math.min(n, count(k));
  if (n <= 0) return false;
  const value = sellPrice(k) * n;
  takeItem(k, n);
  earn(value, true);
  game.state.stats.sold += n;
  market.factors[k] = Math.max(0.55, market.factors[k] * (1 - 0.004 * n));
  game.events.emit('sell', k, n, value);
  sfx('coin');
  return value;
}

export function buyStock(id, n) {
  const s = market.stocks[id];
  const cost = s.price * n;
  if (!canAfford(cost)) { game.ui.toast('Not enough money', 'bad'); return; }
  spend(cost);
  game.state.stocks[id] = (game.state.stocks[id] || 0) + n;
  s.price *= 1 + 0.002 * n;
  sfx('coin');
}
export function sellStock(id, n) {
  const have = game.state.stocks[id] || 0;
  n = Math.min(n, have); if (!n) return;
  const s = market.stocks[id];
  earn(s.price * n);
  game.state.stocks[id] = have - n;
  s.price *= 1 - 0.002 * n;
  sfx('coin');
}
export function buyCrypto(amount) {
  const cost = amount * market.crypto.price;
  if (!canAfford(cost)) { game.ui.toast('Not enough money', 'bad'); return; }
  spend(cost); game.state.plc += amount; sfx('coin');
}
export function sellCrypto(amount) {
  amount = Math.min(amount, game.state.plc);
  if (amount <= 0) return;
  game.state.plc -= amount;
  earn(amount * market.crypto.price);
  sfx('coin');
}

const NEWS = [
  ['PLOT', 1.08, 'Plotco Realty announces new island plots!'],
  ['PLOT', 0.93, 'Housing slowdown hits Plotco Realty'],
  ['LEAF', 1.12, 'Record harvest season for Greenleaf Farms'],
  ['LEAF', 0.9, 'Crop blight scare at Greenleaf Farms'],
  ['IRON', 1.1, 'Ironworks wins rocket parts contract'],
  ['IRON', 0.92, 'Ironworks factory power outage'],
  ['FIZZ', 1.2, 'Lemonade craze sweeps Greenhaven!'],
  ['FIZZ', 0.85, 'Fizz Lemonade recall: too sour'],
  ['PLC', 1.15, 'Whale buys a mountain of PlotCoin'],
  ['PLC', 0.86, 'PlotCoin exchange hiccup, prices slide'],
];

export function updateEconomy(dt) {
  market.t += dt;
  if (market.t < 4) return;
  market.t = 0;
  for (const k of Object.keys(market.factors)) {
    const f = market.factors[k];
    market.factors[k] = Math.min(1.5, Math.max(0.6, f + (1 - f) * 0.03 + (Math.random() - 0.5) * 0.04));
  }
  for (const s of Object.values(market.stocks)) {
    s.price = Math.max(1, s.price * (1 + (Math.random() - 0.5) * s.vol + s.drift));
    s.hist.push(s.price); if (s.hist.length > 90) s.hist.shift();
  }
  const c = market.crypto;
  c.price = Math.max(5, c.price * (1 + (Math.random() - 0.5) * CRYPTO.vol + (CRYPTO.price - c.price) * 0.0004));
  c.hist.push(c.price); if (c.hist.length > 90) c.hist.shift();
  if (Math.random() < 0.06) {
    const [id, mult, text] = NEWS[Math.floor(Math.random() * NEWS.length)];
    if (id === 'PLC') c.price *= mult; else market.stocks[id].price *= mult;
    market.news.unshift({ text, day: game.state.day, up: mult > 1 });
    market.news.length = Math.min(market.news.length, 8);
    game.ui.toast(`📰 ${text}`, mult > 1 ? 'good' : 'bad');
  }
}

export function portfolioValue() {
  let v = 0;
  for (const [id, n] of Object.entries(game.state.stocks)) v += (market.stocks[id]?.price || 0) * n;
  return v;
}

// Called once per in-game day at dawn.
export function chargeBills() {
  const s = game.state;
  const plots = Object.values(s.plots).filter((p) => p.owner === 'me').length;
  const bill = {
    'Water': Math.round(s.usage.water * WATER_PRICE + plots * 1),
    'Electricity': Math.round(s.usage.power * ELECTRIC_PRICE),
    'Property tax': plots * PLOT_TAX,
    'Card fee': s.card === 'credit' ? CREDIT.fee : 0,
    'Credit interest': s.money < 0 ? Math.round(-s.money * CREDIT.interest) : 0,
  };
  const total = Object.values(bill).reduce((a, b) => a + b, 0);
  s.money -= total;
  s.usage.water = 0; s.usage.power = 0;
  s.lastBill = { day: s.day, items: bill, total };
  game.events.emit('money', -total);
  game.ui.toast(`🧾 Daily bills: ${fmtMoney(total)} (phone → Bank)`, total > 0 ? 'bad' : '');
  if (s.money < -(s.card === 'credit' ? CREDIT.limit : 0)) {
    game.ui.toast('⚠️ You are in debt! Sell items to pay it back.', 'bad');
  }
}
