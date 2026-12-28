import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("server speed physics stays byte-for-byte identical to browser physics", async () => {
  const browser = await readFile(new URL("../game/bike-physics.mjs", import.meta.url), "utf8");
  const server = await readFile(new URL("../server/bike-physics.mjs", import.meta.url), "utf8");
  assert.equal(server, browser);
});
