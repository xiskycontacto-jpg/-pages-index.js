import { neon } from "@neondatabase/serverless";
import postgres from "postgres";
import { createHash } from "node:crypto";

export function resolveDatabaseUrl(env = process.env) {
  const runtime = env.VERCEL_ENV || "development";
  const urlKeys = [
    "POSTGRES_URL", "DATABASE_URL", "POSTGRES_URL_NON_POOLING",
    "POSTGRES_PRISMA_URL", "DATABASE_URL_UNPOOLED", "POSTGRES_URL_NO_SSL"
  ];
  const databaseIdentity = (raw) => {
    try {
      const parsed = new URL(raw);
      if (!["postgres:", "postgresql:"].includes(parsed.protocol) || !parsed.hostname || parsed.pathname === "/") {
        throw new Error("URL PostgreSQL no válida.");
      }
      return parsed.protocol + "//" + parsed.hostname.toLowerCase() + parsed.pathname;
    } catch {
      throw new Error("Base de datos bloqueada: la URL PostgreSQL no tiene un formato válido.");
    }
  };
  if (runtime !== "production") {
    const isolatedUrl = env.NEXORA_NONPROD_DATABASE_URL;
    if (!isolatedUrl) {
      throw new Error("Base de datos bloqueada: configura NEXORA_NONPROD_DATABASE_URL para Preview/Development. No se permite reutilizar la conexión de producción.");
    }
    const isolatedIdentity = databaseIdentity(isolatedUrl);
    const productionUrls = urlKeys.map((key) => env[key]).filter(Boolean);
    if (productionUrls.some((candidate) => {
      try { return databaseIdentity(candidate) === isolatedIdentity; }
      catch { return candidate === isolatedUrl; }
    })) {
      throw new Error("Base de datos bloqueada: la conexión no productiva apunta al mismo host y base de datos que una URL de producción.");
    }
    const productionHost = env.POSTGRES_HOST || env.PGHOST;
    const productionDatabase = env.POSTGRES_DATABASE || env.PGDATABASE;
    if (productionHost && productionDatabase) {
      const parsed = new URL(isolatedUrl);
      if (parsed.hostname.toLowerCase() === String(productionHost).toLowerCase() &&
          parsed.pathname.slice(1) === String(productionDatabase)) {
        throw new Error("Base de datos bloqueada: la conexión no productiva coincide con POSTGRES_HOST/POSTGRES_DATABASE de producción.");
      }
    }
    return isolatedUrl;
  }
  const url = env.POSTGRES_URL || env.DATABASE_URL || env.POSTGRES_URL_NON_POOLING ||
    env.POSTGRES_PRISMA_URL || env.DATABASE_URL_UNPOOLED || env.POSTGRES_URL_NO_SSL;
  if (!url) throw new Error("Falta una URL PostgreSQL de producción");
  return url;
}
let client;
function sql() {
  const url = resolveDatabaseUrl();
  const host = new URL(url).hostname.toLowerCase();
  // Prisma Postgres uses pooled PostgreSQL TCP. Disable prepared statements for PgBouncer
  // transaction pooling; keep the existing Neon serverless driver for Neon URLs.
  if (host === "pooled.db.prisma.io" || host.endsWith(".prisma.io")) {
    return client || (client = postgres(url, {
      max: 1,
      idle_timeout: 20,
      connect_timeout: 10,
      prepare: false,
      ssl: "require"
    }));
  }
  return client || (client = neon(url));
}
export function validTenantId(value) {
  const id=String(value||"").trim();
  if(!/^[a-zA-Z0-9][a-zA-Z0-9_-]{1,63}$/.test(id)) throw new Error("Contexto de empresa no válido.");
  return id;
}
export function memoryBelongsToTenant(row, tenantId) {
  return !!row && String(row.tenant_id||"")===validTenantId(tenantId);
}
export function taskBelongsToTenant(row, tenantId) {
  return !!row && String(row.tenant_id||"")===validTenantId(tenantId);
}
export async function ensureMemory() {
  const db = sql();
  await db`CREATE TABLE IF NOT EXISTS nexora_tenants (
    tenant_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','closed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`;
  await db`INSERT INTO nexora_tenants(tenant_id,name,status)
    VALUES('agency','Nexora IA','active') ON CONFLICT(tenant_id) DO NOTHING`;
  await db`CREATE TABLE IF NOT EXISTS nexora_users (
    user_id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`;
  await db`CREATE TABLE IF NOT EXISTS nexora_memberships (
    user_id TEXT NOT NULL REFERENCES nexora_users(user_id) ON DELETE CASCADE,
    tenant_id TEXT NOT NULL REFERENCES nexora_tenants(tenant_id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('owner','admin','member','viewer')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY(user_id,tenant_id)
  )`;
  await db`CREATE INDEX IF NOT EXISTS nexora_memberships_tenant_idx ON nexora_memberships(tenant_id,status)`;
  await db`CREATE TABLE IF NOT EXISTS nexora_memory (
    id BIGSERIAL PRIMARY KEY, scope TEXT NOT NULL DEFAULT 'agency',
    tenant_id TEXT NOT NULL DEFAULT 'agency' REFERENCES nexora_tenants(tenant_id),
    agent TEXT NOT NULL, kind TEXT NOT NULL, content TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`;
  await db`ALTER TABLE nexora_memory ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'agency'`;
  await db`CREATE INDEX IF NOT EXISTS nexora_memory_tenant_agent_idx ON nexora_memory(tenant_id,agent,created_at DESC)`;
  await db`CREATE TABLE IF NOT EXISTS nexora_task_runs (
    id BIGSERIAL PRIMARY KEY,
    tenant_id TEXT NOT NULL DEFAULT 'agency' REFERENCES nexora_tenants(tenant_id),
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
  await db`ALTER TABLE nexora_task_runs ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'agency'`;
  await db`CREATE INDEX IF NOT EXISTS nexora_task_runs_tenant_created_idx ON nexora_task_runs(tenant_id,created_at DESC)`;
  await db`CREATE TABLE IF NOT EXISTS nexora_task_steps (
    id BIGSERIAL PRIMARY KEY,
    task_run_id BIGINT NOT NULL REFERENCES nexora_task_runs(id) ON DELETE CASCADE,
    tenant_id TEXT NOT NULL DEFAULT 'agency' REFERENCES nexora_tenants(tenant_id),
    step_key TEXT NOT NULL,
    status TEXT NOT NULL,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(task_run_id, step_key)
  )`;
  await db`ALTER TABLE nexora_task_steps ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'agency'`;
  await db`CREATE INDEX IF NOT EXISTS nexora_task_steps_tenant_run_idx ON nexora_task_steps(tenant_id,task_run_id,id)`;
  await db`CREATE TABLE IF NOT EXISTS nexora_api_limits (
    bucket TEXT PRIMARY KEY,
    hits INTEGER NOT NULL DEFAULT 0,
    window_start TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`;
  return db;
}
export async function readMemory(agent, limit = 8, tenantId = "agency") {
  const db = await ensureMemory(), tenant=validTenantId(tenantId);
  const rows = await db`SELECT tenant_id,agent,kind,content,metadata,created_at FROM nexora_memory
    WHERE tenant_id=${tenant} AND agent=${agent}
    ORDER BY created_at DESC LIMIT ${Math.max(1,Math.min(50,Number(limit)||8))}`;
  return rows.filter(row=>memoryBelongsToTenant(row,tenant)).reverse();
}
export async function writeMemory(agent, kind, content, metadata = {}, tenantId = "agency") {
  const db = await ensureMemory(), tenant=validTenantId(tenantId);
  const rows=await db`SELECT tenant_id FROM nexora_tenants WHERE tenant_id=${tenant} AND status='active' LIMIT 1`;
  if(!rows.length) throw new Error("Empresa no activa o inexistente.");
  await db`INSERT INTO nexora_memory(scope,tenant_id,agent,kind,content,metadata)
    VALUES(${tenant},${tenant},${agent},${kind},${content},${JSON.stringify(metadata)}::jsonb)`;
  return true;
}
export async function createTaskRun(task, tenantId = "agency") {
  const db = await ensureMemory(), tenant=validTenantId(tenantId);
  const rows = await db`INSERT INTO nexora_task_runs(tenant_id,task,status)
    SELECT tenant_id,${task},'running' FROM nexora_tenants WHERE tenant_id=${tenant} AND status='active'
    RETURNING id`;
  return rows[0]?.id ?? null;
}
export async function finishTaskRun(id, values = {}, tenantId = "agency") {
  if (!id) return false;
  const db = await ensureMemory(), tenant=validTenantId(tenantId);
  await db`UPDATE nexora_task_runs SET status=${values.status || "completed"},
    agents=${JSON.stringify(values.agents || [])}::jsonb,
    answer=${values.answer || null}, error=${values.error || null},
    provider=${values.provider || null}, model=${values.model || null},
    updated_at=NOW() WHERE id=${id} AND tenant_id=${tenant}`;
  return true;
}
export async function recordTaskStep(taskRunId, stepKey, status, details = {}, tenantId = "agency") {
  if (!taskRunId || !/^[a-z0-9:_-]{1,100}$/i.test(String(stepKey))) throw new Error("Identificador de paso no válido.");
  const allowed = new Set(["running","completed","failed","partial"]);
  if (!allowed.has(status)) throw new Error("Estado de paso no válido.");
  const db = await ensureMemory(), tenant=validTenantId(tenantId), payload = JSON.stringify(details || {});
  await db`INSERT INTO nexora_task_steps(task_run_id,tenant_id,step_key,status,details,started_at,completed_at)
    SELECT r.id,r.tenant_id,${stepKey},${status},${payload}::jsonb,
      CASE WHEN ${status}='running' THEN NOW() ELSE NULL END,
      CASE WHEN ${status} IN ('completed','failed','partial') THEN NOW() ELSE NULL END
    FROM nexora_task_runs r WHERE r.id=${taskRunId} AND r.tenant_id=${tenant}
    ON CONFLICT(task_run_id,step_key) DO UPDATE SET
      status=EXCLUDED.status,
      details=EXCLUDED.details,
      started_at=CASE WHEN EXCLUDED.status='running' THEN NOW() ELSE nexora_task_steps.started_at END,
      completed_at=CASE WHEN EXCLUDED.status IN ('completed','failed','partial') THEN NOW() ELSE NULL END,
      updated_at=NOW()`;
  return true;
}
export async function listTaskRuns(limit = 20, tenantId = "agency") {
  const db = await ensureMemory(), tenant=validTenantId(tenantId);
  const rows=await db`SELECT r.id,r.tenant_id,r.task,r.status,r.agents,r.answer,r.error,r.provider,r.model,r.created_at,r.updated_at,
    COALESCE((SELECT json_agg(json_build_object(
      'step_key',s.step_key,'status',s.status,'details',s.details,
      'started_at',s.started_at,'completed_at',s.completed_at,'updated_at',s.updated_at
    ) ORDER BY s.id) FROM nexora_task_steps s WHERE s.task_run_id=r.id AND s.tenant_id=r.tenant_id),'[]'::json) AS steps
    FROM nexora_task_runs r WHERE r.tenant_id=${tenant}
    ORDER BY r.created_at DESC LIMIT ${Math.max(1,Math.min(50,Number(limit)||20))}`;
  return rows.filter(row=>taskBelongsToTenant(row,tenant));
}

export async function hasActiveTenantMembership(userId, tenantId, role) {
  const tenant=validTenantId(tenantId);
  if(tenant==="agency" && String(userId)==="agency-operator" && String(role)==="operator") return true;
  const db=await ensureMemory();
  const rows=await db`SELECT 1 FROM nexora_memberships m
    JOIN nexora_users u ON u.user_id=m.user_id
    JOIN nexora_tenants t ON t.tenant_id=m.tenant_id
    WHERE m.user_id=${String(userId)} AND m.tenant_id=${tenant}
      AND m.role=${String(role)} AND m.status='active'
      AND u.status='active' AND t.status='active'
    LIMIT 1`;
  return rows.length>0;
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
