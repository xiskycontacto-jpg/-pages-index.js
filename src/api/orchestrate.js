import { requireSession, requireSameOrigin, setCorsHeaders } from "../lib/auth.js";
import { ask, executeAgent, ROLES } from "./run.js";
import { readMemory, writeMemory, createTaskRun, finishTaskRun, consumeApiLimit, createServiceRecord } from "../lib/memory.js";
export const config = { maxDuration: 300 };
const SPECIALISTS = Object.keys(ROLES).filter(x=>x!=="suprema");
function parsePlan(raw) {
  const cleaned=String(raw||"").replace(/```(?:json)?/gi,"").replace(/```/g,"").trim();
  const start=cleaned.indexOf("{");
  if(start<0) throw new Error("SUPREMA no devolvió un plan JSON válido.");
  let depth=0, quoted=false, escaped=false, end=-1;
  for(let i=start;i<cleaned.length;i++) {
    const ch=cleaned[i];
    if(quoted) { if(escaped) escaped=false; else if(ch==="\\") escaped=true; else if(ch==='"') quoted=false; continue; }
    if(ch==='"') quoted=true;
    else if(ch==="{") depth++;
    else if(ch==="}" && --depth===0) { end=i+1; break; }
  }
  if(end<0) throw new Error("El plan JSON de SUPREMA está incompleto.");
  let parsed;
  try { parsed=JSON.parse(cleaned.slice(start,end)); } catch { throw new Error("SUPREMA devolvió un JSON de plan inválido."); }
  if(!Array.isArray(parsed.agents)) throw new Error("El plan no contiene una lista de agentes.");
  const chosen=[...new Set(parsed.agents)].filter(x=>SPECIALISTS.includes(x)).slice(0,2);
  if(!chosen.length) throw new Error("SUPREMA no seleccionó ningún especialista válido.");
  return {agents:chosen,reason:String(parsed.reason||"Especialistas seleccionados según la tarea.")};
}
function validateSupremaAnswer(answer, task, plan) {
  const output=String(answer||"").toLowerCase();
  const request=String(task||"").toLowerCase();
  const issues=[];
    const knownNames={
    "opportunity-hunter":"opportunity hunter",
    "money-growth":"money & growth",
    "sales-copilot":"sales copilot",
    "social-media":"social media manager",
    "content-factory":"content factory",
    "music-video":"music & video producer",
    "automation-engineer":"automation engineer"
  };
  for(const id of SPECIALISTS) {
    if(!plan.agents.includes(id) && (output.includes(id)||output.includes(knownNames[id]))) {
      issues.push("SUPREMA mencionó un especialista que no fue ejecutado: "+id+".");
    }
  }
  const inventedRole=/especialista en [a-záéíóúñ \/-]{4,90}|perfil con experiencia en|especialista recomendado|especialista asignado|designar al especialista|asignar a este especialista|notificarle la misión|analista de producto\\s*[–-]/i.test(output);
  if(inventedRole && !/crear un nuevo especialista|contratar un especialista|recomendar un perfil/i.test(request)) {
    issues.push("SUPREMA añadió un perfil o una acción de personal no solicitada.");
  }
  const unsupportedExternal=/benchmark (?:de|interno|basado)|según (?:los )?estudios|los estudios (?:muestran|indican|confirman)|estudios (?:demuestran|confirman|indican que)|precios observados|rango de precios observado|basado en estudios|datos de mercado indican|según datos del mercado|según informes|según plataformas freelance|tomado de ofertas públicas|ofertas públicas en otros mercados|precios publicados en otros mercados/i.test(output);
  if(unsupportedExternal) {
    issues.push("SUPREMA incluyó referencias externas sin una fuente verificable.");
  }
  return [...new Set(issues)];
}
export default async function handler(req,res) {
  if(req.method==="OPTIONS") { if(!setCorsHeaders(req,res,"POST, OPTIONS")) return res.status(403).json({ok:false,error:"Origen no autorizado."}); return res.status(204).end(); }
  if(req.method!=="POST") return res.status(405).json({ok:false,error:"Método no permitido"});
  if(!requireSameOrigin(req,res)) return;
  if(!requireSession(req,res)) return;
  let limit; try { limit=await consumeApiLimit(req,"orchestrate",3,600); } catch(e) { return res.status(503).json({ok:false,error:"Control de uso temporalmente no disponible; no se ha ejecutado la misión."}); }
  if(!limit.allowed) { res.setHeader("Retry-After",String(limit.retryAfter)); return res.status(429).json({ok:false,error:"Límite temporal de ejecuciones de SUPREMA alcanzado. Inténtalo más tarde.",retry_after_seconds:limit.retryAfter}); }
  const task=String(req.body?.task||"").trim();
  if(!task) return res.status(400).json({ok:false,error:"Escribe una tarea para SUPREMA."});
  if(task.length>10000) return res.status(413).json({ok:false,error:"La tarea supera el límite de 10.000 caracteres."});
  // Deterministic catalogue action: persist an explicitly requested service without calling an LLM.
  const explicitServiceCreate=/\b(?:crear|crea|crees|añadir|añade|añadas|registrar|registra|registres|dar de alta)\s+(?:(?:un|una|el|la)\s+)?(?:(?:nuevo|nueva)\s+)?(?:servicio|producto|art[ií]culo)\b/i.test(task);
  const hasStructuredServiceFields=/^\s*(?:nombre(?:\s+del\s+servicio)?|servicio)\s*[:=]\s*\S/im.test(task)&&/^\s*(?:descripci[oó]n(?:\s+del\s+servicio)?|descripci[oó]n)\s*[:=]\s*\S/im.test(task)&&/^\s*c[oó]digo(?:\s+(?:del\s+)?art[ií]culo)?\s*[:=]\s*[A-Z0-9][A-Z0-9._-]{1,39}\s*$/im.test(task);
  const isServiceCreate=explicitServiceCreate||hasStructuredServiceFields;
  const field=(labels)=>{ const re=new RegExp("^[ \\t]*(?:"+labels+")[ \\t]*[:=][ \\t]*(.*?)[ \\t]*$","im"); return task.match(re)?.[1]?.trim()||""; };
  if(isServiceCreate) {
    const code=field("c[oó]digo(?:\\s+(?:del\\s+)?art[ií]culo)?|c[oó]digo");
    const name=field("nombre(?:\\s+del\\s+servicio)?|servicio");
    const description=field("descripci[oó]n(?:\\s+del\\s+servicio)?|descripci[oó]n");
    const rawPrice=field("precio(?:\\s+del\\s+servicio)?|precio");
    if(!/^[A-Z0-9][A-Z0-9._-]{1,39}$/i.test(code)||!name||!description) {
      return res.status(422).json({ok:false,agent:"suprema",error:"No se ha creado nada: para dar de alta un servicio necesito código, nombre y descripción identificables en la misión."});
    }
    const price=/^(vac[ií]o|sin precio|no indicado|-)$/i.test(rawPrice)?null:(rawPrice||null);
    let runId=null;
    try {
      runId=await createTaskRun(task);
      const result=await createServiceRecord({code:code.toUpperCase(),name,description,price});
      const same=result.service && result.service.name===name && result.service.description===description && (result.service.price||null)===price;
      if(!result.created&&!same) {
        await finishTaskRun(runId,{status:"failed",error:"El código ya existe con datos diferentes."});
        return res.status(409).json({ok:false,task_run_id:runId,error:"El código "+code.toUpperCase()+" ya existe con otros datos. No se ha sobrescrito."});
      }
      const answer=result.created
        ?"SERVICIO CREADO Y GUARDADO EN EL CATÁLOGO DE NEXORA.\nCódigo: "+result.service.code+"\nNombre: "+result.service.name+"\nDescripción: "+result.service.description+"\nPrecio: "+(result.service.price||"Pendiente de definir")+"\nID de registro: "+result.service.id
        :"El servicio ya existía en el catálogo con esos mismos datos. No se ha creado un duplicado.\nCódigo: "+result.service.code+"\nNombre: "+result.service.name+"\nID de registro: "+result.service.id;
      await finishTaskRun(runId,{status:"completed",agents:[{agent:"suprema",ok:true,action:"catalog.create",service_id:result.service.id}],answer});
      return res.status(200).json({ok:true,status:"completed",task_run_id:runId,agent:"suprema",action:"catalog.create",created:result.created,service:result.service,answer,provider:"internal",model:"catalog-database"});
    } catch(e) {
      try { await finishTaskRun(runId,{status:"failed",error:e.message}); } catch {}
      return res.status(503).json({ok:false,task_run_id:runId,error:"No se pudo guardar el servicio en el catálogo: "+e.message});
    }
  }
  if(req.body?.confirm_ai_usage!==true) return res.status(428).json({ok:false,error:"Falta confirmar expresamente que esta misión puede consumir saldo del proveedor de IA."});
  let supremaMemory=[], memoryRead=false, taskRunId=null;
  try { supremaMemory=await readMemory("suprema",8); memoryRead=true; } catch(e) {}
  let results=[];
  const memoryContext=supremaMemory.map(m=>"["+m.kind+"] "+m.content).join("\n").slice(0,1200);
  try {
    taskRunId=await createTaskRun(task); if(!taskRunId) throw new Error("No se pudo registrar la ejecución en la memoria persistente; se cancela para no perder trazabilidad.");
    let plan;
    const marketingCampaign = /\b(?:campaña|campana|marketing|instagram|tiktok|redes sociales|social media|contenido para redes)\b/i.test(task);
    if (marketingCampaign) {
      plan = {
        agents: ["social-media", "content-factory"],
        reason: "Campaña de marketing: Social Media Manager define estrategia y calendario; Content Factory redacta las piezas completas."
      };
    } else {
      const planner=await ask(ROLES.suprema+" Eres también la directora de un equipo multiagente. Debes delegar trabajo real a especialistas.",
        'Analiza la misión y elige de 1 a 2 especialistas que aporten trabajo sustancial. REGLAS DE ENRUTAMIENTO: para investigar clientes, mercado, demanda, oportunidad o evidencias elige opportunity-hunter; para precios, costes, márgenes o rentabilidad elige money-growth; sales-copilot solo si se pide crear una propuesta comercial, argumentario u objeciones; social-media solo para redes; content-factory solo para crear contenido; music-video solo para música/vídeo; automation-engineer solo para automatizaciones. No elijas un agente por su nombre genérico si otro encaja mejor. Devuelve ÚNICAMENTE un objeto JSON completo, sin markdown ni texto adicional, con esta forma: {"agents":["opportunity-hunter"],"reason":"motivo breve"}. IDs permitidos: '+SPECIALISTS.join(", ")+'. No incluyas suprema. Misión: '+task,
        memoryContext,900);
      try { plan=parsePlan(planner.answer); }
      catch(parseError) {
        const repair=await ask("Devuelve exclusivamente un objeto JSON válido con agents (lista de IDs permitidos) y reason. No añadas markdown ni texto.",
          "Corrige y completa el plan para esta misión. Elige un máximo de dos IDs entre: "+SPECIALISTS.join(", ")+". Misión: "+task+"\nRespuesta incompleta que debes corregir: "+String(planner.answer||"").slice(0,1200),
          "",350);
        plan=parsePlan(repair.answer);
      }
    }

    results=[];
    // Sequential specialist calls avoid concurrent bursts against free-provider RPM/TPM quotas.
    for(const agent of plan.agents) {
      const delegated="MISIÓN DELEGADA POR SUPREMA. Objetivo principal: "+task+"\nTu responsabilidad: aporta tu análisis especializado, concreto y accionable. No repitas el trabajo de otros agentes. REGLA DE EVIDENCIA: no inventes empresas, clientes, entrevistas, registros, métricas, volúmenes, infraestructuras, presupuestos, fuentes ni hechos locales. Si la misión no aporta un dato, decláralo DESCONOCIDO o preséntalo explícitamente como HIPÓTESIS ILUSTRATIVA que requiere validación. Nunca atribuyas cifras a registros internos ni a declaraciones de terceros inexistentes. Separa HECHOS aportados en la misión, HIPÓTESIS y VALIDACIONES PENDIENTES.";
      try { results.push(await executeAgent(agent,delegated)); }
      catch(error) { results.push({ok:false,agent,error:error?.message||"Error desconocido"}); }
    }
    const successful=results.filter(r=>r.ok && r.quality_ok!==false);
    const rejected=results.filter(r=>!r.ok || r.quality_ok===false);
    if(!successful.length) throw new Error("Ningún especialista superó el control de calidad. No se generó una síntesis con respuestas no fiables: "+rejected.map(r=>r.agent+": "+(r.error||r.quality_issues?.join("; ")||"fallo de calidad")).join(" | "));
    const failures=rejected.map(r=>r.agent+": "+(r.error||r.quality_issues?.join("; ")||"fallo de calidad")).join("\n");
    const hasFailures=rejected.length>0;
    const runStatus=hasFailures?"partial":"completed";
    const initialRunStatus=runStatus;
    const synthesisInput=successful.map(r=>"ESPECIALISTA "+r.agent+" ("+r.provider+"/"+r.model+"):\n"+String(r.answer||"").slice(0,4200)).join("\n\n---\n\n");
    const final=await ask(ROLES.suprema+" Eres la directora de Nexora IA y sintetizas el trabajo realmente recibido. REGLAS DE VERACIDAD: (1) Los datos explícitos de la misión son hechos aportados por el usuario. (2) Las respuestas de especialistas son análisis generados, no pruebas externas: no las conviertas en hechos verificados. (3) No inventes clientes, personas, empresas, entrevistas, métricas, presupuestos, fuentes, enlaces, acciones realizadas ni resultados. (4) No afirmes que has navegado, consultado registros, contactado a nadie, publicado contenido o ejecutado acciones externas salvo que exista una herramienta y un resultado verificable que lo demuestre. (5) No inventes nombres de modelos, plataformas, registros internos ni fuentes. (6) Separa claramente HECHOS APORTADOS, ANÁLISIS / HIPÓTESIS y VALIDACIONES PENDIENTES. (7) Si un dato no está respaldado, escribe NO VERIFICADO o PENDIENTE DE VALIDAR. (8) Distingue recomendaciones y planes de tareas ya ejecutadas. No afirmes que algo está guardado salvo que la metadata de ejecución lo confirme. (9) No inventes ni propongas especialistas, perfiles profesionales, equipos o roles que no aparezcan en el plan de delegación. (10) No incluyas benchmarks, tendencias, estadísticas, precios observados ni referencias externas si no hay una fuente verificable proporcionada. (11) No añadas propuestas de contratación, asignaciones futuras ni acciones de personal salvo que se pidan expresamente. (12) No conviertas una hipótesis de un especialista en una afirmación respaldada por estudios; si no hay fuente concreta, omite esa atribución y marca el dato como hipótesis no verificada. (13) No inventes perfiles profesionales nuevos; informa únicamente de los IDs de agentes realmente delegados. Responde a la misión original de forma concreta, útil y sin diagnósticos genéricos irrelevantes.",
      "MISIÓN ORIGINAL:\n"+task+"\n\nPLAN DE DELEGACIÓN:\n"+plan.reason+"\n\nRESULTADOS REALES DE LOS ESPECIALISTAS (solo estos trabajos se han ejecutado):\n"+synthesisInput+(failures?"\n\nESPECIALISTAS QUE FALLARON:\n"+failures:"")+"\n\nRedacta una síntesis ejecutiva que responda a la misión original. Usa únicamente información respaldada por la misión o los resultados recibidos. No añadas un diagnóstico genérico de la agencia. Si faltan datos, identifícalos como pendientes de validar.",
      memoryContext,1500);
    const qualityIssues=validateSupremaAnswer(final.answer,task,plan);
    const finalAnswer=qualityIssues.length?final.answer+"\n\nCONTROL DE CALIDAD — PARCIAL\n"+qualityIssues.map(x=>"- "+x).join("\n"):final.answer;
    const qualityStatus=qualityIssues.length?"partial":initialRunStatus;
    let memorySaved=false;
    try { await writeMemory("suprema","orchestration","Misión: "+task.slice(0,1000)+"\nAgentes: "+plan.agents.join(", ")+"\nSíntesis: "+finalAnswer.slice(0,1500),{delegated:plan.agents,provider:final.provider}); memorySaved=true; } catch(e) {}
    await finishTaskRun(taskRunId,{status:qualityStatus,agents:results.map(r=>({agent:r.agent,ok:r.ok,provider:r.provider,model:r.model,answer:r.answer,error:r.error})),answer:finalAnswer,provider:final.provider,model:final.model});
    return res.status(200).json({ok:true,status:qualityStatus,quality_issues:qualityIssues,task_run_id:taskRunId,agent:"suprema",answer:finalAnswer,provider:final.provider,model:final.model,delegation:{reason:plan.reason,agents:results.map(r=>({agent:r.agent,ok:r.ok,provider:r.provider,model:r.model,error:r.error,memory_read:r.memory_read,memory_saved:r.memory_saved,answer:r.answer}))},memory_read:memoryRead,memory_saved:memorySaved});
  } catch(e) { let taskLogError=null; const rejectedResults=results.map(r=>({agent:r.agent,ok:r.ok,quality_ok:r.quality_ok,quality_issues:r.quality_issues,provider:r.provider,model:r.model,answer:r.answer,error:r.error,memory_read:r.memory_read,memory_saved:r.memory_saved})); try { await finishTaskRun(taskRunId,{status:"failed",agents:rejectedResults,error:e.message}); } catch(logError) { taskLogError=logError.message||"No se pudo guardar el estado fallido."; } return res.status(503).json({ok:false,task_run_id:taskRunId,error:e.message,task_log_error:taskLogError,agent:"suprema",delegation:rejectedResults,memory_read:memoryRead}); }
}
