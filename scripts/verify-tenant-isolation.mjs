import fs from "node:fs";
import assert from "node:assert/strict";

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), "utf8");
const memory = read("../src/lib/memory.js");
const auth = read("../src/lib/auth.js");
const run = read("../src/api/run.js");
const orchestrate = read("../src/api/orchestrate.js");
const tasks = read("../src/api/tasks.js");

const checks = [
  ["tenant, user and membership tables exist", /CREATE TABLE IF NOT EXISTS nexora_tenants/.test(memory) && /CREATE TABLE IF NOT EXISTS nexora_users/.test(memory) && /CREATE TABLE IF NOT EXISTS nexora_memberships/.test(memory)],
  ["memory reads are tenant-scoped", /WHERE tenant_id=\$\{tenant\} AND agent=\$\{agent\}/.test(memory)],
  ["memory writes require an active tenant", /WHERE tenant_id=\$\{tenant\} AND status='active'/.test(memory)],
  ["task creation is tenant-scoped", /SELECT tenant_id,\$\{task\},'running' FROM nexora_tenants WHERE tenant_id=\$\{tenant\} AND status='active'/.test(memory)],
  ["task updates are tenant-scoped", /WHERE id=\$\{id\} AND tenant_id=\$\{tenant\}/.test(memory)],
  ["task steps inherit the run tenant", /SELECT r\.id,r\.tenant_id/.test(memory) && /r\.tenant_id=\$\{tenant\}/.test(memory)],
  ["task history is tenant-scoped", /FROM nexora_task_runs r WHERE r\.tenant_id=\$\{tenant\}/.test(memory)],
  ["membership validation checks active user, tenant and role", /m\.user_id=\$\{String\(userId\)\} AND m\.tenant_id=\$\{tenant\}/.test(memory) && /u\.status='active' AND t\.status='active'/.test(memory)],
  ["signed session contains tenant claims", /tenant_id:tenantId/.test(auth) && /role,/.test(auth) && /getSessionContext/.test(auth)],
  ["specialist runs derive tenant from signed session", /getSessionContext\(req\)/.test(run) && /hasActiveTenantMembership\(session\.userId,tenantId,session\.role\)/.test(run) && /executeAgent\(agent,task,budget,tenantId\)/.test(run)],
  ["orchestration derives tenant from signed session", /getSessionContext\(req\)/.test(orchestrate) && /hasActiveTenantMembership\(session\.userId,tenantId,session\.role\)/.test(orchestrate)],
  ["task history derives tenant from signed session", /getSessionContext\(req\)/.test(tasks) && /listTaskRuns\(req\.query\?\.limit,tenantId\)/.test(tasks)],
  ["global mode can delegate to the seven registered specialists", /req\.body\?\.mission_mode==="global"/.test(orchestrate) && /SPECIALISTS/.test(orchestrate) && /slice\(0,7\)/.test(orchestrate)],
  ["AI execution requires explicit confirmation", /confirm_ai_usage!==true/.test(run) && /confirm_ai_usage!==true/.test(orchestrate)],
  ["customer-supplied tenant IDs are not used as authority", !/req\.body\?\.tenant_id|req\.query\?\.tenant_id/.test(run+orchestrate+tasks)]
];

for (const [label, passed] of checks) {
  console.log((passed ? "PASS " : "FAIL ") + label);
}
assert.ok(checks.every(([, passed]) => passed), "Tenant isolation static checks failed.");
console.log("All " + checks.length + " static tenant-isolation checks passed.");
