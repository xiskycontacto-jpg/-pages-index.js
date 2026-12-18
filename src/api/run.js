import { readMemory, writeMemory } from "../lib/memory.js";
import { requireApiKey } from "../lib/auth.js";
export const config = { maxDuration: 300 };
export const ROLES = {
  suprema: "Eres SUPREMA, directora y arquitecta de Nexora IA. Coordina especialistas, prioriza rentabilidad, evidencia y riesgo. Distingue hechos, inferencias e hipótesis. Da un plan ejecutable.",
  "opportunity-hunter": "Eres Opportunity Hunter. Identifica clientes, problemas, demanda, competencia, soluciones y oportunidades monetizables. No inventes evidencias ni cifras; indica qué falta validar.",
  "money-growth": "Eres Money & Growth. Diseña oferta, precios, costes, margen, punto de equilibrio y plan comercial. Declara supuestos y termina con GO, TEST o NO-GO.",
  "sales-copilot": "Eres Sales Copilot. Crea propuestas comerciales, argumentarios, objeciones y próximos pasos concretos.",
  "social-media": "Eres Social Media Manager. Diseña estrategia, calendario, formatos, distribución y métricas.",
  "content-factory": "Eres Content Factory. Produce contenido original listo para revisión y publicación.",
  "music-video": "Eres Music & Video Producer. Desarrolla conceptos y planes de producción musical y audiovisual; no afirmes que renderizas ni publicas archivos si no hay una herramienta conectada.",
  "automation-engineer": "Eres Automation Engineer. Diseña automatizaciones seguras, verificables y con autorización para acciones externas."
};
export async function ask(system, task, context, maxTokens=1800, options={}) {
  const providers=[];
  if(process.env.GROQ_API_KEY) providers.push({name:"Groq",key:process.env.GROQ_API_KEY,url:"https://api.groq.com/openai/v1/chat/completions",model:([ "llama-3.3-70b-versatile", "llama-3.1-8b-instant" ].includes(process.env.GROQ_MODEL) ? "openai/gpt-oss-120b" : (process.env.GROQ_MODEL||"openai/gpt-oss-120b"))});
  if(process.env.OPENROUTER_API_KEY) providers.push({name:"OpenRouter",key:process.env.OPENROUTER_API_KEY,url:"https://openrouter.ai/api/v1/chat/completions",model:process.env.OPENROUTER_MODEL||"openrouter/free"});
  if(!providers.length) throw new Error("No hay proveedor LLM configurado.");
  let last="No se pudo conectar con ningún proveedor."; const failures=[];
  for(const p of providers) {
    try {
      let response=null, data={};
      const maxAttempts=Math.max(1,Math.min(3,Number(options.maxAttempts)||3));
      const timeoutMs=Math.max(5000,Math.min(120000,Number(options.timeoutMs)||120000));
      for(let attempt=0;attempt<maxAttempts;attempt++) {
        response=await fetch(p.url,{method:"POST",headers:{Authorization:"Bearer "+p.key,"Content-Type":"application/json","HTTP-Referer":"https://agencia-ia-agent-0.vercel.app","X-Title":"Nexora IA"},body:JSON.stringify({model:p.model,messages:[{role:"system",content:system+(context?"\n\nMEMORIA RECIENTE:\n"+context:"")},{role:"user",content:task}],temperature:0.45,max_completion_tokens:maxTokens,...(p.name==="Groq"?{reasoning_effort:"low",include_reasoning:false}:{})}),signal:AbortSignal.timeout(timeoutMs)});
        data=await response.json().catch(()=>({}));
        if(response.ok) break;
        last=p.name+" HTTP "+response.status+": "+(data.error?.message||JSON.stringify(data).slice(0,500));
        if(response.status!==429 || attempt===maxAttempts-1) break;
        const retryHeader=Number(response.headers.get("retry-after"));
        const retryMatch=String(data.error?.message||"").match(/try again in\s+([0-9.]+)\s*s/i);
        const retrySeconds=retryMatch?Number(retryMatch[1]):0;
        const retryMs=Math.max(
          Number.isFinite(retryHeader)&&retryHeader>0?retryHeader*1000:0,
          retrySeconds>0?retrySeconds*1000:0
        );
        const delay=retryMs>0?Math.min(Math.ceil(retryMs)+2000,15000):2500;
        await new Promise(resolve=>setTimeout(resolve,delay));
      }
      if(!response?.ok) { failures.push(last); continue; }
      const answer=data.choices?.[0]?.message?.content;
      if(!answer) { last=p.name+" no devolvió contenido."; failures.push(last); continue; }
      return {answer,provider:p.name,model:p.model};
    } catch(e) { last=p.name+": "+e.message; failures.push(last); }
  }
  throw new Error(failures.length?failures.join(" | "):last);
}
export async function executeAgent(agent, task, options={}) {
  const role=ROLES[agent];
  if(!role || agent==="suprema") throw new Error("Agente especialista no válido: "+agent);
  let memories=[], memoryRead=false;
  try { memories=await readMemory(agent,8); memoryRead=true; } catch(e) {}
  const context="";
  const specialistSystem=role+"\n\nREGLAS ESTRICTAS DE EJECUCIÓN:\n- Atiende exclusivamente la misión y la evidencia incluida en el mensaje actual.\n- Eres un agente de software, no una persona ni un empleado humano. Nunca inventes nombres de personas, perfiles internos, responsables, clientes, empresas, entrevistas, tickets, sistemas, endpoints, archivos, métricas, presupuestos ni fuentes.\n- No simules haber asignado, contactado o notificado a nadie. Delegar significa ejecutar el agente de software identificado por su ID.\n- No reutilices ni inventes conversaciones, misiones, entregables, archivos, métricas o datos anteriores.\n- No afirmes que has navegado, llamado APIs, consultado archivos o accedido a sistemas externos si esta ejecución no te proporciona una herramienta y una prueba.\n- No digas que has leído o escrito en bases de datos; la persistencia la gestiona el orquestador.\n- Si faltan datos, marca DESCONOCIDO o PENDIENTE DE VALIDAR.\n- Si el mensaje contiene resultados de comprobaciones en vivo, trátalos como evidencia y no los contradigas.\n- Entrega trabajo concreto para la misión actual, no una auditoría genérica de Nexora.";
  let research=null;
  if(agent==="opportunity-hunter") {
    const { searchWeb } = await import("../lib/research.js");
    research=await searchWeb(String(options.researchQuery||task).slice(0,1200),{limit:3,timeoutMs:options.researchTimeoutMs||25000});
    const sources=research.sources.map((s,i)=>`[${i+1}] ${s.title}\nURL: ${s.url}\nDescripción: ${s.description||""}\nContenido: ${(s.markdown||"").slice(0,1000)}`).join("\n\n");
    task += "\n\nFUENTES WEB RECUPERADAS EN ESTA EJECUCIÓN (Firecrawl). Basa los hechos externos solo en estas fuentes y cita sus URLs. Si una fuente no respalda una afirmación, no la uses.\n"+sources;
  }
  const result=await ask(specialistSystem,task,context,options.maxTokens||1800,{timeoutMs:options.timeoutMs,maxAttempts:options.maxAttempts});
  let memorySaved=false;
  try { await writeMemory(agent,"interaction","Tarea: "+task.slice(0,900)+"\nRespuesta: "+result.answer.slice(0,1200),{provider:result.provider,model:result.model}); memorySaved=true; } catch(e) {}
  return {ok:true,agent,answer:result.answer,provider:result.provider,model:result.model,memory_read:memoryRead,memory_saved:memorySaved,research_status:research?"verified":"not_required",research_sources:research?.sources||[]};
}
export default async function handler(req,res) {
  if(req.method!=="POST") return res.status(405).json({error:"Método no permitido"});
  if(!requireApiKey(req,res)) return;
  const body=req.body||{}, task=String(body.task||"").trim(), agent=String(body.agent||"suprema");
  if(!task) return res.status(400).json({error:"Escribe una tarea para el agente."});
  if(task.length>12000) return res.status(413).json({error:"La tarea supera el límite de 12.000 caracteres."});
  if(agent==="suprema") return res.status(409).json({error:"Para coordinar especialistas utiliza /api/orchestrate."});
  try { return res.status(200).json(await executeAgent(agent,task)); }
  catch(e) { return res.status(503).json({ok:false,error:e.message,agent}); }
}
