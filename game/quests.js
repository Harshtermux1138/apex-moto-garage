// Repeating quests preserve overflow progress when a single event crosses multiple tiers.
const QUESTS = [
  { id: "distance", name: "Road Warrior", unit: "m ridden", base: 2000, cash: 1200 },
  { id: "nearMiss", name: "Close Shave", unit: "near misses", base: 5, cash: 1500 },
  { id: "races", name: "Racer", unit: "races finished", base: 2, cash: 2000 },
  { id: "wheelie", name: "Front Wheel Up", unit: "s of wheelie", base: 6, cash: 900 }
];

const finiteNonNegative = (value, fallback = 0) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, number) : fallback;
};

export function createQuestSystem({ state, onReward = () => {} }) {
  if (!state.quests || typeof state.quests !== "object" || Array.isArray(state.quests)) state.quests = {};

  const get = (quest) => {
    const saved = state.quests[quest.id];
    const tierValue = Number(saved?.tier);
    const progressValue = Number(saved?.progress);
    const normalized = {
      tier: Number.isFinite(tierValue) ? Math.max(1, Math.floor(tierValue)) : 1,
      progress: Number.isFinite(progressValue) ? Math.max(0, progressValue) : 0
    };
    state.quests[quest.id] = normalized;
    return normalized;
  };

  function add(id, amount) {
    const quest = QUESTS.find((item) => item.id === id);
    const increment = Number(amount);
    if (!quest || !Number.isFinite(increment) || increment <= 0) return 0;

    const progress = get(quest);
    progress.progress += increment;
    let completions = 0;
    let totalCash = 0;

    // Bound a single call so corrupted saves or extreme event values cannot stall the frame.
    while (completions < 100 && progress.progress >= quest.base * progress.tier) {
      progress.progress -= quest.base * progress.tier;
      totalCash += quest.cash * progress.tier;
      progress.tier += 1;
      completions += 1;
    }

    if (completions) onReward(quest.name, totalCash, completions);
    return completions;
  }

  function list() {
    return QUESTS.map((quest) => {
      const progress = get(quest);
      return {
        name: quest.name,
        unit: quest.unit,
        tier: progress.tier,
        progress: Math.floor(progress.progress),
        target: quest.base * progress.tier,
        cash: quest.cash * progress.tier
      };
    });
  }

  return { add, list };
}
