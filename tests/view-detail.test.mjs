import test from "node:test";
import assert from "node:assert/strict";
import { DETAIL_RANGE } from "../game/view-detail.mjs";

test("higher graphics settings keep detail visible further away", () => {
  assert.ok(DETAIL_RANGE.low < DETAIL_RANGE.high && DETAIL_RANGE.high < DETAIL_RANGE.ultra);
});
