import { requireSession, requireSameOrigin, setCorsHeaders, getSessionContext } from "../lib/auth.js";
import { ask, executeAgent, createExecutionBudget, ROLES } from "./run.js";
import { readMemory, writeMemory, createTaskRun, finishTaskRun, recordTaskStep, consumeApiLimit, hasActiveTenantMembership } from "../lib/memory.js";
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
  const chosen=[...new Set(parsed.agents)].filter(x=>SPECIALISTS.includes(x)).slice(0,7);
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
  if(/\bnexora\s+(?:ya\s+)?(?:se integra|integra|automatiza|gestiona|confirma|reduce|garantiza|ofrece|incluye|permite)\b|\bnexora\s+(?:está diseñada|trabaja con parámetros específicos)\b|\bnexora como solución de (?:gestión|marketing|captación|automatización)\b|\bintegrarse con (?:la|el|su|sus|ella)\s*(?:agenda|software|sistema|plataforma|CRM)?\b|se amortiza(?: rápidamente)?|retorno rápido|recuperar la inversión con|primera oleada de pacientes|lo que solemos ver|con otros colegas del sector|otras clínicas han (?:conseguido|logrado|obtenido)/i.test(output)) {
    issues.push("SUPREMA atribuyó a Nexora capacidades, integraciones o resultados no acreditados.");
  }
  return [...new Set(issues)];
}
function deterministicRoute(task) {
  const value=String(task||"").toLowerCase();
  const routes=[
    {id:"opportunity-hunter",pattern:/investig(?:a|ar|aci[oó]n)|oportunidad(?:es)?|demanda|competencia|captaci[oó]n|prospect(?:os)?|leads?\b|buscar clientes|clientes potenciales/},
    {id:"money-growth",pattern:/precio(?:s)?|coste(?:s)?|costo(?:s)?|margen(?:es)?|rentabilidad|facturaci[oó]n|beneficio(?:s)?|ingreso(?:s)?|punto de equilibrio|break.?even|flujo de caja/},
    {id:"sales-copilot",pattern:/propuesta comercial|argumentario|objeciones de venta|guion de ventas|mensaje de venta|cerrar ventas|proceso comercial/},
    {id:"social-media",pattern:/instagram|tiktok|youtube|redes sociales|reels?|stories|calendario editorial|publicaciones para redes/},
    {id:"content-factory",pattern:/redact(?:a|ar|arme)|escribe (?:un|una|el|la)|crea (?:un|una) contenido|copywriting|art[ií]culo|landing page|texto para (?:web|blog|email|correo)/},
    {id:"music-video",pattern:/canci[oó]n|producci[oó]n musical|mezcla y master|masterizaci[oó]n|videoclip|video musical|[áa]lbum|letra de una canci[oó]n/},
    {id:"automation-engineer",pattern:/automatizaci[oó]n|automatizar|integraci[oó]n (?:de|con)|webhook|workflow|flujo de trabajo|conectar (?:una )?api|n8n|make\.com|zapier/}
  ];
  const matches=routes.filter(route=>route.pattern.test(value));
  if(matches.length!==1) return null;
  return {agents:[matches[0].id],reason:"Enrutamiento determinista por intención única; se evita una llamada de planificación innecesaria."};
}
export function partitionSpecialistResults(results=[]) {
  const successful=results.filter(r=>r.ok && r.quality_ok!==false);
  const rejected=results.filter(r=>!r.ok || r.quality_ok===false);
  const failures=rejected.map(r=>r.agent+": "+(r.error||r.quality_issues?.join("; ")||"fallo de calidad")).join("\n");
  return {successful,rejected,failures,hasFailures:rejected.length>0,runStatus:rejected.length>0?"partial":"completed"};
}
export function hasSufficientMissionBudget(budget, specialistCount, synthesisCalls=1) {
  return Number.isInteger(budget?.calls) && Number.isInteger(budget?.maxCalls)
    && Number.isInteger(specialistCount) && specialistCount>0
    && Number.isInteger(synthesisCalls) && synthesisCalls>=1
    && budget.calls+specialistCount+synthesisCalls<=budget.maxCalls;
}
export default async function handler(req,res) {
  if(req.method==="OPTIONS") { if(!setCorsHeaders(req,res,"POST, OPTIONS")) return res.status(403).json({ok:false,error:"Origen no autorizado."}); return res.status(204).end(); }
  if(req.method!=="POST") return res.status(405).json({ok:false,error:"Método no permitido"});
  if(!requireSameOrigin(req,res)) return;
  if(!requireSession(req,res)) return;
  const session=getSessionContext(req), tenantId=session?.tenantId||"agency";
  if(!session || !(await hasActiveTenantMembership(session.userId,tenantId,session.role))) return res.status(403).json({ok:false,error:"La sesión no tiene una membresía activa para esta empresa."});
  const scopedReadMemory=(agent,limit)=>readMemory(agent,limit,tenantId);
  const scopedWriteMemory=(agent,kind,content,metadata)=>writeMemory(agent,kind,content,metadata,tenantId);
  const scopedCreateTaskRun=(task)=>createTaskRun(task,tenantId);
  const scopedFinishTaskRun=(id,values)=>finishTaskRun(id,values,tenantId);
  const scopedRecordTaskStep=(id,key,status,details)=>recordTaskStep(id,key,status,details,tenantId);
  if(req.body?.confirm_ai_usage!==true) return res.status(428).json({ok:false,error:"Falta confirmar expresamente que esta misión puede consumir saldo del proveedor de IA."});
  let limit; try { limit=await consumeApiLimit(req,"orchestrate",3,600); } catch(e) { return res.status(503).json({ok:false,error:"Control de uso temporalmente no disponible; no se ha ejecutado la misión."}); }
  if(!limit.allowed) { res.setHeader("Retry-After",String(limit.retryAfter)); return res.status(429).json({ok:false,error:"Límite temporal de ejecuciones de SUPREMA alcanzado. Inténtalo más tarde.",retry_after_seconds:limit.retryAfter}); }
  const task=String(req.body?.task||"").trim();
  if(!task) return res.status(400).json({ok:false,error:"Escribe una tarea para SUPREMA."});
  if(task.length>10000) return res.status(413).json({ok:false,error:"La tarea supera el límite de 10.000 caracteres."});
  let supremaMemory=[], memoryRead=false, memoryReadError=null, taskRunId=null;
  try { supremaMemory=await scopedReadMemory("suprema",8); memoryRead=true; } catch(e) { memoryReadError=e?.message||"No se pudo leer la memoria."; }
  let results=[];
  const memoryContext=supremaMemory.map(m=>"["+m.kind+"] "+m.content).join("\n").slice(0,1200);
  const budget=createExecutionBudget(10,16000);
  try {
    taskRunId=await scopedCreateTaskRun(task); if(!taskRunId) throw new Error("No se pudo registrar la ejecución en la memoria persistente; se cancela para no perder trazabilidad.");
    let plan=req.body?.mission_mode==="global"
      ? {agents:SPECIALISTS,reason:"Misión global solicitada expresamente: delegación a los siete especialistas registrados."}
      : deterministicRoute(task);
    if(plan) {
      await scopedRecordTaskStep(taskRunId,"planner","completed",{provider:"local",model:"deterministic-router",plan_preview:JSON.stringify(plan)});
    } else {
      await scopedRecordTaskStep(taskRunId,"planner","running",{task_preview:task.slice(0,400)});
      const planner=await ask(ROLES.suprema+" Eres también la directora de un equipo multiagente. Debes delegar trabajo real a especialistas.",
        'Analiza la misión y elige de 1 a 7 especialistas que aporten trabajo sustancial. REGLAS DE ENRUTAMIENTO: para investigar clientes, mercado, demanda, oportunidad o evidencias elige opportunity-hunter; para precios, costes, márgenes o rentabilidad elige money-growth; sales-copilot solo si se pide crear una propuesta comercial, argumentario u objeciones; social-media solo para redes; content-factory solo para crear contenido; music-video solo para música/vídeo; automation-engineer solo para automatizaciones. No elijas un agente por su nombre genérico si otro encaja mejor. Devuelve ÚNICAMENTE un objeto JSON completo, sin markdown ni texto adicional, con esta forma: {"agents":["opportunity-hunter"],"reason":"motivo breve"}. IDs permitidos: '+SPECIALISTS.join(", ")+'. No incluyas suprema. Misión: '+task,
        memoryContext,900,budget);
      await scopedRecordTaskStep(taskRunId,"planner","completed",{provider:planner.provider,model:planner.model,plan_preview:String(planner.answer||"").slice(0,600)});
      try { plan=parsePlan(planner.answer); }
      catch(parseError) {
        await scopedRecordTaskStep(taskRunId,"plan-repair","running",{reason:parseError.message});
        const repair=await ask("Devuelve exclusivamente un objeto JSON válido con agents (lista de IDs permitidos) y reason. No añadas markdown ni texto.",
          "Corrige y completa el plan para esta misión. Elige un máximo de siete IDs entre: "+SPECIALISTS.join(", ")+". Misión: "+task+"\nRespuesta incompleta que debes corregir: "+String(planner.answer||"").slice(0,1200),
          "",350,budget);
        plan=parsePlan(repair.answer);
        await scopedRecordTaskStep(taskRunId,"plan-repair","completed",{provider:repair.provider,model:repair.model,plan_preview:String(repair.answer||"").slice(0,600)});
      }
    }
    if(!hasSufficientMissionBudget(budget,plan.agents.length,1)) throw new Error("Presupuesto insuficiente para completar la misión: se requieren llamadas para cada especialista y la síntesis; no se ejecutaron especialistas.");
    await scopedRecordTaskStep(taskRunId,"delegation","completed",{agents:plan.agents,reason:plan.reason});
    results=[];
    // Sequential specialist calls avoid concurrent bursts against free-provider RPM/TPM quotas.
    for(const agent of plan.agents) {
      await scopedRecordTaskStep(taskRunId,"specialist:"+agent,"running",{agent});
      const delegated="MISIÓN DELEGADA POR SUPREMA. Objetivo principal: "+task+"\nTu responsabilidad: aporta tu análisis especializado, concreto y accionable. No repitas el trabajo de otros agentes. REGLA DE EVIDENCIA: no inventes empresas, clientes, entrevistas, registros, métricas, volúmenes, infraestructuras, presupuestos, fuentes ni hechos locales. Si la misión no aporta un dato, decláralo DESCONOCIDO o preséntalo explícitamente como HIPÓTESIS ILUSTRATIVA que requiere validación. Nunca atribuyas cifras a registros internos ni a declaraciones de terceros inexistentes. Separa HECHOS aportados en la misión, HIPÓTESIS y VALIDACIONES PENDIENTES.";
      try {
        const specialist=await executeAgent(agent,delegated,budget,tenantId);
        results.push(specialist);
        await scopedRecordTaskStep(taskRunId,"specialist:"+agent,specialist.quality_ok===false?"partial":"completed",{
          agent,provider:specialist.provider,model:specialist.model,quality_ok:specialist.quality_ok,
          answer_preview:String(specialist.answer||"").slice(0,700),quality_issues:specialist.quality_issues||[]
        });
      } catch(error) {
        const failure={ok:false,agent,error:error?.message||"Error desconocido"};
        results.push(failure);
        await scopedRecordTaskStep(taskRunId,"specialist:"+agent,"failed",{agent,error:failure.error});
      }
    }
    const {successful,rejected,failures,hasFailures,runStatus}=partitionSpecialistResults(results);
    if(!successful.length) throw new Error("Ningún especialista superó el control de calidad. No se generó una síntesis con respuestas no fiables: "+failures.replace(/\n/g," | "));
    const initialRunStatus=runStatus;
    const synthesisInput=successful.map(r=>"ESPECIALISTA "+r.agent+" ("+r.provider+"/"+r.model+"):\n"+String(r.answer||"").slice(0,2200)).join("\n\n---\n\n");
    await scopedRecordTaskStep(taskRunId,"synthesis","running",{specialists:successful.map(r=>r.agent)});
    const final=await ask(ROLES.suprema+" Eres la directora de Nexora IA y sintetizas el trabajo realmente recibido. REGLAS DE VERACIDAD: (1) Los datos explícitos de la misión son hechos aportados por el usuario. (2) Las respuestas de especialistas son análisis generados, no pruebas externas: no las conviertas en hechos verificados. (3) No inventes clientes, personas, empresas, entrevistas, métricas, presupuestos, fuentes, enlaces, acciones realizadas ni resultados. (4) No afirmes que has navegado, consultado registros, contactado a nadie, publicado contenido o ejecutado acciones externas salvo que exista una herramienta y un resultado verificable que lo demuestre. (5) No inventes nombres de modelos, plataformas, registros internos ni fuentes. (6) Separa claramente HECHOS APORTADOS, ANÁLISIS / HIPÓTESIS y VALIDACIONES PENDIENTES. (7) Si un dato no está respaldado, escribe NO VERIFICADO o PENDIENTE DE VALIDAR. (8) Distingue recomendaciones y planes de tareas ya ejecutadas. No afirmes que algo está guardado salvo que la metadata de ejecución lo confirme. (9) No inventes ni propongas especialistas, perfiles profesionales, equipos o roles que no aparezcan en el plan de delegación. (10) No incluyas benchmarks, tendencias, estadísticas, precios observados ni referencias externas si no hay una fuente verificable proporcionada. (11) No añadas propuestas de contratación, asignaciones futuras ni acciones de personal salvo que se pidan expresamente. (12) No conviertas una hipótesis de un especialista en una afirmación respaldada por estudios; si no hay fuente concreta, omite esa atribución y marca el dato como hipótesis no verificada. (13) No inventes perfiles profesionales nuevos; informa únicamente de los IDs de agentes realmente delegados. Responde a la misión original de forma concreta, útil y sin diagnósticos genéricos irrelevantes.",
      "MISIÓN ORIGINAL:\n"+task+"\n\nPLAN DE DELEGACIÓN:\n"+plan.reason+"\n\nRESULTADOS REALES DE LOS ESPECIALISTAS (solo estos trabajos se han ejecutado):\n"+synthesisInput+(failures?"\n\nESPECIALISTAS QUE FALLARON:\n"+failures:"")+"\n\nRedacta una síntesis ejecutiva que responda a la misión original. Usa únicamente información respaldada por la misión o los resultados recibidos. No añadas un diagnóstico genérico de la agencia. Si faltan datos, identifícalos como pendientes de validar.",
      memoryContext,900,budget);
    await scopedRecordTaskStep(taskRunId,"synthesis","completed",{provider:final.provider,model:final.model,answer_preview:String(final.answer||"").slice(0,900)});
    const qualityIssues=validateSupremaAnswer(final.answer,task,plan);
    const finalAnswer=qualityIssues.length?final.answer+"\n\nCONTROL DE CALIDAD — PARCIAL\n"+qualityIssues.map(x=>"- "+x).join("\n"):final.answer;
    let qualityStatus=qualityIssues.length||memoryReadError?"partial":initialRunStatus;
    let memorySaved=false, memorySaveError=null;
    try { await scopedWriteMemory("suprema","orchestration","Misión: "+task.slice(0,1000)+"\nAgentes: "+plan.agents.join(", ")+"\nSíntesis: "+finalAnswer.slice(0,1500),{delegated:plan.agents,provider:final.provider}); memorySaved=true; }
    catch(e) { memorySaveError=e?.message||"No se pudo guardar la memoria."; qualityStatus="partial"; }
    if(memoryReadError) await scopedRecordTaskStep(taskRunId,"memory-read","partial",{error:memoryReadError});
    await scopedRecordTaskStep(taskRunId,"memory-write",memorySaved?"completed":"partial",memorySaveError?{error:memorySaveError}:{saved:true});
    await scopedRecordTaskStep(taskRunId,"mission","completed",{status:qualityStatus,agents:plan.agents,quality_issues:qualityIssues});
    await scopedFinishTaskRun(taskRunId,{status:qualityStatus,agents:results.map(r=>({agent:r.agent,ok:r.ok,provider:r.provider,model:r.model,answer:r.answer,error:r.error})),answer:finalAnswer,provider:final.provider,model:final.model});
    return res.status(200).json({ok:true,status:qualityStatus,quality_issues:qualityIssues,task_run_id:taskRunId,agent:"suprema",answer:finalAnswer,provider:final.provider,model:final.model,delegation:{reason:plan.reason,agents:results.map(r=>({agent:r.agent,ok:r.ok,provider:r.provider,model:r.model,error:r.error,memory_read:r.memory_read,memory_saved:r.memory_saved,answer:r.answer}))},memory_read:memoryRead,memory_read_error:memoryReadError,memory_saved:memorySaved,memory_save_error:memorySaveError,llm_budget:{calls_used:budget.calls,call_limit:budget.maxCalls,output_token_reservation:budget.reservedOutputTokens}});
  } catch(e) { let taskLogError=null; const rejectedResults=results.map(r=>({agent:r.agent,ok:r.ok,quality_ok:r.quality_ok,quality_issues:r.quality_issues,provider:r.provider,model:r.model,answer:r.answer,error:r.error,memory_read:r.memory_read,memory_saved:r.memory_saved})); try { await scopedRecordTaskStep(taskRunId,"mission","failed",{error:e.message,used_calls:budget.calls}); } catch(stepError) { taskLogError=stepError.message||"No se pudo guardar el paso fallido."; } try { await scopedFinishTaskRun(taskRunId,{status:"failed",agents:rejectedResults,error:e.message}); } catch(logError) { taskLogError=logError.message||"No se pudo guardar el estado fallido."; } return res.status(503).json({ok:false,task_run_id:taskRunId,error:e.message,task_log_error:taskLogError,agent:"suprema",delegation:rejectedResults,memory_read:memoryRead,llm_budget:{calls_used:budget.calls,call_limit:budget.maxCalls,output_token_reservation:budget.reservedOutputTokens}}); }
}
