import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const clinic = await readFile(new URL("../src/api/clinic-demo.js", import.meta.url), "utf8");
const conversa = await readFile(new URL("../src/api/conversa.js", import.meta.url), "utf8");
const demo = await readFile(new URL("../src/api/demo.js", import.meta.url), "utf8");
const page = await readFile(new URL("../src/public/recepcionista-clinica.html", import.meta.url), "utf8");

for (const source of [clinic, conversa, demo]) {
  assert.match(source, /nvidia\/nemotron-3\.5-lightning:free/, "Public demos must pin the free model");
  assert.match(source, /nexora-public-free-global/, "Public demos must share one global quota bucket");
  assert.doesNotMatch(source, /GROQ_API_KEY|GROQ_MODEL|ask\(/, "Public demos must not use paid-capable provider routing");
  assert.match(source, /No se ha usado un modelo de pago|No se ha activado ningún modelo de pago|No hay alternativa de pago/i);
}
assert.match(clinic, /requireSameOrigin/);
assert.match(clinic, /persisted: false/);
assert.doesNotMatch(clinic, /writeMemory|createTaskRun|recordTaskStep/);
assert.match(clinic, /No diagnostiques/);
assert.match(clinic, /no reserva ni confirma citas/);
assert.match(clinic, /Number\(cost\) > 0/);
assert.match(page, /fetch\("\/api\/clinic-demo"/);
assert.match(page, /SpeechRecognition/);
assert.match(page, /speechSynthesis/);
assert.match(page, /datos.*ficticios/i);
assert.match(page, /no reserva ni confirma citas/);
assert.match(conversa, /"nexora-public-free-global", 25/);
assert.match(clinic, /"nexora-public-free-global", 25/);
assert.match(demo, /"nexora-public-free-global", 25/);

console.log("PASS public free demos: shared 25/day cap, fixed :free model, no paid fallback, no clinic data persistence, and clinic-demo safety contract.");
