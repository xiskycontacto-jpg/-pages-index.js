import orchestrate from "./orchestrate.js";
import { ensureMemory } from "../lib/memory.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "Method not allowed" });
  if (process.env.VERCEL_ENV !== "preview") return res.status(404).json({ ok: false, error: "Not found" });
  if (!process.env.NEXORA_QA_GATE || req.query?.key !== process.env.NEXORA_QA_GATE) {
    return res.status(404).json({ ok: false, error: "Not found" });
  }

  try {
    const db = await ensureMemory();
    await db`CREATE TABLE IF NOT EXISTS nexora_qa_runs (
      id TEXT PRIMARY KEY,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`;
    const lock = await db`INSERT INTO nexora_qa_runs(id)
      VALUES ('suprema-orchestrator-once-20261204-fix3')
      ON CONFLICT DO NOTHING RETURNING id`;
    if (!lock.length) return res.status(409).json({ ok: false, error: "QA run already consumed." });

    const reqMock = {
      method: "POST",
      body: {
        task: "PRUEBA QA CONTROLADA FINAL 2. Delega expresamente en Opportunity Hunter y Money & Growth. Analiza una oferta hipotética para clínicas dentales pequeñas en España de recuperación de llamadas perdidas y gestión automatizada de solicitudes de cita. Entrega problema y cliente objetivo, oportunidad, evidencias verificadas disponibles (si no hay, decláralo), hipótesis de precio mensual por clínica, coste directo por clínica, margen bruto con fórmula, costes fijos mensuales y punto de equilibrio. Incluye Decisión: TEST y lista de validaciones. No navegues ni afirmes evidencia externa. Todas las cifras serán HIPÓTESIS ILUSTRATIVAS, no hechos."
      }
    };
    const result = { statusCode: 200, body: null };
    const resMock = {
      status(code) { result.statusCode = code; return this; },
      json(body) { result.body = body; return this; }
    };
    await orchestrate(reqMock, resMock);
    return res.status(result.statusCode).json({
      qa: "suprema-orchestrator-live-preview-final",
      executed_at: new Date().toISOString(),
      result: result.body
    });
  } catch (error) {
    return res.status(500).json({ ok: false, error: error?.message || "QA execution failed" });
  }
}
