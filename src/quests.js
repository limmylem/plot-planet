// Story quest line + rotating daily (timed) quests.
import { game } from './game.js';
import { STORY, DAILY_POOL } from './config.js';
import { addItem, addXp, earn } from './state.js';
import { sfx } from './audio.js';

export function currentStory() { return STORY[game.state.quests.story] || null; }

function matches(obj, ev, a, b) {
  switch (obj.type) {
    case 'gather': return ev === 'gather' && a === obj.item ? b : 0;
    case 'build': return ev === 'build' && (obj.build === '*' || a === obj.build) ? 1 : 0;
    case 'plant': return ev === 'plant' ? 1 : 0;
    case 'harvest': return ev === 'harvest' ? 1 : 0;
    case 'sell': return ev === 'sell' ? b : 0;
    case 'craft': return ev === 'craft' && (obj.item === '*' || a === obj.item) ? b : 0;
    case 'kill': return ev === 'kill' && a === obj.kind ? 1 : 0;
    case 'stand_sale': return ev === 'stand_sale' ? 1 : 0;
    case 'buy_plot': return ev === 'buy_plot' ? 1 : 0;
    case 'talk': return ev === 'talk' && a === obj.npc ? 1 : 0;
    case 'security': return ev === 'security' ? 1 : 0;
    case 'earn': return ev === 'earn' ? Math.round(a) : 0;
    default: return 0;
  }
}

export function giveReward(r) {
  if (r.money) earn(r.money);
  if (r.xp) addXp(r.xp);
  if (r.items) for (const [k, n] of Object.entries(r.items)) addItem(k, n, true);
}

export function rewardText(r) {
  const parts = [];
  if (r.money) parts.push(`$${r.money}`);
  if (r.xp) parts.push(`${r.xp} XP`);
  if (r.items) parts.push(Object.entries(r.items).map(([k, n]) => `${n}× ${k.replace(/_/g, ' ')}`).join(', '));
  return parts.join(' · ');
}

function completeStory() {
  const q = currentStory();
  const s = game.state.quests;
  giveReward(q.reward);
  game.ui.toast(`✅ Quest complete: ${q.title}`, 'good');
  game.ui.banner('Quest complete!', `${q.title} — ${rewardText(q.reward)}`);
  sfx('quest');
  s.story++; s.progress = 0;
  checkLevelQuest();
}

function checkLevelQuest() {
  const q = currentStory();
  if (q && q.obj.type === 'level') {
    game.state.quests.progress = Math.min(q.obj.n, game.state.level);
    if (game.state.level >= q.obj.n) completeStory();
  }
}

export function rollDailies() {
  const s = game.state.quests;
  if (s.dailyDay === game.state.day) return;
  s.dailyDay = game.state.day;
  const pool = [...DAILY_POOL].sort(() => Math.random() - 0.5).slice(0, 3);
  const lvl = game.state.level;
  s.daily = pool.map((d) => ({
    title: d.title,
    obj: { ...d.obj, n: Math.round(d.obj.n * (1 + (lvl - 1) * 0.1)) },
    reward: { money: Math.round(d.reward.money * (1 + (lvl - 1) * 0.15)), xp: Math.round(d.reward.xp * (1 + (lvl - 1) * 0.1)) },
    progress: 0, done: false,
  }));
  game.ui?.toast('📅 New daily quests are available!');
}

export function initQuests() {
  rollDailies();
  game.events.on('*', (ev, a, b) => {
    if (ev === 'levelUp') { checkLevelQuest(); return; }
    if (!['gather', 'build', 'plant', 'harvest', 'sell', 'craft', 'kill', 'stand_sale', 'buy_plot', 'talk', 'security', 'earn'].includes(ev)) return;
    const s = game.state.quests;
    const q = currentStory();
    if (q) {
      const n = matches(q.obj, ev, a, b ?? 1);
      if (n) {
        s.progress = Math.min(q.obj.n, s.progress + n);
        if (s.progress >= q.obj.n) completeStory();
        game.events.emit('questProgress');
      }
    }
    for (const d of s.daily) {
      if (d.done) continue;
      const n = matches(d.obj, ev, a, b ?? 1);
      if (n) {
        d.progress = Math.min(d.obj.n, d.progress + n);
        if (d.progress >= d.obj.n) {
          d.done = true; giveReward(d.reward); sfx('quest');
          game.ui.toast(`✅ Daily complete: ${d.title} (+${rewardText(d.reward)})`, 'good');
        }
        game.events.emit('questProgress');
      }
    }
  });
}
