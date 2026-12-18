import { ask, executeAgent, ROLES } from "./run.js";
import { readMemory, writeMemory, createTaskRun, finishTaskRun } from "../lib/memory.js";
import { requireApiKey } from "../lib/auth.js";
import { inspectConnections } from "../lib/health.js";
export const config = { maxDuration: 300 };
const SPECIALISTS = Object.keys(ROLES).filter(x=>x!=="suprema");
export function parsePlan(raw) {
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
export default async function handler(req,res) {
  if(req.method!=="POST") return res.status(405).json({ok:false,error:"Método no permitido"});
  if(!requireApiKey(req,res)) return;
  const task=String(req.body?.task||"").trim();
  if(!task) return res.status(400).json({ok:false,error:"Escribe una tarea para SUPREMA."});
  if(task.length>10000) return res.status(413).json({ok:false,error:"La tarea supera el límite de 10.000 caracteres."});
  let supremaMemory=[], memoryRead=false, taskRunId=null, liveHealth=null;
  try { supremaMemory=await readMemory("suprema",8); memoryRead=true; } catch(e) {}
  // Read persistent memory to verify the connection, but do not inject the latest records blindly:
  // without semantic retrieval, unrelated past missions can contaminate a new task.
  const memoryContext="";
  try {
    taskRunId=await createTaskRun(task); if(!taskRunId) throw new Error("No se pudo registrar la ejecución en la memoria persistente; se cancela para no perder trazabilidad.");
    liveHealth=await inspectConnections();
    const evidenceContext="EVIDENCIA OPERACIONAL OBTENIDA EN ESTA MISMA EJECUCIÓN (no la contradigas ni inventes datos): "+JSON.stringify(liveHealth);
    const planner=await ask(ROLES.suprema+" Eres también la directora de un equipo multiagente. Debes delegar trabajo real a especialistas. Solo puedes describir agentes de software de la lista; nunca inventes personas, empleados, especialistas humanos, nombres, tickets, sistemas ni endpoints.",
      'Analiza la misión y elige de 1 a 7 especialistas que aporten trabajo sustancial. Para una misión integral de empresa, selecciona los siete especialistas activos cuando sus funciones sean relevantes. Devuelve ÚNICAMENTE JSON válido con esta forma: {"agents":["opportunity-hunter","money-growth"],"reason":"motivo breve"}. IDs permitidos: '+SPECIALISTS.join(", ")+'. No incluyas suprema. Misión: '+task+'\n\n'+evidenceContext,
      memoryContext,500,{timeoutMs:18000,maxAttempts:1});
    let plan=parsePlan(planner.answer);
    if(/todos los agentes|los seis especialistas|los siete especialistas|misión conjunta completa|prueba integral/i.test(task)) {
      plan={...plan,agents:SPECIALISTS,reason:"Misión integral solicitada: SUPREMA delega secuencialmente en los siete especialistas activos."};
    }
    const results=[];
    // Sequential specialist calls avoid concurrent bursts against free-provider RPM/TPM quotas.
    const orderedAgents=SPECIALISTS.filter(id=>plan.agents.includes(id));
    for(const agent of orderedAgents) {
      const previousResults=results.filter(item=>item.ok).map(item=>"RESULTADO PREVIO DE "+item.agent+" (análisis generado, no hecho externo verificado):\n"+String(item.answer||"").slice(0,1400)).join("\n\n---\n\n");
      const handoff=previousResults?"\n\nRESULTADOS DE LOS ESPECIALISTAS ANTERIORES. Úsalos como contexto de trabajo, no como hechos externos verificados; conserva sus fuentes y señala contradicciones:\n"+previousResults:"";
      const delegated="MISIÓN DELEGADA POR SUPREMA. Objetivo principal: "+task+"\n\n"+evidenceContext+handoff+"\n\nTu responsabilidad: aporta análisis especializado, concreto y accionable. No repitas el trabajo de otros agentes. REGLA ESTRICTA: eres un agente de software, no un empleado humano. No inventes nombres de personas, perfiles internos, responsables, clientes, empresas, entrevistas, tickets, herramientas, endpoints, archivos, métricas, presupuestos, fuentes ni hechos locales. No simules haber asignado o contactado a nadie. Si falta un dato, escribe DESCONOCIDO o PENDIENTE DE VALIDAR. Distingue los resultados reales de las recomendaciones. Usa literalmente la evidencia operacional facilitada y no la contradigas.";
      try { results.push(await executeAgent(agent,delegated,{timeoutMs:15000,maxAttempts:2,maxTokens:900,researchQuery:task})); }
      catch(error) { results.push({ok:false,agent,error:error?.message||"Error desconocido"}); }
    }
    const successful=results.filter(r=>r.ok);
    if(!successful.length) throw new Error("Todos los especialistas fallaron: "+results.map(r=>r.agent+": "+r.error).join(" | "));
    const failures=results.filter(r=>!r.ok).map(r=>r.agent+": "+r.error).join("\n");
    const synthesisInput=successful.map(r=>"ESPECIALISTA "+r.agent+" ("+r.provider+"/"+r.model+") [memory_read="+Boolean(r.memory_read)+", memory_saved="+Boolean(r.memory_saved)+"]:\n"+String(r.answer||"").slice(0,2200)).join("\n\n---\n\n");
    const final=await ask(ROLES.suprema+" Eres la directora de Nexora IA y sintetizas el trabajo realmente recibido. REGLAS DE VERACIDAD: (0) La evidencia operacional incluida en la misión es prioritaria; nunca digas que faltan logs o credenciales si la evidencia ya confirma la conexión. (0b) Nunca incluyas nombres de personas, perfiles humanos, empresas, tickets o sistemas externos inventados, aunque aparezcan en una respuesta de especialista. (1) Los datos explícitos de la misión son hechos aportados por el usuario. (2) Las respuestas de especialistas son análisis generados, no pruebas externas: no las conviertas en hechos verificados. (3) No inventes clientes, personas, empresas, entrevistas, métricas, presupuestos, fuentes, enlaces, acciones realizadas ni resultados. (4) No afirmes que has navegado, consultado registros, contactado a nadie, publicado contenido o ejecutado acciones externas salvo que exista una herramienta y un resultado verificable que lo demuestre. (5) No inventes nombres de modelos, plataformas, registros internos ni fuentes. (6) Separa claramente HECHOS APORTADOS, ANÁLISIS / HIPÓTESIS y VALIDACIONES PENDIENTES. (7) Si un dato no está respaldado, escribe NO VERIFICADO o PENDIENTE DE VALIDAR. (8) Distingue recomendaciones y planes de tareas ya ejecutadas. No afirmes que algo está guardado salvo que la metadata de ejecución lo confirme. (9) No inventes costes, márgenes, precios de mercado, límites de producto, integraciones, conectores, competidores ni benchmarks que no estén en la evidencia. (10) Cualquier cifra comercial, precio, coste o previsión propuesta por un especialista debe etiquetarse como HIPÓTESIS NO VALIDADA, nunca como hecho. (11) Si los especialistas dan cifras o recomendaciones incompatibles, señala la contradicción y no elijas ni combines cifras sin base verificable. (12) No afirmes que modelos, hosting o consultas son gratuitos o tienen coste cero sin evidencia de facturación. (13) Interpreta la evidencia con precisión: research_configured=true significa SOLO que hay una clave/configuración presente; no demuestra conectividad ni una búsqueda ejecutada. memory_connected=true demuestra una consulta SELECT 1 exitosa a la base de datos, no que exista recuperación semántica ni historial relevante. No describas research como conectado, probado o usado salvo que exista resultado de consulta verificable. (14) No declares canales, interfaces, integraciones, dashboards, agentes adicionales o bloques de arquitectura como implementados si solo han sido propuestos por especialistas. Responde a la misión original de forma concreta, útil y sin diagnósticos genéricos irrelevantes.",
      "MISIÓN ORIGINAL:\n"+task+"\n\nEVIDENCIA OPERACIONAL REAL DE ESTA EJECUCIÓN:\n"+JSON.stringify(liveHealth)+"\n\nPLAN DE DELEGACIÓN:\n"+plan.reason+"\n\nRESULTADOS REALES DE LOS ESPECIALISTAS (solo estos trabajos se han ejecutado):\n"+synthesisInput+(failures?"\n\nESPECIALISTAS QUE FALLARON:\n"+failures:"")+"\n\nRedacta una síntesis ejecutiva que responda a la misión original. Usa únicamente información respaldada por la misión o los resultados recibidos. No añadas un diagnóstico genérico de la agencia. Si faltan datos, identifícalos como pendientes de validar.",
      memoryContext,1600,{timeoutMs:25000,maxAttempts:1});
    let memorySaved=false;
    try { await writeMemory("suprema","orchestration","Misión: "+task.slice(0,1000)+"\nAgentes: "+plan.agents.join(", ")+"\nSíntesis: "+final.answer.slice(0,1500),{delegated:plan.agents,provider:final.provider}); memorySaved=true; } catch(e) {}
    await finishTaskRun(taskRunId,{status:failures?"partial":"completed",agents:results.map(r=>({agent:r.agent,ok:r.ok,provider:r.provider,model:r.model,memory_read:Boolean(r.memory_read),memory_saved:Boolean(r.memory_saved),research_status:r.research_status||"not_required",research_sources:r.research_sources||[],answer:r.answer,error:r.error})),answer:final.answer,provider:final.provider,model:final.model});
    return res.status(200).json({ok:true,status:failures?"partial":"completed",task_run_id:taskRunId,agent:"suprema",answer:final.answer,provider:final.provider,model:final.model,delegation:{reason:plan.reason,expected_agents:SPECIALISTS,agents:results.map(r=>({agent:r.agent,ok:r.ok,provider:r.provider,model:r.model,error:r.error,memory_read:r.memory_read,memory_saved:r.memory_saved,research_status:r.research_status||"not_required",research_sources:r.research_sources||[],answer:r.answer}))},memory_read:memoryRead,memory_saved:memorySaved});
  } catch(e) { let taskLogError=null; try { await finishTaskRun(taskRunId,{status:"failed",error:e.message}); } catch(logError) { taskLogError=logError.message||"No se pudo guardar el estado fallido."; } return res.status(503).json({ok:false,task_run_id:taskRunId,error:e.message,task_log_error:taskLogError,agent:"suprema",memory_read:memoryRead}); }
}
