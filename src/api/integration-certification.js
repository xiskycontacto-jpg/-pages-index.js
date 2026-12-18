import orchestrate from "./orchestrate.js";
export default async function handler(req, res) {
  if (process.env.VERCEL_ENV !== "preview") return res.status(404).json({ ok: false });
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "Method not allowed" });
  const result = {
    statusCode: 200, headers: {}, body: null,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; }
  };
  await orchestrate({
    method: "POST", headers: {},
    body: { task: "PRUEBA DE CALIDAD DE SÍNTESIS: propone una oferta piloto de automatización de respuestas para pequeñas empresas. Solo presenta como hechos los datos expresamente aportados en esta misión o la evidencia operativa del sistema. Si los especialistas proponen precios o costes distintos, declara la discrepancia y no inventes una cifra definitiva. No inventes conectores, clientes, costes reales ni datos de mercado. Incluye hipótesis claramente marcadas y próximos pasos de validación. No contactes a nadie ni publiques nada." }
  }, result);
  return res.status(result.statusCode).json({ ...result.body, certification_probe: true, preview_only: true });
}
