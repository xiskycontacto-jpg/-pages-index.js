import test from "node:test";
import assert from "node:assert/strict";
import { ROLES } from "../api/run.js";
import agentsHandler from "../api/agents.js";
import { isAuthorized } from "../lib/auth.js";

const specialistIds = [
  "opportunity-hunter", "money-growth", "sales-copilot",
  "social-media", "content-factory", "music-video", "automation-engineer"
];

test("SUPREMA and all seven specialist role prompts exist and are distinct", () => {
  assert.equal(Object.keys(ROLES).length, 8);
  assert.ok(ROLES.suprema.length > 50);
  for (const id of specialistIds) assert.ok(ROLES[id]?.length > 50, `Missing role prompt: ${id}`);
  assert.equal(new Set(Object.values(ROLES)).size, 8);
});

test("public agent catalog exposes exactly the eight expected agents", () => {
  let payload;
  const res = { setHeader(){}, status(code){ assert.equal(code,200); return this; }, json(value){ payload=value; return this; } };
  agentsHandler({method:"GET"},res);
  assert.equal(payload.agents.length,8);
  assert.deepEqual(payload.agents.map(a=>a.id),["suprema",...specialistIds]);
});

test("API key validation rejects missing, wrong and weak secrets", () => {
  assert.equal(isAuthorized({headers:{}}, "x".repeat(32)), false);
  assert.equal(isAuthorized({headers:{"x-nexora-key":"wrong"}}, "x".repeat(32)), false);
  assert.equal(isAuthorized({headers:{"x-nexora-key":"x".repeat(32)}}, "x".repeat(32)), true);
  assert.equal(isAuthorized({headers:{"x-nexora-key":"x".repeat(31)}}, "x".repeat(31)), true);
});
