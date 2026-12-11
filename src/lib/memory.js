import { neon } from "@neondatabase/serverless";
import { createHash } from "node:crypto";

let client;
function sql() {
  const runtime = process.env.VERCEL_ENV || "development";
  let url;
  if (runtime !== "production") {
    url = process.env.NEXORA_NONPROD_DATABASE_URL;
    if (!url) throw new Error("Base de datos bloqueada: configura NEXORA_NONPROD_DATABASE_URL para Preview/Development. No se permite reutilizar la conexión de producción.");
    const identity = (raw) => {
      try {
        const parsed = new URL(raw);
        if (!["postgres:", "postgresql:"].includes(parsed.protocol) || !parsed.hostname || parsed.pathname === "/") return null;
        return parsed.protocol + "//" + parsed.hostname.toLowerCase() + parsed.pathname;
      } catch { return null; }
    };
    const isolatedIdentity = identity(url);
    if (!isolatedIdentity) throw new Error("Base de datos bloqueada: la URL no productiva no es válida.");
    const productionUrls = [process.env.POSTGRES_URL, process.env.DATABASE_URL, process.env.POSTGRES_URL_NON_POOLING].filter(Boolean);
    if (productionUrls.some(candidate => identity(candidate) === isolatedIdentity)) {
      throw new Error("Base de datos bloqueada: la conexión Preview coincide con una URL de producción.");
    }
    const productionHost = process.env.POSTGRES_HOST || process.env.PGHOST;
    const productionDatabase = process.env.POSTGRES_DATABASE || process.env.PGDATABASE;
    if (productionHost && productionDatabase) {
      const parsed = new URL(url);
      if (parsed.hostname.toLowerCase() === String(productionHost).toLowerCase() &&
          parsed.pathname.slice(1) === String(productionDatabase)) {
        throw new Error("Base de datos bloqueada: la conexión Preview coincide con la base de producción.");
      }
    }
  } else {
    url = process.env.POSTGRES_URL || process.env.DATABASE_URL || process.env.POSTGRES_URL_NON_POOLING;
    if (!url) throw new Error("Falta POSTGRES_URL o DATABASE_URL");
  }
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
  await db`CREATE TABLE IF NOT EXISTS nexora_api_limits (
    bucket TEXT PRIMARY KEY,
    hits INTEGER NOT NULL DEFAULT 0,
    window_start TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`;
  await db`CREATE TABLE IF NOT EXISTS nexora_services (
    id BIGSERIAL PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    price TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`;
  await db`CREATE INDEX IF NOT EXISTS nexora_services_created_idx ON nexora_services(created_at DESC)`;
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
export async function listTaskRuns(limit = 20) {
  const db = await ensureMemory();
  return await db`SELECT id,task,status,agents,answer,error,provider,model,created_at,updated_at
    FROM nexora_task_runs ORDER BY created_at DESC LIMIT ${Math.max(1,Math.min(50,Number(limit)||20))}`;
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


// Durable service catalogue. Duplicate codes are never overwritten silently.
export async function createServiceRecord({code,name,description,price=null}) {
  const db = await ensureMemory();
  const rows = await db`INSERT INTO nexora_services(code,name,description,price)
    VALUES(${code},${name},${description},${price})
    ON CONFLICT(code) DO NOTHING
    RETURNING id,code,name,description,price,status,created_at`;
  if (rows[0]) return {created:true,service:rows[0]};
  const existing = await db`SELECT id,code,name,description,price,status,created_at
    FROM nexora_services WHERE code=${code} LIMIT 1`;
  return {created:false,service:existing[0]||null};
}
export async function listServices(limit=100) {
  const db = await ensureMemory();
  return await db`SELECT id,code,name,description,price,status,created_at,updated_at
    FROM nexora_services ORDER BY created_at DESC LIMIT ${Math.max(1,Math.min(200,Number(limit)||100))}`;
}
