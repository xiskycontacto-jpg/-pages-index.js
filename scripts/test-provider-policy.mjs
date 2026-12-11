import assert from "node:assert/strict";
import { resolveProviders, resolveCallLimit } from "../src/lib/provider-policy.mjs";

const base = {
  GROQ_API_KEY: "groq-secret-placeholder",
  OPENROUTER_API_KEY: "openrouter-secret-placeholder",
  GROQ_MODEL: "test-groq-model",
  OPENROUTER_MODEL: "openrouter/free"
};

assert.throws(() => resolveProviders({ ...base, NEXORA_CERTIFICATION_MODE: "true" }), /proveedor explícito/);
assert.throws(() => resolveProviders({ ...base, NEXORA_CERTIFICATION_MODE: "true", NEXORA_CERTIFICATION_PROVIDER: "groq" }), /cuota gratuita/);
assert.throws(() => resolveProviders({ ...base, NEXORA_CERTIFICATION_MODE: "true", NEXORA_CERTIFICATION_PROVIDER: "groq", NEXORA_CERTIFICATION_FREE_QUOTA_CONFIRMED: "true" }), /modelo exacto/);
assert.throws(() => resolveProviders({ ...base, NEXORA_CERTIFICATION_MODE: "true", NEXORA_CERTIFICATION_PROVIDER: "openrouter", NEXORA_CERTIFICATION_FREE_QUOTA_CONFIRMED: "true", NEXORA_CERTIFICATION_MODEL: "openrouter/model" }), /:free/);

const groq = resolveProviders({ ...base, NEXORA_CERTIFICATION_MODE: "true", NEXORA_CERTIFICATION_PROVIDER: "groq", NEXORA_CERTIFICATION_FREE_QUOTA_CONFIRMED: "true", NEXORA_CERTIFICATION_MODEL: "test-groq-free-tier-model" });
assert.equal(groq.length, 1);
assert.equal(groq[0].name, "Groq");
assert.equal(groq[0].model, "test-groq-free-tier-model");
assert.equal(groq[0].certification, true);

const openrouter = resolveProviders({ ...base, NEXORA_CERTIFICATION_MODE: "true", NEXORA_CERTIFICATION_PROVIDER: "openrouter", NEXORA_CERTIFICATION_FREE_QUOTA_CONFIRMED: "true", NEXORA_CERTIFICATION_MODEL: "vendor/model:free" });
assert.equal(openrouter.length, 1);
assert.equal(openrouter[0].name, "OpenRouter");
assert.equal(openrouter[0].model, "vendor/model:free");

const normal = resolveProviders(base);
assert.equal(normal.length, 2);
assert.equal(normal[0].name, "Groq");
assert.equal(normal[1].name, "OpenRouter");


assert.equal(resolveCallLimit(10, { NEXORA_CERTIFICATION_MODE: "true" }), 1);
assert.equal(resolveCallLimit(10, { NEXORA_CERTIFICATION_MODE: "true", NEXORA_CERTIFICATION_MAX_CALLS: "3" }), 3);
assert.equal(resolveCallLimit(2, { NEXORA_CERTIFICATION_MODE: "true", NEXORA_CERTIFICATION_MAX_CALLS: "3" }), 2);
assert.throws(() => resolveCallLimit(10, { NEXORA_CERTIFICATION_MODE: "true", NEXORA_CERTIFICATION_MAX_CALLS: "4" }), /debe ser 1, 2 o 3/);
assert.equal(resolveCallLimit(10, { NEXORA_CERTIFICATION_MODE: "false", NEXORA_CERTIFICATION_MAX_CALLS: "99" }), 10);

console.log("PASS provider policy: 19 assertions; certification mode fails closed, locks one provider, disables retries/fallback, and caps mission calls.");
