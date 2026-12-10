import fs from "node:fs";
import assert from "node:assert/strict";
import { Script } from "node:vm";

const html = fs.readFileSync(new URL("../src/public/access.html", import.meta.url), "utf8");
const blocks = [...html.matchAll(/<script>([\\s\\S]*?)<\\/script>/gi)];
assert.ok(blocks.length > 0, "The mission panel must contain an inline script.");
for (const [index, match] of blocks.entries()) {
  new Script(match[1], { filename: "access.html:inline-script-" + index });
}
assert.match(html, /\/api\/tasks\\?limit=20/, "The panel must load authenticated mission history.");
assert.match(html, /mission_mode:\\s*"global"/, "The panel must expose deliberate global orchestration.");
console.log("Panel JavaScript syntax and mission controls verified.");
