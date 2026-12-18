import { neon } from "@neondatabase/serverless";

let client;
let memoryReady;
function sql() {
  const url = process.env.POSTGRES_URL || process.env.DATABASE_URL || process.env.POSTGRES_URL_NON_POOLING;
  if (!url) throw new Error("Falta POSTGRES_URL o DATABASE_URL");
  return client || (client = neon(url));
}
export async function ensureMemory() {
  const db = sql();
  if (memoryReady) {
    try { await memoryReady; return db; }
    catch (error) { memoryReady = null; throw error; }
  }
  memoryReady = (async () => {
    await db`CREATE TABLE IF NOT EXISTS nexora_memory (
      id BIGSERIAL PRIMARY KEY, scope TEXT NOT NULL DEFAULT 'agency',
      agent TEXT NOT NULL, kind TEXT NOT NULL, content TEXT NOT NULL,
      metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`;
    await db`CREATE INDEX IF NOT EXISTS nexora_memory_created_idx ON nexora_memory(created_at DESC)`;
    await db`CREATE TABLE IF NOT EXISTS nexora_task_runs (
      id BIGSERIAL PRIMARY KEY,
      task TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'running',
      agents JSONB NOT NULL DEFAULT '[]'::jsonb,
      answer TEXT,
      error TEXT,
      provider TEXT,
      model TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`;
    await db`CREATE INDEX IF NOT EXISTS nexora_task_runs_created_idx ON nexora_task_runs(created_at DESC)`;
  })();
  try { await memoryReady; return db; }
  catch (error) { memoryReady = null; throw error; }
}
export async function readMemory(agent, limit = 8) {
  const db = await ensureMemory();
  const rows = await db`SELECT agent,kind,content,metadata,created_at FROM nexora_memory
    WHERE scope='agency' AND agent=${agent}
    ORDER BY created_at DESC LIMIT ${limit}`;
  return rows.reverse();
}
export async function writeMemory(agent, kind, content, metadata = {}) {
  const db = await ensureMemory();
  await db`INSERT INTO nexora_memory(scope,agent,kind,content,metadata)
    VALUES('agency',${agent},${kind},${content},${JSON.stringify(metadata)}::jsonb)`;
  return true;
}
export async function createTaskRun(task) {
  const db = await ensureMemory();
  const rows = await db`INSERT INTO nexora_task_runs(task,status) VALUES(${task},'running') RETURNING id`;
  return rows[0]?.id ?? null;
}
export async function saveTaskRunProgress(id, agents = []) {
  if (!id) return false;
  const db = await ensureMemory();
  await db`UPDATE nexora_task_runs SET agents=${JSON.stringify(agents)}::jsonb, updated_at=NOW() WHERE id=${id}`;
  return true;
}
export async function finishTaskRun(id, values = {}) {
  if (!id) return false;
  const db = await ensureMemory();
  const agentsJson = values.agents === undefined ? null : JSON.stringify(values.agents);
  const answer = values.answer === undefined ? null : (values.answer || null);
  const error = values.error === undefined ? null : (values.error || null);
  const provider = values.provider === undefined ? null : (values.provider || null);
  const model = values.model === undefined ? null : (values.model || null);
  await db`UPDATE nexora_task_runs SET status=${values.status || "completed"},
    agents=COALESCE(${agentsJson}::jsonb,agents),
    answer=CASE WHEN ${values.answer !== undefined} THEN ${answer} ELSE answer END,
    error=CASE WHEN ${values.error !== undefined} THEN ${error} ELSE error END,
    provider=CASE WHEN ${values.provider !== undefined} THEN ${provider} ELSE provider END,
    model=CASE WHEN ${values.model !== undefined} THEN ${model} ELSE model END,
    updated_at=NOW() WHERE id=${id}`;
  return true;
}
export async function listTaskRuns(limit = 20) {
  const db = await ensureMemory();
  return await db`SELECT id,task,status,agents,answer,error,provider,model,created_at,updated_at
    FROM nexora_task_runs ORDER BY created_at DESC LIMIT ${Math.max(1,Math.min(50,Number(limit)||20))}`;
}
