import test from "node:test";
import assert from "node:assert/strict";
import { createQuestSystem } from "../game/quests.js";

test("quest completion preserves overflow and can advance multiple tiers", () => {
  const state = { quests: {} };
  const rewards = [];
  const quests = createQuestSystem({ state, onReward: (...args) => rewards.push(args) });
  assert.equal(quests.add("distance", 4500), 2);
  const distance = quests.list().find((quest) => quest.name === "Road Warrior");
  assert.equal(distance.tier, 3);
  assert.equal(distance.progress, 500);
  assert.equal(distance.target, 6000);
  assert.deepEqual(rewards, [["Road Warrior", 3600, 2]]);
});

test("quest progression carries partial progress across separate events", () => {
  const state = { quests: {} };
  const quests = createQuestSystem({ state });
  quests.add("nearMiss", 3);
  quests.add("nearMiss", 4);
  const closeShave = quests.list().find((quest) => quest.name === "Close Shave");
  assert.equal(closeShave.tier, 2);
  assert.equal(closeShave.progress, 2);
});

test("invalid saved quest state is normalized safely", () => {
  const state = { quests: { distance: { tier: -5, progress: Infinity }, races: "bad" } };
  const quests = createQuestSystem({ state });
  const list = quests.list();
  const distance = list.find((quest) => quest.name === "Road Warrior");
  const racer = list.find((quest) => quest.name === "Racer");
  assert.equal(distance.tier, 1);
  assert.equal(distance.progress, 0);
  assert.equal(racer.tier, 1);
  assert.equal(racer.progress, 0);
});

test("unknown, negative and non-finite quest increments are ignored", () => {
  const state = { quests: {} };
  const quests = createQuestSystem({ state });
  assert.equal(quests.add("unknown", 100), 0);
  assert.equal(quests.add("distance", -1), 0);
  assert.equal(quests.add("distance", NaN), 0);
  assert.equal(quests.list().find((quest) => quest.name === "Road Warrior").progress, 0);
});

test("extreme quest progress is bounded per frame", () => {
  const state = { quests: {} };
  const quests = createQuestSystem({ state });
  assert.equal(quests.add("distance", 1e12), 100);
  assert.ok(quests.list().find((quest) => quest.name === "Road Warrior").progress >= 0);
});
