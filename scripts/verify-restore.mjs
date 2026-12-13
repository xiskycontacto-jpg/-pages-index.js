import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { Script } from "node:vm";

const root = new URL("../", import.meta.url);
const read = (file) => fs.readFileSync(new URL(file, root), "utf8");

const auth = read("src/lib/auth.js");
const memory = read("src/lib/memory.js");
const tasks = read("src/api/tasks.js");
const privateChat = read("src/api/suprema-chat.js");
const publicChat = read("src/api/conversa.js");
const access = read("src/public/access.html");
const conversa = read("src/public/conversa.html");
const index = read("src/public/index.html");

assert.match(auth, /process\.env\.VERCEL_ENV\s*!==\s*"production"/,
  "Preview origins must never be added to Production.");
assert.match(memory, /NEXORA_NONPROD_DATABASE_URL/,
  "Preview must use its isolated database.");
assert.match(memory, /runtime\s*!==\s*"production"/,
  "Non-production must not fall back to the Production database.");
assert.match(tasks, /requireSession/,
  "Mission history must require an authenticated session.");
assert.match(tasks, /no-store, private/,
  "Mission history must not be cached.");
assert.match(privateChat, /requireSession/);
assert.match(privateChat, /requireSameOrigin/);
assert.match(privateChat, /nvidia\/nemotron-3\.5-lightning:free/);
assert.doesNotMatch(privateChat, /GROQ_API_KEY|fallback.*paid|paid.*fallback/i,
  "Private SUPREMA chat must not have a paid provider fallback.");
assert.match(publicChat, /nvidia\/nemotron-3\.5-lightning:free/);
assert.match(publicChat, /free_only:\s*true/);
assert.doesNotMatch(publicChat, /GROQ_API_KEY|writeMemory\(/,
  "Public demo must not use a paid fallback or persist conversation text.");
assert.match(access, /\/api\/suprema-chat/);
assert.match(access, /id="micBtn"/);
assert.match(access, /id="stopVoiceBtn"/);
assert.match(conversa, /\/api\/conversa/);
assert.match(conversa, /SpeechRecognition|webkitSpeechRecognition/);
assert.match(index, /access\.html/);

for (const file of ["src/public/access.html", "src/public/conversa.html", "src/public/voz-lab.html"]) {
  const html = read(file);
  const blocks = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];
  assert.ok(blocks.length, file + " must contain a script.");
  for (const [i, block] of blocks.entries()) {
    new Script(block[1], { filename: file + ":inline-script-" + i });
  }
}
console.log("PASS: syntax, private voice auth, free-only provider, preview DB isolation, task history protection and voice UI.");
