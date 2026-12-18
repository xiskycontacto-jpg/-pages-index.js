import orchestrate from "./orchestrate.js";

export const config = { maxDuration: 300 };

export default async function handler(req,res) {
  res.setHeader("Cache-Control","private, no-store");
  if(req.method!=="GET") return res.status(405).json({ok:false,error:"Método no permitido"});
  if(process.env.VERCEL_ENV!=="preview" || process.env.VERCEL_GIT_COMMIT_REF!=="nexora/audit-and-free-launch") {
    return res.status(404).json({ok:false,error:"Prueba disponible únicamente en la rama Preview protegida."});
  }
  const inner={
    code:200,body:null,
    setHeader(){return this;},
    status(code){this.code=code;return this;},
    json(body){this.body=body;return this;}
  };
  await orchestrate({
    method:"POST",
    body:{task:"PRUEBA REAL DE INTEGRACIÓN NEXORA — 18/12/2026. SUPREMA: verifica esta misión usando las conexiones reales de esta ejecución. Coordina al menos un especialista, pide un análisis breve sobre el estado de conexión LLM Groq y memoria Neon según el contexto disponible, separa hechos comprobados de inferencias, y entrega una síntesis ejecutiva con resultado, agente delegado y cualquier limitación. No inventes métricas ni afirmes consultas externas que no hayas realizado. Esta es una prueba técnica interna, no una tarea comercial."}
  },inner);
  return res.status(inner.code).json({
    test:"nexora-live-orchestration",
    environment:"preview",
    branch:process.env.VERCEL_GIT_COMMIT_REF,
    http_status:inner.code,
    result:inner.body
  });
}
