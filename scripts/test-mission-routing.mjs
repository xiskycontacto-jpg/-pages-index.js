import fs from "node:fs";
import assert from "node:assert/strict";
import { Script } from "node:vm";

const source = fs.readFileSync(new URL("../src/api/orchestrate.js", import.meta.url), "utf8");
const start = source.indexOf("function deterministicRoute(task) {");
const end = source.indexOf("\nexport default async function handler", start);
assert.ok(start >= 0 && end > start, "The orchestrator must expose its deterministic route function in source.");
const declaration = source.slice(start, end);
const route = new Script("(() => { " + declaration + "; return deterministicRoute; })()").runInNewContext();

const cases = [
  ["Investiga oportunidades y clientes potenciales en el Maresme", "opportunity-hunter"],
  ["Calcula precio y margen del servicio", "money-growth"],
  ["Prepara una propuesta comercial para una clínica", "sales-copilot"],
  ["Escribe un correo de presentación", "content-factory"],
  ["Crea un reel para Instagram", "social-media"],
  ["Diseña una automatización de citas", "automation-engineer"],
  ["Produce un videoclip musical", "music-video"]
];
for (const [task, expected] of cases) {
  const actual = route(task);
  assert.equal(actual?.agents?.length, 1, "Expected exactly one specialist for: " + task);
  assert.equal(actual.agents[0], expected, "Wrong route for: " + task);
}
assert.equal(route("Investiga el mercado y redacta una propuesta comercial"), null,
  "Ambiguous multi-specialist work must be left for the planner, not guessed deterministically.");
assert.equal(route("Haz lo que tengas que hacer"), null,
  "Unclassified work must be left for the planner.");
console.log("PASS: 7 deterministic specialist routes, ambiguous routing and fallback.");
