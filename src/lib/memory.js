import { neon } from "@neondatabase/serverless";
import { createHash } from "node:crypto";

let client;
function sql() {
  const url = process.env.POSTGRES_URL || process.env.DATABASE_URL || process.env.POSTGRES_URL_NON_POOLING;
  if (!url) throw new Error("Falta POSTGRES_URL o DATABASE_URL");
  return client || (client = neon(url));
}
export async function ensureMemory() {
  const db = sql();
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
  await db`CREATE TABLE IF NOT EXISTS nexora_task_steps (
    id BIGSERIAL PRIMARY KEY,
    task_run_id BIGINT NOT NULL REFERENCES nexora_task_runs(id) ON DELETE CASCADE,
    step_key TEXT NOT NULL,
    status TEXT NOT NULL,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(task_run_id, step_key)
  )`;
  await db`CREATE INDEX IF NOT EXISTS nexora_task_steps_run_idx ON nexora_task_steps(task_run_id, id)`;
  await db`CREATE TABLE IF NOT EXISTS nexora_api_limits (
    bucket TEXT PRIMARY KEY,
    hits INTEGER NOT NULL DEFAULT 0,
    window_start TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`;
  return db;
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
export async function finishTaskRun(id, values = {}) {
  if (!id) return false;
  const db = await ensureMemory();
  await db`UPDATE nexora_task_runs SET status=${values.status || "completed"},
    agents=${JSON.stringify(values.agents || [])}::jsonb,
    answer=${values.answer || null}, error=${values.error || null},
    provider=${values.provider || null}, model=${values.model || null},
    updated_at=NOW() WHERE id=${id}`;
  return true;
}
export async function recordTaskStep(taskRunId, stepKey, status, details = {}) {
  if (!taskRunId || !/^[a-z0-9:_-]{1,100}$/i.test(String(stepKey))) throw new Error("Identificador de paso no válido.");
  const allowed = new Set(["running","completed","failed","partial"]);
  if (!allowed.has(status)) throw new Error("Estado de paso no válido.");
  const db = await ensureMemory();
  const payload = JSON.stringify(details || {});
  await db`INSERT INTO nexora_task_steps(task_run_id,step_key,status,details,started_at,completed_at)
    VALUES(${taskRunId},${stepKey},${status},${payload}::jsonb,
      CASE WHEN ${status}='running' THEN NOW() ELSE NULL END,
      CASE WHEN ${status} IN ('completed','failed','partial') THEN NOW() ELSE NULL END)
    ON CONFLICT(task_run_id,step_key) DO UPDATE SET
      status=EXCLUDED.status,
      details=EXCLUDED.details,
      started_at=CASE WHEN EXCLUDED.status='running' THEN NOW() ELSE nexora_task_steps.started_at END,
      completed_at=CASE WHEN EXCLUDED.status IN ('completed','failed','partial') THEN NOW() ELSE NULL END,
      updated_at=NOW()`;
  return true;
}
export async function listTaskRuns(limit = 20) {
  const db = await ensureMemory();
  return await db`SELECT r.id,r.task,r.status,r.agents,r.answer,r.error,r.provider,r.model,r.created_at,r.updated_at,
    COALESCE((SELECT json_agg(json_build_object(
      'step_key',s.step_key,'status',s.status,'details',s.details,
      'started_at',s.started_at,'completed_at',s.completed_at,'updated_at',s.updated_at
    ) ORDER BY s.id) FROM nexora_task_steps s WHERE s.task_run_id=r.id),'[]'::json) AS steps
    FROM nexora_task_runs r ORDER BY r.created_at DESC LIMIT ${Math.max(1,Math.min(50,Number(limit)||20))}`;
}

// Per-IP execution throttling. Only a one-way hash of the address is persisted.
export async function consumeApiLimit(req, route, maxHits = 8, windowSeconds = 600) {
  const forwarded = String(req.headers?.["x-forwarded-for"] || req.headers?.["x-real-ip"] || "unknown").split(",")[0].trim();
  const ipHash = createHash("sha256").update(forwarded).digest("hex");
  const bucket = route + ":" + ipHash;
  const db = await ensureMemory();
  const rows = await db`INSERT INTO nexora_api_limits(bucket,hits,window_start)
    VALUES(${bucket},1,NOW())
    ON CONFLICT(bucket) DO UPDATE SET
      hits=CASE WHEN nexora_api_limits.window_start <= NOW() - (${windowSeconds} * INTERVAL '1 second') THEN 1 ELSE nexora_api_limits.hits+1 END,
      window_start=CASE WHEN nexora_api_limits.window_start <= NOW() - (${windowSeconds} * INTERVAL '1 second') THEN NOW() ELSE nexora_api_limits.window_start END
    RETURNING hits,window_start`;
  const hits = Number(rows[0]?.hits || 1);
  const started = new Date(rows[0]?.window_start || Date.now()).getTime();
  const retryAfter = Math.max(1, Math.ceil((started + windowSeconds * 1000 - Date.now()) / 1000));
  return { allowed: hits <= maxHits, remaining: Math.max(0, maxHits - hits), retryAfter };
}
