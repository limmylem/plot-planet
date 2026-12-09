// ---------------------------------------------------------------------------
// Plot Planet - static game data. Tweak balance here.
// ---------------------------------------------------------------------------

// City layout (world units). A 5x5 grid of 20x20 plots with 8-wide streets
// (2 sidewalk + 4 asphalt + 2 sidewalk) between and around them.
export const PLOT = 20;
export const CELL = 28;          // plot + street
export const GRID = 5;
export const CITY = 74;          // half-size of the city incl. outer street
export const TILE = 2;           // build grid cell size
export const CITY_NAME = 'Greenhaven';

export const DAY_LENGTH = 300;   // real seconds for one in-game day (night runs 2x faster)

export const STARTER = {
  money: 1000,
  plot: '1,2',
  items: { wood: 100, security_wall: 1, seed_wheat_1: 4, seed_carrot_1: 2 },
};

// --- Items --------------------------------------------------------------------
// price = market buy price. Selling pays ~75% (more with Business knowledge).
export const ITEMS = {
  wood:      { name: 'Wood',      icon: '🪵', price: 4,  cat: 'Materials' },
  stone:     { name: 'Stone',     icon: '🪨', price: 5,  cat: 'Materials' },
  metal:     { name: 'Metal',     icon: '🔩', price: 18, cat: 'Materials' },
  crystal:   { name: 'Crystal',   icon: '💎', price: 60, cat: 'Materials' },
  goo:       { name: 'Monster Goo', icon: '🟢', price: 8, cat: 'Loot', noBuy: true },
  bone:      { name: 'Bone',      icon: '🦴', price: 6,  cat: 'Loot', noBuy: true },
  meat:      { name: 'Meat',      icon: '🥩', price: 10, cat: 'Food', heal: 15 },
  wool:      { name: 'Wool',      icon: '🧶', price: 12, cat: 'Animal' },
  feather:   { name: 'Feather',   icon: '🪶', price: 5,  cat: 'Animal' },
  egg:       { name: 'Egg',       icon: '🥚', price: 7,  cat: 'Food', heal: 10 },
  wheat:     { name: 'Wheat',     icon: '🌾', price: 6,  cat: 'Crops' },
  carrot:    { name: 'Carrot',    icon: '🥕', price: 9,  cat: 'Crops', heal: 8 },
  lemon:     { name: 'Lemon',     icon: '🍋', price: 7,  cat: 'Crops' },
  pumpkin:   { name: 'Pumpkin',   icon: '🎃', price: 40, cat: 'Crops' },
  lemonade:  { name: 'Lemonade',  icon: '🧃', price: 9,  cat: 'Food', heal: 10 },
  bread:     { name: 'Bread',     icon: '🍞', price: 20, cat: 'Food', heal: 40 },
  golden_stew: { name: 'Supercharged Stew', icon: '🍲', price: 150, cat: 'Food', heal: 100,
                 boost: { id: 'xp2', name: '2x XP', secs: 300 }, noBuy: true },
  night_soup: { name: 'Supercharged Strength Soup', icon: '🥣', price: 120, cat: 'Food', heal: 60,
                 boost: { id: 'str', name: '+50% Damage', secs: 300 }, noBuy: true },
  wood_sword:    { name: 'Wooden Sword',  icon: '🗡️', price: 40,  cat: 'Tools', noBuy: true, dmg: 16 },
  stone_pickaxe: { name: 'Stone Pickaxe', icon: '⛏️', price: 50,  cat: 'Tools', noBuy: true },
  iron_axe:      { name: 'Iron Axe',      icon: '🪓', price: 160, cat: 'Tools', noBuy: true },
  iron_sword:    { name: 'Iron Sword',    icon: '⚔️', price: 220, cat: 'Tools', noBuy: true, dmg: 30 },
  security_wall: { name: 'Security Wall Kit', icon: '🛡️', price: 900, cat: 'Security' },
};

// --- Crops & seeds ------------------------------------------------------------
export const CROPS = {
  wheat:   { name: 'Wheat',   grow: 40,  yield: 3, seedPrice: 10, color: 0xe8c547 },
  carrot:  { name: 'Carrot',  grow: 60,  yield: 2, seedPrice: 18, color: 0xf08a24 },
  lemon:   { name: 'Lemon',   grow: 90,  yield: 4, seedPrice: 25, color: 0xf7e03c, level: 2 },
  pumpkin: { name: 'Pumpkin', grow: 130, yield: 1, seedPrice: 60, color: 0xe8771e, level: 4 },
};
// Merging two seeds of one tier gives one seed of the next tier.
export const SEED_TIERS = [
  null,
  { name: 'Common',    color: '#b9c2a6', yield: 1,   speed: 1.0  },
  { name: 'Rare',      color: '#4aa3ff', yield: 2,   speed: 0.85 },
  { name: 'Epic',      color: '#b56cff', yield: 3,   speed: 0.7  },
  { name: 'Legendary', color: '#ffb02e', yield: 5,   speed: 0.55 },
];
for (const [k, c] of Object.entries(CROPS)) {
  for (let t = 1; t <= 4; t++) {
    ITEMS[`seed_${k}_${t}`] = {
      name: `${SEED_TIERS[t].name} ${c.name} Seed`, icon: '🌱', cat: 'Seeds',
      price: Math.round(c.seedPrice * Math.pow(2.6, t - 1)), noBuy: t > 1, seed: { crop: k, tier: t },
    };
  }
}

// --- Buildables ---------------------------------------------------------------
// size = footprint in build cells (2x2 units each). level = required player level.
export const BUILDS = {
  soil:       { name: 'Farm Soil',     cat: 'Farm',     cost: { wood: 3 },                    size: [1, 1], desc: 'Plant seeds here. Press E to plant / harvest.' },
  coop:       { name: 'Chicken Coop',  cat: 'Farm',     cost: { wood: 20, money: 150 },       size: [2, 2], solid: true, level: 2, desc: 'Chickens lay eggs and drop feathers. Press E to collect.' },
  wall_wood:  { name: 'Wood Wall',     cat: 'Build',    cost: { wood: 4 },                    size: [1, 1], solid: true, thin: true },
  wall_stone: { name: 'Stone Wall',    cat: 'Build',    cost: { stone: 4 },                   size: [1, 1], solid: true, thin: true },
  fence:      { name: 'Fence',         cat: 'Build',    cost: { wood: 2 },                    size: [1, 1], solid: true, thin: true },
  floor_wood: { name: 'Wood Floor',    cat: 'Build',    cost: { wood: 2 },                    size: [1, 1] },
  path:       { name: 'Stone Path',    cat: 'Build',    cost: { stone: 2 },                   size: [1, 1] },
  campfire:   { name: 'Campfire',      cat: 'Build',    cost: { wood: 8, stone: 4 },          size: [1, 1], solid: true, desc: 'Cosy! Heals you when nearby and lights up the night.' },
  lamp:       { name: 'Lamp Post',     cat: 'Build',    cost: { metal: 2, stone: 1 },         size: [1, 1], solid: true },
  tree:       { name: 'Planted Tree',  cat: 'Build',    cost: { wood: 5, money: 20 },         size: [1, 1], solid: true },
  house:      { name: 'Small House',   cat: 'Build',    cost: { wood: 60, stone: 30, money: 300 }, size: [3, 3], solid: true, level: 3, desc: 'Press E at night to sleep until morning.' },
  workbench:  { name: 'Workbench',     cat: 'Craft',    cost: { wood: 15, stone: 5 },         size: [1, 1], solid: true, desc: 'Stand near it to use advanced crafting recipes.' },
  stand:      { name: 'Lemonade Stand', cat: 'Business', cost: { wood: 10, money: 50 },       size: [1, 1], solid: true, sidewalk: true, desc: 'Walkway business! Stock it with lemonade; passers-by buy it. Can go on sidewalks.' },
  generator:  { name: 'Generator',     cat: 'Power',    cost: { metal: 10, stone: 10, money: 200 }, size: [1, 1], solid: true, level: 4, power: 10, desc: 'Supplies 10 power. You pay electricity for power used.' },
  solar:      { name: 'Solar Panel',   cat: 'Power',    cost: { metal: 6, crystal: 2, money: 150 }, size: [1, 1], solid: true, level: 6, power: 4, solar: true, desc: '4 free power during the day.' },
  pc:         { name: 'Mining PC',     cat: 'Crypto',   cost: { metal: 5, money: 300 },        size: [1, 1], solid: true, level: 4, draw: 2, rate: 1, desc: 'Mines PlotCoin when powered (2 power).' },
  rig:        { name: 'Mining Rig',    cat: 'Crypto',   cost: { metal: 20, crystal: 3, money: 1200 }, size: [2, 1], solid: true, level: 8, draw: 5, rate: 4, desc: 'Special PC: 4x mining speed (5 power).' },
};
export const MINE_RATE = 0.0012;      // PLC per second per rate unit
export const ELECTRIC_PRICE = 3;      // $ per power unit per day
export const WATER_PRICE = 1.5;       // $ per crop watered
export const PLOT_TAX = 6;            // $ per owned plot per day
export const CREDIT = { fee: 10, limit: 2000, interest: 0.02, level: 3, cost: 500 };

// --- Crafting -----------------------------------------------------------------
export const RECIPES = [
  { out: 'lemonade', n: 3, cost: { lemon: 2 } },
  { out: 'bread', n: 1, cost: { wheat: 3 } },
  { out: 'wood_sword', n: 1, cost: { wood: 10 }, bench: true, once: true },
  { out: 'stone_pickaxe', n: 1, cost: { wood: 6, stone: 8 }, bench: true, once: true },
  { out: 'iron_axe', n: 1, cost: { wood: 4, metal: 8 }, bench: true, once: true, level: 3 },
  { out: 'iron_sword', n: 1, cost: { wood: 4, metal: 12 }, bench: true, once: true, level: 4 },
  { out: 'golden_stew', n: 1, cost: { carrot: 4, wheat: 4, crystal: 1 }, bench: true, level: 3 },
  { out: 'night_soup', n: 1, cost: { meat: 3, goo: 3, crystal: 1 }, bench: true, level: 3 },
  { out: 'security_wall', n: 1, cost: { metal: 25, crystal: 5 }, bench: true, level: 5 },
];

// --- Knowledge tree -----------------------------------------------------------
// Each branch has 5 nodes per tier. Finishing a tier lets you Prestige:
// the branch resets but the next tier is stronger (Bronze → Silver → Gold → Platinum).
export const TIERS = [
  { name: 'Bronze', mult: 1, color: '#cd7f32' },
  { name: 'Silver', mult: 1.5, color: '#c0c7d0' },
  { name: 'Gold', mult: 2, color: '#ffcf3f' },
  { name: 'Platinum', mult: 3, color: '#9be7ff' },
];
export const KNOWLEDGE = {
  gathering:   { name: 'Gathering',   icon: '🪓', stat: 'gathered',  statName: 'resources gathered', statBase: 20,  per: 0.15, desc: '+15% resources from trees, rocks & ores' },
  farming:     { name: 'Farming',     icon: '🌾', stat: 'harvested', statName: 'crops harvested',    statBase: 3,   per: 0.10, desc: '+10% crop yield & 8% faster growth' },
  combat:      { name: 'Combat',      icon: '⚔️', stat: 'kills',     statName: 'creatures defeated', statBase: 3,   per: 0.10, desc: '+10% damage & +10 max HP' },
  business:    { name: 'Business',    icon: '💼', stat: 'earned',    statName: '$ earned from sales', statBase: 250, per: 0.06, desc: '+6% sell prices & lemonade tips' },
  engineering: { name: 'Engineering', icon: '⚙️', stat: 'built',     statName: 'things built',       statBase: 8,   per: 0.15, desc: '+15% crypto mining & +1 generator power' },
};
export const KNODES = 5;
export const PRESTIGE_KEEP = 0.4; // fraction of a finished tier's power you keep after prestige

// --- Quests -------------------------------------------------------------------
export const STORY = [
  { id: 's1', title: 'Welcome to Plot Planet', text: 'Visit Mayor Bloom at the Town Plaza (centre of the city) and press E.', obj: { type: 'talk', npc: 'mayor', n: 1 }, reward: { money: 100, xp: 20 } },
  { id: 's2', title: 'Secure your plot', text: 'Open your phone (P) → Plots and install the Security Wall from your starter gift.', obj: { type: 'security', n: 1 }, reward: { xp: 20 } },
  { id: 's3', title: 'Timber!', text: 'Chop trees outside the city to collect 15 wood. (Left click near a tree)', obj: { type: 'gather', item: 'wood', n: 15 }, reward: { money: 50, xp: 30 } },
  { id: 's4', title: 'Green thumb', text: 'Press B to build. Place 2 Farm Soil on your plot.', obj: { type: 'build', build: 'soil', n: 2 }, reward: { xp: 25, items: { seed_wheat_1: 2 } } },
  { id: 's5', title: 'Plant it', text: 'Walk to your soil and press E to plant seeds.', obj: { type: 'plant', n: 2 }, reward: { xp: 25 } },
  { id: 's6', title: 'Harvest time', text: 'Wait for crops to grow, then press E to harvest them.', obj: { type: 'harvest', n: 2 }, reward: { money: 80, xp: 40 } },
  { id: 's7', title: 'Open for trade', text: 'Sell 10 items on the Market app on your phone.', obj: { type: 'sell', n: 10 }, reward: { money: 100, xp: 40 } },
  { id: 's8', title: 'Rock solid', text: 'Mine 15 stone from rocks in the wild.', obj: { type: 'gather', item: 'stone', n: 15 }, reward: { xp: 40, items: { seed_lemon_1: 3 } } },
  { id: 's9', title: 'Tooling up', text: 'Build a Workbench and craft a Wooden Sword (phone → Craft).', obj: { type: 'craft', item: 'wood_sword', n: 1 }, reward: { xp: 50 } },
  { id: 's10', title: 'Things that go bump', text: 'Monsters roam at night everywhere except plots. Defeat 3.', obj: { type: 'kill', kind: 'monster', n: 3 }, reward: { money: 200, xp: 80 } },
  { id: 's11', title: 'When life gives you lemons', text: 'Place a Lemonade Stand (sidewalks are fine!), stock it and sell 5 lemonades.', obj: { type: 'stand_sale', n: 5 }, reward: { money: 150, xp: 80 } },
  { id: 's12', title: 'Pickaxe pioneer', text: 'Craft a Stone Pickaxe and mine 5 metal from ore rocks in the western hills.', obj: { type: 'gather', item: 'metal', n: 5 }, reward: { money: 150, xp: 100 } },
  { id: 's13', title: 'Digital gold', text: 'Build a Generator and a Mining PC to mine PlotCoin.', obj: { type: 'build', build: 'pc', n: 1 }, reward: { money: 300, xp: 150 } },
  { id: 's14', title: 'Land baron', text: 'Buy a second plot (phone → Plots, or walk to a FOR SALE sign).', obj: { type: 'buy_plot', n: 1 }, reward: { money: 500, xp: 200 } },
  { id: 's15', title: 'Rising star', text: 'Reach level 10.', obj: { type: 'level', n: 10 }, reward: { money: 2000, xp: 0, items: { seed_pumpkin_2: 2 } } },
];

export const DAILY_POOL = [
  { title: 'Lumberjack', obj: { type: 'gather', item: 'wood', n: 40 }, reward: { money: 120, xp: 60 } },
  { title: 'Stone cold', obj: { type: 'gather', item: 'stone', n: 30 }, reward: { money: 120, xp: 60 } },
  { title: 'Night watch', obj: { type: 'kill', kind: 'monster', n: 5 }, reward: { money: 200, xp: 100 } },
  { title: 'Hunter', obj: { type: 'kill', kind: 'animal', n: 3 }, reward: { money: 90, xp: 50 } },
  { title: 'Farmhand', obj: { type: 'harvest', n: 6 }, reward: { money: 150, xp: 70 } },
  { title: 'Trader', obj: { type: 'earn', n: 300 }, reward: { money: 100, xp: 60 } },
  { title: 'Builder', obj: { type: 'build', build: '*', n: 8 }, reward: { money: 100, xp: 60 } },
  { title: 'Lemonade rush', obj: { type: 'stand_sale', n: 10 }, reward: { money: 150, xp: 70 } },
  { title: 'Crafter', obj: { type: 'craft', item: '*', n: 3 }, reward: { money: 80, xp: 50 } },
];

// --- Stocks & crypto ----------------------------------------------------------
export const STOCKS = [
  { id: 'PLOT', name: 'Plotco Realty',     price: 120, vol: 0.02,  drift: 0.0008 },
  { id: 'LEAF', name: 'Greenleaf Farms',   price: 45,  vol: 0.03,  drift: 0.0005 },
  { id: 'IRON', name: 'Ironworks Inc.',    price: 80,  vol: 0.025, drift: 0.0003 },
  { id: 'FIZZ', name: 'Fizz Lemonade Co.', price: 18,  vol: 0.05,  drift: 0.0010 },
];
export const CRYPTO = { id: 'PLC', name: 'PlotCoin', price: 220, vol: 0.06 };

export function xpForLevel(l) { return Math.round(60 * Math.pow(l, 1.55)); }
