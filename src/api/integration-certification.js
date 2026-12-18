import orchestrate from "./orchestrate.js";

// Temporary certification probe. Vercel Preview is SSO-protected; never expose in Production.
export default async function handler(req, res) {
  if (process.env.VERCEL_ENV !== "preview") return res.status(404).json({ ok: false });
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "Method not allowed" });
  const result = {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; }
  };
  await orchestrate({
    method: "POST",
    body: {
      task: "CERTIFICACIÓN INTERNA DE NEXORA IA: analiza una oferta digital sencilla para pymes basada en automatización de atención de consultas. Delega el análisis entre los especialistas adecuados, separa hipótesis de hechos, propone una oferta inicial, un precio de prueba como hipótesis y tres pasos de validación. No contactes clientes, no publiques nada, no compres servicios y no afirmes que has ejecutado acciones externas."
    },
    headers: {}
  }, result);
  return res.status(result.statusCode).json({
    ...result.body,
    certification_probe: true,
    preview_only: true
  });
}
