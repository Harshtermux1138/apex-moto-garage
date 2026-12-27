// Repeating quests: each completion pays out and raises the next target.
const QUESTS = [
  { id: "distance", name: "Road Warrior", unit: "m ridden", base: 2000, cash: 1200 },
  { id: "nearMiss", name: "Close Shave", unit: "near misses", base: 5, cash: 1500 },
  { id: "races", name: "Racer", unit: "races finished", base: 2, cash: 2000 },
  { id: "wheelie", name: "Front Wheel Up", unit: "s of wheelie", base: 6, cash: 900 }
];

export function createQuestSystem({ state, onReward }) {
  state.quests = state.quests || {};
  const get = (q) => (state.quests[q.id] ||= { tier: 1, progress: 0 });

  function add(id, amount) {
    const q = QUESTS.find((x) => x.id === id);
    if (!q) return;
    const s = get(q);
    s.progress += amount;
    if (s.progress >= q.base * s.tier) {
      const cash = q.cash * s.tier;
      s.tier += 1;
      s.progress = 0;
      onReward(q.name, cash);
    }
  }

  function list() {
    return QUESTS.map((q) => {
      const s = get(q);
      return { name: q.name, unit: q.unit, tier: s.tier, progress: Math.floor(s.progress), target: q.base * s.tier, cash: q.cash * s.tier };
    });
  }

  return { add, list };
}
