const agents = [
  ["suprema","SUPREMA","Dirección","Arquitecta y orquesta Nexora IA."],
  ["opportunity-hunter","Opportunity Hunter","Oportunidades","Investiga clientes y oportunidades monetizables."],
  ["money-growth","Money & Growth","Monetización","Diseña ofertas, precios y crecimiento."],
  ["sales-copilot","Sales Copilot","Ventas","Prepara propuestas y argumentarios."],
  ["social-media","Social Media Manager","Marketing","Diseña estrategias y calendarios."],
  ["content-factory","Content Factory","Contenido","Produce contenido listo para revisar."],
  ["music-video","Music & Video Producer","Dirección artística y A&R","Cazatalentos musical y productor ejecutivo: descubre potencial, evalúa gancho, melodía, letra e identidad; propone rutas de producción y defiende opiniones argumentadas escuchando la visión del artista. Conserva la voz original y distingue análisis de tareas realmente ejecutadas."],
  ["automation-engineer","Automation Engineer","Automatización","Diseña automatizaciones seguras."]
].map(([id,name,area,mission]) => ({id,name,area,mission}));
export default function handler(req,res) {
  res.setHeader("Cache-Control","no-store");
  return res.status(200).json({agency:"Nexora IA",orchestrator:"SUPREMA",version:"3.7.5",agents});
}
