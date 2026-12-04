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
      VALUES ('suprema-orchestrator-once-20261204-fix6')
      ON CONFLICT DO NOTHING RETURNING id`;
    if (!lock.length) return res.status(409).json({ ok: false, error: "QA run already consumed." });

    const reqMock = {
      method: "POST",
      body: {
        task: "PRUEBA QA FINANCIERA CONTROLADA. Delega expresamente solo en Money & Growth. Diseña un modelo financiero hipotético para un servicio SaaS dirigido a clínicas dentales pequeñas en España. Entrega precio mensual por clínica, coste directo variable por clínica, margen bruto en euros y porcentaje con fórmula, costes fijos mensuales, punto de equilibrio en número de clínicas, Decisión: TEST y validaciones pendientes. Mantén un único escenario coherente, no inventes evidencias externas y etiqueta todas las cifras como HIPÓTESIS ILUSTRATIVAS."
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
