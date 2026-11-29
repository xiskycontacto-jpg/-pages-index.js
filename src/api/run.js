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
  const verifiedRuntimeContext = agent === "automation-engineer" ? "\\n\\nCONTEXTO TÉCNICO VERIFICADO DEL REPOSITORIO NEXORA (fuente: archivos inspeccionados; no extrapolar):\\n- Rutas existentes: GET /api/health, GET /api/agents, GET /api/tasks, POST /api/run, POST /api/orchestrate y POST /api/image.\\n- POST /api/orchestrate registra la tarea, selecciona especialistas y llama a executeAgent dentro del runtime.\\n- Los proveedores LLM configurables son Groq y OpenRouter; en la prueba de preview, /api/health confirmó Groq operativo con modelo openai/gpt-oss-120b.\\n- src/lib/memory.js crea las tablas nexora_memory y nexora_task_runs en Neon/Postgres.\\n- /api/health solo comprueba que FIRECRAWL_API_KEY existe; el código inspeccionado todavía no demuestra una búsqueda Firecrawl ejecutada desde SUPREMA.\\n- /api/image llama a Cloudflare Workers AI con @cf/black-forest-labs/flux-1-schnell; el health de preview informó que faltan CLOUDFLARE_API_TOKEN y CLOUDFLARE_ACCOUNT_ID.\\n- En los archivos inspeccionados NO constan /suprema/ingreso, JWT/RSA/JWKS, SupremaService, SupremaVerifier, suprema_events ni suprema_audit.log. No los presentes como existentes.\\n- No consta una capa implementada que publique en redes sociales o ejecute acciones en cuentas externas.\\n\\nREGLA ESPECIAL DE VERIFICACIÓN TÉCNICA: distingue explícitamente (A) VERIFICADO EN CÓDIGO, citando la ruta de archivo; (B) NO CONSTA EN EL CÓDIGO INSPECCIONADO; (C) PRUEBA PENDIENTE. Nunca inventes endpoints, clases, tablas, protocolos, tokens, logs ni componentes para completar un checklist. Si no puedes probar un punto, no lo conviertas en hecho." : "";\n  const specialistSystem=role+"\\n\\nREGLAS DE EJECUCIÓN DE ESTA DELEGACIÓN:\\n- Atiende exclusivamente la misión incluida en el mensaje actual.\\n- No reutilices ni inventes conversaciones, misiones, entregables, archivos, métricas o datos anteriores.\\n- No afirmes que has navegado, llamado APIs, consultado archivos o accedido a sistemas externos si esta ejecución no te proporciona una herramienta y una prueba.\\n- No digas que has leído o escrito en bases de datos; la persistencia la gestiona el orquestador.\\n- Si faltan datos, marca DESCONOCIDO o PENDIENTE DE VALIDAR.\\n- Entrega trabajo concreto para la misión actual, no una auditoría genérica de Nexora."+verifiedRuntimeContext;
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
