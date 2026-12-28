import test from "node:test";
import assert from "node:assert/strict";
import { isAllowedOrigin } from "../server/origin-policy.mjs";

test("production frontend can connect when no explicit origin allowlist is configured", () => {
  assert.equal(isAllowedOrigin("https://apex-moto-garage.onrender.com"), true);
});

test("unlisted browser origins are rejected by the default policy", () => {
  assert.equal(isAllowedOrigin("https://attacker.example"), false);
});

test("loopback browser origins are allowed for local development", () => {
  assert.equal(isAllowedOrigin("http://localhost:8000"), true);
  assert.equal(isAllowedOrigin("http://127.0.0.1:8000"), true);
});

test("an explicit allowlist overrides the production default", () => {
  assert.equal(isAllowedOrigin("https://preview.example", ["https://preview.example"]), true);
  assert.equal(isAllowedOrigin("https://apex-moto-garage.onrender.com", ["https://preview.example"]), false);
});

test("non-browser clients without an Origin header remain supported", () => {
  assert.equal(isAllowedOrigin(undefined), true);
});
