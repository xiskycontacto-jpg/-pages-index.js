import orchestrate from "./orchestrate.js";
export default async function handler(req, res) {
  if (process.env.VERCEL_ENV !== "preview") return res.status(404).json({ ok: false });
  if (req.method !== "GET") return res.status(405).json({ ok: false });
  const result = { statusCode: 200, body: null, setHeader(){}, status(code){this.statusCode=code;return this;}, json(value){this.body=value;return this;} };
  await orchestrate({method:"POST",headers:{},body:{task:"Prueba final de síntesis: define una oferta piloto de automatización de respuestas para pequeñas empresas. No inventes sectores, clínicas, clientes, costes, precios de mercado, conectores ni integraciones. Marca todo supuesto como no validado. Si los especialistas discrepan, declara la discrepancia. No realices acciones externas."}},result);
  return res.status(result.statusCode).json({...result.body,certification_probe:true,preview_only:true});
}
