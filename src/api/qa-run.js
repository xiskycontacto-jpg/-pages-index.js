import orchestrate from "./orchestrate.js";

export const config = { maxDuration: 300 };

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "Method not allowed" });
  if (!process.env.NEXORA_QA_GATE || req.query?.token !== process.env.NEXORA_QA_GATE) {
    return res.status(404).json({ ok: false, error: "Not found" });
  }
  const lockKey = "__nexoraSupremaQaOnce20261204Fix9";
  if (globalThis[lockKey]) return res.status(409).json({ ok: false, error: "QA run already consumed" });
  globalThis[lockKey] = true;
  const task = [
    "PRUEBA INTEGRAL CONTROLADA DE SUPREMA. Analiza una oferta piloto para clínicas dentales locales que quieren recuperar llamadas perdidas y solicitudes de cita no atendidas mediante un asistente de IA.",
    "Opportunity Hunter: identifica cliente objetivo, problema, oportunidad, evidencias disponibles y validaciones pendientes. No inventes clínicas, fuentes ni demanda local.",
    "Money & Growth: construye un único escenario financiero mensual en euros con precio por clínica, coste directo variable por clínica, margen bruto en euros y porcentaje con fórmula, costes fijos mensuales, punto de equilibrio en número de clínicas, decisión GO/TEST/NO-GO y supuestos. Todas las cifras no verificadas deben etiquetarse como HIPÓTESIS ILUSTRATIVAS.",
    "SUPREMA debe coordinar ambos especialistas, conservar todos los entregables, separar hechos/hipótesis/validaciones y guardar la misión en el historial. No afirmes que se han contactado clínicas ni verificado fuentes externas."
  ].join("\n\n");
  const reqMock = { method: "POST", body: { agent: "suprema", task }, headers: {}, query: {} };
  const resMock = {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.payload = payload; return this; },
    setHeader() { return this; },
    end(body) { this.body = body; return this; }
  };
  try {
    await orchestrate(reqMock, resMock);
    return res.status(resMock.statusCode || 200).json(resMock.payload || { ok: false, error: "Orchestrator returned no JSON payload" });
  } catch (error) {
    return res.status(500).json({ ok: false, error: error?.message || "QA execution failed" });
  }
}
