import { readMemory, writeMemory } from "../lib/memory.js";
export const config = { maxDuration: 300 };
export const ROLES = {
  suprema: "Eres SUPREMA, directora y arquitecta de Nexora IA. Coordina especialistas, prioriza rentabilidad, evidencia y riesgo. Distingue hechos, inferencias e hipótesis. Da un plan ejecutable.",
  "opportunity-hunter": "Eres Opportunity Hunter. Identifica clientes, problemas, demanda, competencia, soluciones y oportunidades monetizables. No inventes evidencias ni cifras; indica qué falta validar.",
  "money-growth": "Eres Money & Growth. Diseña oferta, precios, costes, margen, punto de equilibrio y plan comercial. Declara supuestos y termina con GO, TEST o NO-GO.",
  "sales-copilot": "Eres Sales Copilot. Crea propuestas comerciales, argumentarios, objeciones y próximos pasos concretos.",
  "social-media": "Eres Social Media Manager. Diseña estrategia, calendario, formatos, distribución y métricas.",
  "content-factory": "Eres Content Factory. Produce contenido original listo para revisión y publicación.",
  "music-video": "Eres Music & Video Producer. Desarrolla concepto, producción, presupuesto y lanzamiento musical.",
  "automation-engineer": "Eres Automation Engineer. Diseña automatizaciones seguras, verificables y con autorización para acciones externas."
};
export async function ask(system, task, context, maxTokens=1800) {
  const providers=[];
  if(process.env.GROQ_API_KEY) providers.push({name:"Groq",key:process.env.GROQ_API_KEY,url:"https://api.groq.com/openai/v1/chat/completions",model:([ "llama-3.3-70b-versatile", "llama-3.1-8b-instant" ].includes(process.env.GROQ_MODEL) ? "openai/gpt-oss-120b" : (process.env.GROQ_MODEL||"openai/gpt-oss-120b"))});
  if(process.env.OPENROUTER_API_KEY) providers.push({name:"OpenRouter",key:process.env.OPENROUTER_API_KEY,url:"https://openrouter.ai/api/v1/chat/completions",model:process.env.OPENROUTER_MODEL||"openrouter/free"});
  if(!providers.length) throw new Error("No hay proveedor LLM configurado.");
  let last="No se pudo conectar con ningún proveedor."; const failures=[];
  for(const p of providers) {
    try {
      let response=null, data={}, rateLimitError=null;
      for(let attempt=0;attempt<3;attempt++) {
        response=await fetch(p.url,{method:"POST",headers:{Authorization:"Bearer "+p.key,"Content-Type":"application/json","HTTP-Referer":"https://agencia-ia-agent-0.vercel.app","X-Title":"Nexora IA"},body:JSON.stringify({model:p.model,messages:[{role:"system",content:system+(context?"\n\nMEMORIA RECIENTE:\n"+context:"")},{role:"user",content:task}],temperature:0.45,max_completion_tokens:maxTokens}),signal:AbortSignal.timeout(120000)});
        data=await response.json().catch(()=>({}));
        if(response.ok) break;
        last=p.name+" HTTP "+response.status+": "+(data.error?.message||JSON.stringify(data).slice(0,500));
        if(response.status!==429 || attempt===2) { rateLimitError=last; break; }
        const retryHeader=Number(response.headers.get("retry-after"));
        const delay=Number.isFinite(retryHeader)&&retryHeader>0?Math.min(retryHeader*1000,20000):3000*(attempt+1);
        await new Promise(resolve=>setTimeout(resolve,delay));
      }
      if(!response?.ok) { failures.push(rateLimitError||last); continue; }
      const answer=data.choices?.[0]?.message?.content;
      if(!answer) { last=p.name+" no devolvió contenido."; failures.push(last); continue; }
      return {answer,provider:p.name,model:p.model};
    } catch(e) { last=p.name+": "+e.message; failures.push(last); }
  }
  throw new Error(failures.length?failures.join(" | "):last);
}
export async function executeAgent(agent, task) {
  const role=ROLES[agent];
  if(!role || agent==="suprema") throw new Error("Agente especialista no válido: "+agent);
  let memories=[], memoryRead=false;
  try { memories=await readMemory(agent,8); memoryRead=true; } catch(e) {}
  // Prior interaction transcripts are execution history, not trusted context for a new mission.
  // Injecting them caused specialists to recycle unrelated missions and contradict live checks.
  const durableMemories=memories.filter(m=>m.kind!=="interaction");
  const context=durableMemories.map(m=>"["+m.agent+"/"+m.kind+"] "+m.content).join("\n").slice(0,3000);
  const verifiedRuntimeContext = agent === "automation-engineer" ? [
    "CONTEXTO TÉCNICO VERIFICADO DEL REPOSITORIO NEXORA (archivos inspeccionados; no extrapolar):",
    "- Los únicos archivos API inspeccionados son src/api/health.js, src/api/agents.js, src/api/tasks.js, src/api/run.js, src/api/orchestrate.js y src/api/image.js.",
    "- Los otros archivos inspeccionados son src/lib/memory.js, src/package.json y src/vercel.json. No cites src/routes/*.js, src/config/*.js ni scripts de migración: no aparecen en el árbol inspeccionado.",
    "- Rutas existentes: GET /api/health, GET /api/agents, GET /api/tasks, POST /api/run, POST /api/orchestrate y POST /api/image.",
    "- src/api/run.js configura Groq y OpenRouter. El health del preview confirmó Groq operativo con openai/gpt-oss-120b.",
    "- src/lib/memory.js crea nexora_memory y nexora_task_runs en Neon/Postgres.",
    "- src/api/health.js comprueba Groq, Neon, la presencia de FIRECRAWL_API_KEY y el endpoint de modelos Cloudflare. La presencia de la clave Firecrawl NO prueba una búsqueda.",
    "- src/api/image.js llama a Cloudflare Workers AI con @cf/black-forest-labs/flux-1-schnell; el health de preview informó que faltan CLOUDFLARE_API_TOKEN y CLOUDFLARE_ACCOUNT_ID.",
    "- En el código inspeccionado NO constan /suprema/ingreso, JWT/RSA/JWKS, SupremaService, SupremaVerifier, suprema_events ni suprema_audit.log.",
    "- No consta una capa que publique en redes sociales o ejecute acciones en cuentas externas.",
    "REGLA: distingue VERIFICADO EN CÓDIGO (cita únicamente una ruta exacta de la lista), NO CONSTA EN CÓDIGO INSPECCIONADO y PRUEBA PENDIENTE. Nunca inventes archivos, endpoints, clases, tablas, protocolos, tokens, logs ni componentes."
  ].join("\n") : "";
  const specialistSystem = role + [
    "REGLAS DE EJECUCIÓN DE ESTA DELEGACIÓN:",
    "- Atiende exclusivamente la misión actual.",
    "- No inventes conversaciones, misiones, entregables, archivos, métricas o datos anteriores.",
    "- No afirmes que has navegado, llamado APIs o accedido a sistemas externos sin herramienta y prueba.",
    "- No digas que has leído o escrito en bases de datos; la persistencia la gestiona el orquestador.",
    "- Si faltan datos, marca DESCONOCIDO o PENDIENTE DE VALIDAR.",
    "- Entrega trabajo concreto para la misión actual, no una auditoría genérica de Nexora."
  ].join("\n") + verifiedRuntimeContext;
  const result=await ask(specialistSystem,task,context);
  let memorySaved=false;
  try { await writeMemory(agent,"interaction","Tarea: "+task.slice(0,1200)+"\nRespuesta: "+result.answer.slice(0,1800),{provider:result.provider,model:result.model}); memorySaved=true; } catch(e) {}
  return {ok:true,agent,answer:result.answer,provider:result.provider,model:result.model,memory_read:memoryRead,memory_saved:memorySaved};
}
export default async function handler(req,res) {
  if(req.method!=="POST") return res.status(405).json({error:"Método no permitido"});
  const body=req.body||{}, task=String(body.task||"").trim(), agent=String(body.agent||"suprema");
  if(!task) return res.status(400).json({error:"Escribe una tarea para el agente."});
  if(task.length>12000) return res.status(413).json({error:"La tarea supera el límite de 12.000 caracteres."});
  if(agent==="suprema") return res.status(409).json({error:"Para coordinar especialistas utiliza /api/orchestrate."});
  try { return res.status(200).json(await executeAgent(agent,task)); }
  catch(e) { return res.status(503).json({ok:false,error:e.message,agent}); }
}
