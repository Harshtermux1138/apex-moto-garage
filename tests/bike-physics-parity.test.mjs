import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("server and browser use identical deterministic bike speed physics", async () => {
  const browser = await readFile(new URL("../game/bike-physics.mjs", import.meta.url), "utf8");
  const server = await readFile(new URL("../server/bike-physics.mjs", import.meta.url), "utf8");
  assert.equal(server, browser);
});

test("server and browser use identical engine torque curves", async () => {
  const browser = await readFile(new URL("../game/drivetrain.mjs", import.meta.url), "utf8");
  const server = await readFile(new URL("../server/drivetrain.mjs", import.meta.url), "utf8");
  assert.equal(server, browser);
});
