# 🪐 Plot Planet

A 3D low-poly plot-building, farming and trading game. This is the **single-player MVP**; multiplayer comes later.

Designed by **Liam Medlyn**. Built with [Three.js](https://threejs.org/) and [Vite](https://vitejs.dev/). All models are made in code (no asset files): flat-shaded, faceted shapes in a warm pastel palette.

## Play

```bash
npm install
```

```bash
npm run dev
```

Then open the address Vite prints (usually http://localhost:5173). `npm run build` makes a static copy in `dist/` that you can host anywhere.

## Controls

| Key | Action |
| --- | --- |
| W A S D | Move (Shift sprint, Space jump) |
| Right-drag / Q / Z | Rotate camera · mouse wheel zooms |
| Left click | Chop trees, mine rocks, attack creatures |
| E | Interact: plant, harvest, talk, buy plots, sleep… |
| B | Build mode (click to place, R rotate, X demolish) |
| P | Phone (market, stocks, crypto, bank, plots, skills…) |
| I / K / J | Inventory / Knowledge tree / Quests |
| 1–5 | Eat food from the hotbar |
| Esc | Close menus |

## What's in the MVP

From the design doc, these features are playable now:

- **Starter gift**: $1,000, a plot, a phone, a security wall, a debit card and 100 wood (plus a few seeds).
- **Plots**: a 5×5 city grid with roads and sidewalks. Buy more plots (including a prebuilt one); NPC-owned plots have houses.
- **Building**: farm soil, walls, fences, floors, paths, lamps, trees, a campfire, a house, a workbench, a chicken coop, generators, solar panels, mining PCs and rigs. Some unlock at higher levels.
- **Farming**: wheat, carrots, lemons and pumpkins. **Merge seeds** in the Seed Lab (Common → Rare → Epic → Legendary) for faster growth and bigger yields.
- **Animals**: sheep, cows and chickens roam the wild; the chicken coop lays eggs.
- **Market**: buy and sell materials, seeds, food and loot. Prices move with supply and demand.
- **Stocks and crypto**: trade four companies and PlotCoin (PLC), with news events that move prices.
- **Crypto mining**: power a Mining PC or Mining Rig with a generator or solar panels.
- **Bank**: a debit card that upgrades to a credit card, and daily bills for water, electricity and property tax.
- **Walkway business**: a lemonade stand (it can go on a sidewalk). Passing NPCs buy your lemonade.
- **Plot security**: monsters spawn at night everywhere except on plots; the security wall keeps them out.
- **Knowledge tree**: Gathering, Farming, Combat, Business and Engineering. Nodes cost knowledge points and need stats. **Prestige** a branch to move up a tier (Bronze → Silver → Gold → Platinum, up to 3× power).
- **Crafting**: tools, swords, food, and supercharged food with timed boosts (2× XP, +50% damage).
- **Story quests** (15 chapters) and **daily timed quests**.
- **Biomes**: Canyon Forest, Sunscorch Desert, Frostpeak Tundra and Copper Hills, with ores and crystals.
- **Day/night cycle**: sleep in your house to skip the night.
- **Profile** with stats. Progress autosaves in your browser.

## Roadmap (not in the MVP yet)

Multiplayer (buying, sharing and renting plots between players, proximity and party chat, PvP arenas and leagues, betting), VR, vehicles and roads, the blueprint and building market, business licences and portals, robots, pets, caves, other planets and rockets, island and storage plots, landmarks, billboards for rent, in-game social media, fundraisers, painting, music, in-game programming, passes, laws and cities, and the companion app.

## Code layout

```
src/
  main.js       renderer, lighting, day/night, game loop, plot setup
  config.js     all balance data: items, builds, crops, recipes, knowledge, quests
  state.js      save/load, inventory, money, XP, knowledge effects
  world.js      terrain, biomes, city grid, plaza, harvestable nature, scatter
  models.js     every 3D model, built in code
  player.js     character controller and third-person camera
  builds.js     build mode, farming, power, mining, businesses
  creatures.js  animals, monsters, pedestrians, combat and gathering
  economy.js    market, stocks, crypto, daily bills
  quests.js     story and daily quests
  ui.js         HUD, phone apps, modals
  physics.js    simple 2D collision
  audio.js      sound effects generated in code
```
