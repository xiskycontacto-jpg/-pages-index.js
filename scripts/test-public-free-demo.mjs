import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const conversa = await readFile(new URL("../src/api/conversa.js", import.meta.url), "utf8");
const demo = await readFile(new URL("../src/api/demo.js", import.meta.url), "utf8");
const page = await readFile(new URL("../src/public/recepcionista-clinica.html", import.meta.url), "utf8");
const providerStatus = await readFile(new URL("../src/api/provider-status.js", import.meta.url), "utf8");

for (const source of [conversa, demo]) {
  assert.match(source, /nvidia\/nemotron-3\.5-lightning:free/, "Public demos must pin the free model");
  assert.match(source, /nexora-public-free-global", 25/, "Public demos must share one 25/day quota bucket");
  assert.doesNotMatch(source, /GROQ_API_KEY|GROQ_MODEL|ask\(/, "Public demos must not use paid-capable provider routing");
  assert.match(source, /No se ha usado un modelo de pago|No se ha activado ningún modelo de pago|No hay alternativa de pago/i);
  assert.match(source, /typeof cost !== "number" \|\| !Number\.isFinite\(cost\) \|\| cost !== 0/, "Missing, malformed, or non-zero cost must fail closed");
  assert.match(source, /provider: \{ allow_fallbacks: false \}/, "Provider fallback must be disabled");
  assert.match(source, /servedModel !== FREE_MODEL \|\| !servedModel\.endsWith\(":free"\)/, "The exact free model returned by the provider must be verified");
}
assert.match(conversa, /NEXORA_PUBLIC_CONVERSA_ENABLED !== "true"/, "Public inference must stay paused until quota is verified");
assert.match(conversa, /req\.body\?\.mode === "clinic"/);
assert.match(conversa, /Carrer Exemple 10, Mataró/);
assert.match(conversa, /No diagnostiques/);
assert.match(conversa, /no reserva ni confirma citas/);
assert.doesNotMatch(conversa, /writeMemory|createTaskRun|recordTaskStep/);
assert.match(page, /fetch\("\/api\/conversa"/);
assert.match(page, /mode:"clinic"/);
assert.match(page, /SpeechRecognition/);
assert.match(page, /speechSynthesis/);
assert.match(page, /datos.*ficticios/i);
assert.match(page, /no reserva ni confirma citas/i);
assert.match(providerStatus, /req\.method !== "GET"/, "Provider diagnostics must be GET-only");
assert.doesNotMatch(providerStatus, /chat\/completions|req\.query\?\.smoke|method: "POST"/, "Provider diagnostics must never trigger inference");
assert.match(providerStatus, /inference_requests_made: 0/);


assert.ok(conversa.indexOf('NEXORA_PUBLIC_CONVERSA_ENABLED !== "true"') < conversa.indexOf('consumeApiLimit('), "Public inference must be gated before any quota or provider work");
assert.ok(conversa.indexOf('NEXORA_PUBLIC_CONVERSA_ENABLED !== "true"') < conversa.indexOf('fetch(OPENROUTER_URL'), "Paused public conversation must stop before provider access");
assert.match(providerStatus, /process\.env\.VERCEL_ENV !== "preview"/, "Diagnostics must be Preview-only");
assert.match(providerStatus, /process\.env\.VERCEL_GIT_COMMIT_REF !== "nexora\/recepcionista-clinicas-piloto-2026-12"/, "Diagnostics must be restricted to the certification branch");
assert.doesNotMatch(providerStatus, /NEXORA_NONPROD_DATABASE_URL|DATABASE_URL|postgres|neon\(/i, "Provider diagnostics must not connect to or expose database configuration");
const diagnosticResponse = providerStatus.slice(providerStatus.indexOf('return res.status(200).json({'));
assert.ok(diagnosticResponse.length > 0, "Provider diagnostics must return a bounded status object");
assert.doesNotMatch(diagnosticResponse, /API_KEY|Authorization|Bearer|process\.env/, "Provider diagnostics must never serialize credentials or environment values");

console.log("PASS public free demos: shared 25/day cap, fixed :free model, no paid fallback, no clinic data persistence, and clinic-demo safety contract.");
