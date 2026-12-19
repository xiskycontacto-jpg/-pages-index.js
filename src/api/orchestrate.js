import { ask, executeAgent, ROLES } from "./run.js";
import { readMemory, writeMemory, createTaskRun, finishTaskRun } from "../lib/memory.js";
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
export default async function handler(req,res) {
  if(req.method!=="POST") return res.status(405).json({ok:false,error:"Método no permitido"});
  const task=String(req.body?.task||"").trim();
  if(!task) return res.status(400).json({ok:false,error:"Escribe una tarea para SUPREMA."});
  if(task.length>10000) return res.status(413).json({ok:false,error:"La tarea supera el límite de 10.000 caracteres."});
  let supremaMemory=[], memoryRead=false, taskRunId=null;
  try { supremaMemory=await readMemory("suprema",8); memoryRead=true; } catch(e) {}
  const memoryContext=supremaMemory.map(m=>"["+m.kind+"] "+m.content).join("\n").slice(0,1200);
  try {
    taskRunId=await createTaskRun(task); if(!taskRunId) throw new Error("No se pudo registrar la ejecución en la memoria persistente; se cancela para no perder trazabilidad.");
    let plan;
    let plannerFailure=null;
    try {
      const planner=await ask(ROLES.suprema+" Eres también la directora de un equipo multiagente. Debes delegar trabajo real a especialistas. Responde exclusivamente con un objeto JSON compacto, sin Markdown ni texto adicional.",
        'Elige de 1 a 2 especialistas adecuados para esta misión. Devuelve SOLO este JSON compacto: {"agents":["automation-engineer"],"reason":"motivo breve"}. IDs permitidos: '+SPECIALISTS.join(", ")+'. No incluyas suprema. Misión: '+task,
        memoryContext,220);
      plan=parsePlan(planner.answer);
    } catch(error) {
      plannerFailure=error?.message||"El planificador no produjo un plan válido.";
      try {
        const repair=await ask("Eres un validador de formato JSON. Devuelve exclusivamente un objeto JSON válido, compacto y sin Markdown. No añadas explicaciones.",
          'Corrige esta salida para que sea JSON válido con la forma {"agents":["automation-engineer"],"reason":"motivo breve"}. Usa únicamente estos IDs: '+SPECIALISTS.join(", ")+'. Si la salida está vacía o incompleta, elige el especialista más adecuado para la misión. MISIÓN: '+task+'\nSALIDA DEFECTUOSA: '+String(plannerFailure).slice(0,500),
          "",140);
        plan=parsePlan(repair.answer);
        plan.reason="Plan recuperado por la validación de formato JSON de SUPREMA. "+plan.reason;
      } catch(repairError) {
        const t=task.toLowerCase();
        let chosen;
        if(/m[uú]sic|canci[oó]n|audio|voz|mezcl|master|productor|videoclip/.test(t)) chosen=["music-video","automation-engineer"];
        else if(/venta|cliente|precio|ingreso|negocio|monetiz|oferta/.test(t)) chosen=["opportunity-hunter","money-growth"];
        else if(/marketing|redes sociales|contenido|publicaci[oó]n|campaña/.test(t)) chosen=["social-media","content-factory"];
        else if(/c[oó]digo|error|api|conexi[oó]n|integraci[oó]n|despliegue|t[eé]cnico|sistema|agente|nexora|suprema/.test(t)) chosen=["automation-engineer","content-factory"];
        else chosen=["automation-engineer"];
        plan={agents:chosen,reason:"Delegación de contingencia seleccionada por reglas locales tras fallar la generación/validación del plan JSON de SUPREMA. Error del planificador: "+String(plannerFailure).slice(0,220)};
      }
    }
    const results=[];
    // Sequential specialist calls avoid concurrent bursts against free-provider RPM/TPM quotas.
    for(const agent of plan.agents) {
      const delegated="MISIÓN DELEGADA POR SUPREMA. Objetivo principal: "+task+"\nTu responsabilidad: aporta tu análisis especializado, concreto y accionable. No repitas el trabajo de otros agentes. REGLA DE EVIDENCIA: no inventes empresas, clientes, entrevistas, registros, métricas, volúmenes, infraestructuras, presupuestos, fuentes ni hechos locales. Si la misión no aporta un dato, decláralo DESCONOCIDO o preséntalo explícitamente como HIPÓTESIS ILUSTRATIVA que requiere validación. Nunca atribuyas cifras a registros internos ni a declaraciones de terceros inexistentes. Separa HECHOS aportados en la misión, HIPÓTESIS y VALIDACIONES PENDIENTES.";
      try { results.push(await executeAgent(agent,delegated)); }
      catch(error) { results.push({ok:false,agent,error:error?.message||"Error desconocido"}); }
    }
    const successful=results.filter(r=>r.ok);
    if(!successful.length) throw new Error("Todos los especialistas fallaron: "+results.map(r=>r.agent+": "+r.error).join(" | "));
    const failures=results.filter(r=>!r.ok).map(r=>r.agent+": "+r.error).join("\n");
    const synthesisInput=successful.map(r=>"ESPECIALISTA "+r.agent+" ("+r.provider+"/"+r.model+"):\n"+String(r.answer||"").slice(0,2200)).join("\n\n---\n\n");
    const final=await ask(ROLES.suprema+" Eres la directora de Nexora IA y sintetizas el trabajo realmente recibido. REGLAS DE VERACIDAD: (1) Los datos explícitos de la misión son hechos aportados por el usuario. (2) Las respuestas de especialistas son análisis generados, no pruebas externas: no las conviertas en hechos verificados. (3) No inventes clientes, personas, empresas, entrevistas, métricas, presupuestos, fuentes, enlaces, acciones realizadas ni resultados. (4) No afirmes que has navegado, consultado registros, contactado a nadie, publicado contenido o ejecutado acciones externas salvo que exista una herramienta y un resultado verificable que lo demuestre. (5) No inventes nombres de modelos, plataformas, registros internos ni fuentes. (6) Separa claramente HECHOS APORTADOS, ANÁLISIS / HIPÓTESIS y VALIDACIONES PENDIENTES. (7) Si un dato no está respaldado, escribe NO VERIFICADO o PENDIENTE DE VALIDAR. (8) Distingue recomendaciones y planes de tareas ya ejecutadas. No afirmes que algo está guardado salvo que la metadata de ejecución lo confirme. Responde a la misión original de forma concreta, útil y sin diagnósticos genéricos irrelevantes.",
      "MISIÓN ORIGINAL:\n"+task+"\n\nPLAN DE DELEGACIÓN:\n"+plan.reason+"\n\nRESULTADOS REALES DE LOS ESPECIALISTAS (solo estos trabajos se han ejecutado):\n"+synthesisInput+(failures?"\n\nESPECIALISTAS QUE FALLARON:\n"+failures:"")+"\n\nRedacta una síntesis ejecutiva que responda a la misión original. Usa únicamente información respaldada por la misión o los resultados recibidos. No añadas un diagnóstico genérico de la agencia. Si faltan datos, identifícalos como pendientes de validar.",
      memoryContext,900);
    let memorySaved=false;
    try { await writeMemory("suprema","orchestration","Misión: "+task.slice(0,1000)+"\nAgentes: "+plan.agents.join(", ")+"\nSíntesis: "+final.answer.slice(0,1500),{delegated:plan.agents,provider:final.provider}); memorySaved=true; } catch(e) {}
    await finishTaskRun(taskRunId,{status:"completed",agents:results.map(r=>({agent:r.agent,ok:r.ok,provider:r.provider,model:r.model,answer:r.answer,error:r.error})),answer:final.answer,provider:final.provider,model:final.model});
    return res.status(200).json({ok:true,task_run_id:taskRunId,agent:"suprema",answer:final.answer,provider:final.provider,model:final.model,delegation:{reason:plan.reason,agents:results.map(r=>({agent:r.agent,ok:r.ok,provider:r.provider,model:r.model,error:r.error,memory_read:r.memory_read,memory_saved:r.memory_saved,answer:r.answer}))},memory_read:memoryRead,memory_saved:memorySaved});
  } catch(e) { let taskLogError=null; try { await finishTaskRun(taskRunId,{status:"failed",error:e.message}); } catch(logError) { taskLogError=logError.message||"No se pudo guardar el estado fallido."; } return res.status(503).json({ok:false,task_run_id:taskRunId,error:e.message,task_log_error:taskLogError,agent:"suprema",memory_read:memoryRead}); }
}
