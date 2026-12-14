import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const runSource = await readFile(new URL("../src/api/run.js", import.meta.url), "utf8");
const orchestrationSource = await readFile(new URL("../src/api/orchestrate.js", import.meta.url), "utf8");
const memorySource = await readFile(new URL("../src/lib/memory.js", import.meta.url), "utf8");

function extractFunction(source, name) {
  const marker = `function ${name}(`;
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, `Missing function: ${name}`);
  const open = source.indexOf("{", start);
  let depth = 0, quoted = false, escaped = false, quote = "";
  for (let i = open; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (escaped) escaped = false;
      else if (ch === "\\\\") escaped = true;
      else if (ch === quote) quoted = false;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") { quoted = true; quote = ch; continue; }
    if (ch === "{") depth++;
    if (ch === "}" && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`Unclosed function: ${name}`);
}

const specialistIds = [
  "opportunity-hunter", "money-growth", "sales-copilot", "social-media",
  "content-factory", "music-video", "automation-engineer"
];
const roleBlock = runSource.slice(runSource.indexOf("export const ROLES"), runSource.indexOf("export function createExecutionBudget"));
for (const id of ["suprema", ...specialistIds]) assert.ok(roleBlock.includes(`"${id}"`) || roleBlock.includes(`${id}:`), `Missing role ${id}`);

const deterministicRoute = new Function(`return (${extractFunction(orchestrationSource, "deterministicRoute")})`)();
const parsePlan = new Function("SPECIALISTS", `return (${extractFunction(orchestrationSource, "parsePlan")})`)(specialistIds);
const validateSpecialistAnswer = new Function(`return (${extractFunction(runSource, "validateSpecialistAnswer")})`)();
const validateSupremaAnswer = new Function("SPECIALISTS", `return (${extractFunction(orchestrationSource, "validateSupremaAnswer")})`)(specialistIds);
const partitionSpecialistResults = new Function(`return (${extractFunction(orchestrationSource, "partitionSpecialistResults")})`)();
const hasSufficientMissionBudget = new Function(`return (${extractFunction(orchestrationSource, "hasSufficientMissionBudget")})`)();
const validTenantId = new Function(`return (${extractFunction(memorySource, "validTenantId")})`)();

const resolveDatabaseUrl = new Function(`return (${extractFunction(memorySource, "resolveDatabaseUrl")})`)();

const memoryBelongsToTenant = new Function("validTenantId", `return (${extractFunction(memorySource, "memoryBelongsToTenant")})`)(validTenantId);
const taskBelongsToTenant = new Function("validTenantId", `return (${extractFunction(memorySource, "taskBelongsToTenant")})`)(validTenantId);



const routingCases = [
  ["Investiga oportunidades y demanda", "opportunity-hunter"],
  ["Calcula costes, precios y margen", "money-growth"],
  ["Prepara una propuesta comercial y objeciones de venta", "sales-copilot"],
  ["Audita Instagram y crea reels", "social-media"],
  ["Redacta un artículo para la web", "content-factory"],
  ["Produce una canción y videoclip", "music-video"],
  ["Diseña una automatización con webhook", "automation-engineer"]
];
for (const [task, expected] of routingCases) {
  assert.deepEqual(deterministicRoute(task)?.agents, [expected], `Incorrect route for: ${task}`);
}
assert.equal(deterministicRoute("Ayúdame con mi negocio"), null, "Ambiguous task must request planner");
assert.equal(deterministicRoute("Investiga mercado y calcula rentabilidad"), null, "Multi-specialist task must request planner");

assert.deepEqual(parsePlan('{"agents":["sales-copilot","sales-copilot","not-an-agent"],"reason":"test"}').agents, ["sales-copilot"]);
assert.throws(() => parsePlan('{"agents":["not-an-agent"]}'), /ningún especialista válido/i);
assert.throws(() => parsePlan('{"agents":["sales-copilot"'), /incompleto|JSON válido/i);
assert.throws(() => parsePlan('{"agents":"sales-copilot"}'), /lista de agentes/i);

assert.deepEqual(validateSpecialistAnswer("HECHOS APORTADOS: No aportado. HIPÓTESIS: podría existir una agenda.", "Analiza una clínica."), []);
assert.ok(validateSpecialistAnswer("HECHOS APORTADOS: La clínica usa WhatsApp. HIPÓTESIS: mejorar atención.", "Analiza una clínica.").length > 0);
assert.ok(validateSpecialistAnswer("Según estudios, el mercado crece rápidamente.", "Analiza el mercado.").length > 0);
assert.ok(validateSpecialistAnswer("Hemos contactado con diez clínicas.", "Prepara un plan comercial.").length > 0);
assert.ok(validateSpecialistAnswer("Nexora se integra con la agenda y confirma citas.", "Prepara ventas.").length > 0);
assert.ok(validateSpecialistAnswer("La inversión se amortiza rápidamente con pacientes captados.", "Prepara ventas.").length > 0);
assert.ok(validateSpecialistAnswer("Nexora no busca reemplazarlo, sino integrarse con su agenda.", "Prepara ventas.").length > 0);

const plan = { agents: ["sales-copilot"] };
assert.ok(validateSupremaAnswer("Según los estudios, el mercado crece.", "Prepara ventas.", plan).length > 0);
assert.ok(validateSupremaAnswer("Plan basado en estudios y benchmarks.", "Prepara ventas.", plan).length > 0);
assert.deepEqual(validateSupremaAnswer("La propuesta queda pendiente de validar.", "Prepara ventas.", plan), []);
assert.ok(validateSupremaAnswer("Nexora automatiza agendas y reduce costes.", "Prepara ventas.", plan).length > 0);
assert.ok(validateSupremaAnswer("Nexora está diseñada para integrarse con clínicas.", "Prepara ventas.", plan).length > 0);
assert.ok(validateSupremaAnswer("Nexora no busca reemplazarlo, sino integrarse con su agenda.", "Prepara ventas.", plan).length > 0);
const completed = partitionSpecialistResults([{agent:"sales-copilot",ok:true,quality_ok:true,answer:"ok"}]);
assert.equal(completed.runStatus, "completed");
assert.equal(completed.successful.length, 1);
assert.equal(completed.hasFailures, false);
const partial = partitionSpecialistResults([
  {agent:"sales-copilot",ok:true,quality_ok:true,answer:"ok"},
  {agent:"money-growth",ok:false,error:"simulated timeout"},
  {agent:"content-factory",ok:true,quality_ok:false,quality_issues:["unsupported fact"]}
]);
assert.equal(partial.runStatus, "partial");
assert.equal(partial.successful.length, 1);
assert.equal(partial.rejected.length, 2);
assert.match(partial.failures, /simulated timeout/);
assert.match(partial.failures, /unsupported fact/);
const allFailed = partitionSpecialistResults([{agent:"sales-copilot",ok:false,error:"simulated provider error"}]);
assert.equal(allFailed.successful.length, 0);
assert.equal(allFailed.runStatus, "partial");
assert.equal(hasSufficientMissionBudget({calls:1,maxCalls:3},1,1), true);
assert.equal(hasSufficientMissionBudget({calls:1,maxCalls:2},1,1), false);
assert.equal(hasSufficientMissionBudget({calls:0,maxCalls:3},7,1), false);
assert.equal(hasSufficientMissionBudget({calls:2,maxCalls:3},1,1), false);
assert.equal(validTenantId("clinic_001"), "clinic_001");
assert.throws(() => validTenantId("../agency"), /empresa no válido/i);
assert.throws(() => validTenantId(""), /empresa no válido/i);

const productionEnv = {VERCEL_ENV:"production",POSTGRES_URL:"postgres://prod:secret@prod.db.example/neon?sslmode=require",DATABASE_URL:"postgres://prod:secret@prod.db.example/neon?sslmode=require"};
const previewEnv = {VERCEL_ENV:"preview",POSTGRES_URL:"postgres://prod:secret@prod.db.example/neon?sslmode=require",DATABASE_URL:"postgres://prod:secret@prod.db.example/neon?sslmode=require"};
assert.equal(resolveDatabaseUrl(productionEnv), productionEnv.POSTGRES_URL);
assert.throws(() => resolveDatabaseUrl(previewEnv), /NEXORA_NONPROD_DATABASE_URL/);
assert.equal(resolveDatabaseUrl({...previewEnv,NEXORA_NONPROD_DATABASE_URL:"postgres://test:secret@test.db.example/nexora_preview?sslmode=require"}), "postgres://test:secret@test.db.example/nexora_preview?sslmode=require");
assert.throws(() => resolveDatabaseUrl({...previewEnv,NEXORA_NONPROD_DATABASE_URL:"postgres://prod:other-secret@prod.db.example/neon?sslmode=disable"}), /mismo host y base de datos/);
assert.throws(() => resolveDatabaseUrl({VERCEL_ENV:"development",POSTGRES_URL:"postgres://prod:secret@prod.db.example/neon"}), /NEXORA_NONPROD_DATABASE_URL/);
assert.throws(() => resolveDatabaseUrl({...previewEnv,POSTGRES_PRISMA_URL:"postgres://prod:secret@prod.db.example/neon",NEXORA_NONPROD_DATABASE_URL:"postgres://prod:other@prod.db.example/neon"}), /mismo host y base de datos/);
assert.throws(() => resolveDatabaseUrl({...previewEnv,POSTGRES_HOST:"prod.db.example",POSTGRES_DATABASE:"neon",NEXORA_NONPROD_DATABASE_URL:"postgres://test:secret@prod.db.example/neon"}), /mismo host y base de datos/);
assert.throws(() => resolveDatabaseUrl({...previewEnv,NEXORA_NONPROD_DATABASE_URL:"not-a-postgres-url"}), /formato válido/);

const tenantMemoryRows = [
  {tenant_id:"clinic_a",agent:"sales-copilot",content:"private A"},
  {tenant_id:"clinic_b",agent:"sales-copilot",content:"private B"},
  {tenant_id:"agency",agent:"suprema",content:"agency only"}
];
assert.deepEqual(tenantMemoryRows.filter(row=>memoryBelongsToTenant(row,"clinic_a")).map(row=>row.content), ["private A"]);
assert.deepEqual(tenantMemoryRows.filter(row=>memoryBelongsToTenant(row,"clinic_b")).map(row=>row.content), ["private B"]);
assert.equal(memoryBelongsToTenant({tenant_id:"clinic_b"},"clinic_a"), false);
assert.equal(taskBelongsToTenant({tenant_id:"clinic_b"},"clinic_a"), false);
assert.equal(taskBelongsToTenant({tenant_id:"clinic_a"},"clinic_a"), true);
for (const required of [
  'WHERE tenant_id=${tenant} AND agent=${agent}',
  'SELECT tenant_id,agent,kind,content,metadata,created_at FROM nexora_memory',
  'WHERE tenant_id=${tenant}',
  'WHERE id=${id} AND tenant_id=${tenant}',
  'WHERE r.id=${taskRunId} AND r.tenant_id=${tenant}',
  's.tenant_id=r.tenant_id',
  'REFERENCES nexora_tenants(tenant_id)'
]) assert.ok(memorySource.includes(required), `Missing tenant-scoped persistence guard: ${required}`);



for (const required of [
  'provider:{allow_fallbacks:false}',
  'usage:{include:true}',
  'reportedCost!==0',
  'servedModel!==p.model',
  '!servedModel.endsWith(":free")',
  'req.body?.confirm_ai_usage!==true',
  'requireSameOrigin(req,res)',
  'requireSession(req,res)',
  'hasActiveTenantMembership(session.userId,tenantId,session.role)',
  'readMemory(agent,8,tenantId)',
  'writeMemory(agent,"interaction"',
  'agent==="suprema"'
]) assert.ok(runSource.includes(required), `Missing specialist execution guard: ${required}`);

for (const required of [
  'req.body?.confirm_ai_usage!==true',
  'requireSameOrigin(req,res)',
  'requireSession(req,res)',
  'hasActiveTenantMembership(session.userId,tenantId,session.role)',
  'readMemory(agent,limit,tenantId)',
  'writeMemory(agent,kind,content,metadata,tenantId)',
  'for(const agent of plan.agents)',
  'hasSufficientMissionBudget(budget,plan.agents.length,1)',
  'memory_read_error:memoryReadError',
  'memory_save_error:memorySaveError',
  'qualityStatus="partial"',
  'memorySaved?"completed":"partial"',
  'await ask(ROLES.suprema+'
]) assert.ok(orchestrationSource.includes(required), `Missing orchestration guard/stage: ${required}`);

console.log("PASS Nexora simulated certification: 7 agent routes, ambiguity handling, plan validation, quality rejection, tenant/auth/consent guards and orchestration stages. No provider/API calls.");
