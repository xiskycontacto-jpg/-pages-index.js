const agents = [
  ["suprema","SUPREMA","Dirección","Arquitecta y orquesta Nexora IA."],
  ["opportunity-hunter","Opportunity Hunter","Oportunidades","Investiga clientes y oportunidades monetizables."],
  ["money-growth","Money & Growth","Monetización","Diseña ofertas, precios y crecimiento."],
  ["sales-copilot","Sales Copilot","Ventas","Prepara propuestas y argumentarios."],
  ["social-media","Social Media Manager","Marketing","Diseña estrategias y calendarios."],
  ["content-factory","Content Factory","Contenido","Produce contenido listo para revisar."],
  ["music-video","Music & Video Producer","Música","Desarrolla proyectos musicales."],
  ["automation-engineer","Automation Engineer","Automatización","Diseña automatizaciones seguras."]
].map(([id,name,area,mission]) => ({id,name,area,mission}));

const ALLOWED_ORIGINS = new Set([
  "https://nexora-ia-web.vercel.app",
  "https://nexora-ia-5k650bv9n-francesc-s-projects.vercel.app"
]);

export default function handler(req,res) {
  const origin = String(req.headers?.origin || "");
  if (ALLOWED_ORIGINS.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Cache-Control","no-store");
  if (req.method === "OPTIONS") {
    if (!ALLOWED_ORIGINS.has(origin)) {
      return res.status(403).json({ok:false,error:"Origen no autorizado"});
    }
    res.setHeader("Access-Control-Allow-Methods","GET, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers","Content-Type");
    res.setHeader("Access-Control-Max-Age","600");
    return res.status(204).end();
  }
  if (req.method !== "GET") {
    res.setHeader("Allow","GET, OPTIONS");
    return res.status(405).json({ok:false,error:"Método no permitido"});
  }
  return res.status(200).json({
    ok:true,
    agency:"Nexora IA",
    orchestrator:"SUPREMA",
    version:"3.8.0",
    agents
  });
}
