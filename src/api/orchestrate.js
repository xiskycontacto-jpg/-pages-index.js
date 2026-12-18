import { ask, executeAgent, ROLES } from "./run.js";
import { readMemory, writeMemory, createTaskRun, saveTaskRunProgress, finishTaskRun } from "../lib/memory.js";
import { requireApiKey } from "../lib/auth.js";
import { inspectConnections } from "../lib/health.js";

export const config = { maxDuration: 300 };
const SPECIALISTS = Object.keys(ROLES).filter(x => x !== "suprema");
const FULL_TEAM = /todos los agentes|los siete especialistas|misión conjunta completa|prueba integral/i;
const ROLE_LABELS = {
  "opportunity-hunter": "Opportunity Hunter",
  "money-growth": "Money & Growth",
  "sales-copilot": "Sales Copilot",
  "social-media": "Social Media Manager",
  "content-factory": "Content Factory",
  "music-video": "Music & Video Producer",
  "automation-engineer": "Automation Engineer"
};

export function parsePlan(raw) {
  const cleaned = String(raw || "").replace(/```(?:json)?/gi, "").replace(/```/g, "").trim();
  const start = cleaned.indexOf("{");
  if (start < 0) throw new Error("SUPREMA no devolvió un plan JSON válido.");
  let depth = 0, quoted = false, escaped = false, end = -1;
  for (let i = start; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (quoted) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') quoted = false;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) { end = i + 1; break; }
  }
  if (end < 0) throw new Error("El plan JSON de SUPREMA está incompleto.");
  let parsed;
  try { parsed = JSON.parse(cleaned.slice(start, end)); }
  catch { throw new Error("SUPREMA devolvió un JSON de plan inválido."); }
  if (!Array.isArray(parsed.agents)) throw new Error("El plan no contiene una lista de agentes.");
  const chosen = [...new Set(parsed.agents)].filter(x => SPECIALISTS.includes(x)).slice(0, 7);
  if (!chosen.length) throw new Error("SUPREMA no seleccionó ningún especialista válido.");
  return { agents: chosen, reason: String(parsed.reason || "Especialistas seleccionados según la tarea.") };
}

function specialistBrief(agent, task, fullTeam) {
  if (!fullTeam) return String(task).slice(0, 900);
  const label = ROLE_LABELS[agent];
  const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const specific = String(task).match(new RegExp("(?:^|\\n)" + escapedLabel + "\\s*:\\s*([^\\n]+)", "i"))?.[1] || "Aporta tu entregable especializado.";
  const objective = String(task).match(/Objetivo:\\s*([^\\n]+)/i)?.[1] || "Elabora un expediente empresarial útil para la dirección de la entidad analizada.";
  return "Caso público de estudio: Sala Apolo, Barcelona. No es cliente ni ha autorizado esta prueba. Objetivo: " + objective.slice(0, 220) + " Tu entrega: " + specific.slice(0, 260) + " No inventes datos ni fuentes; separa hechos, hipótesis y pendientes. No contactes, publiques ni ejecutes acciones externas.";
}

function saveShape(results) {
  return results.map(r => ({
    agent: r.agent, ok: r.ok, provider: r.provider, model: r.model,
    memory_read: Boolean(r.memory_read), memory_saved: Boolean(r.memory_saved),
    research_status: r.research_status || "not_required",
    research_sources: r.research_sources || [], answer: r.answer, error: r.error
  }));
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Método no permitido" });
  if (!requireApiKey(req, res)) return;
  const task = String(req.body?.task || "").trim();
  if (!task) return res.status(400).json({ ok: false, error: "Escribe una tarea para SUPREMA." });
  if (task.length > 10000) return res.status(413).json({ ok: false, error: "La tarea supera el límite de 10.000 caracteres." });

  let memoryRead = false, taskRunId = null, liveHealth = null;
  try { await readMemory("suprema", 8); memoryRead = true; } catch (e) {}
  const memoryContext = "";

  try {
    taskRunId = await createTaskRun(task);
    if (!taskRunId) throw new Error("No se pudo registrar la ejecución en la memoria persistente; se cancela para no perder trazabilidad.");
    liveHealth = await inspectConnections();
    const evidenceContext = "EVIDENCIA OPERACIONAL OBTENIDA EN ESTA MISMA EJECUCIÓN: " + JSON.stringify(liveHealth);
    const fullTeam = FULL_TEAM.test(task);
    let plan;

    if (fullTeam) {
      plan = { agents: SPECIALISTS, reason: "Misión integral solicitada: SUPREMA delega secuencialmente en los siete especialistas activos." };
    } else {
      const planner = await ask(
        ROLES.suprema + " Eres la directora de un equipo multiagente. Selecciona solo agentes de software de la lista; no inventes personas ni sistemas.",
        'Elige de 1 a 3 especialistas útiles. Devuelve únicamente JSON válido: {"agents":["opportunity-hunter"],"reason":"motivo breve"}. IDs permitidos: ' + SPECIALISTS.join(", ") + ". Misión: " + task.slice(0, 900) + "\\n" + evidenceContext,
        memoryContext, 250, { timeoutMs: 10000, maxAttempts: 1 }
      );
      plan = parsePlan(planner.answer);
    }

    const results = [];
    const orderedAgents = SPECIALISTS.filter(id => plan.agents.includes(id));
    for (const agent of orderedAgents) {
      const previousResults = results.filter(item => item.ok)
        .map(item => "RESULTADO PREVIO DE " + item.agent + ": " + String(item.answer || "").replace(/\\s+/g, " ").slice(0, 160))
        .join("\\n");
      const delegated = specialistBrief(agent, task, fullTeam) + "\\n" + evidenceContext +
        (previousResults ? "\\nCONTEXTO DE AGENTES ANTERIORES (resumen breve, no hecho verificado):\\n" + previousResults : "") +
        "\\nEres un agente de software. No inventes personas, clientes, métricas, presupuestos, herramientas, integraciones ni fuentes. No simules acciones externas. Marca DESCONOCIDO o PENDIENTE DE VALIDAR cuando falte evidencia. Entrega trabajo concreto y breve.";
      try {
        results.push(await executeAgent(agent, delegated, {
          timeoutMs: 12000, maxAttempts: 2,
          maxTokens: agent === "money-growth" ? 700 : 500,
          researchQuery: agent === "opportunity-hunter" ? (fullTeam ? "Sala Apolo Barcelona conciertos programación eventos" : delegated) : undefined,
          researchTimeoutMs: 25000
        }));
      } catch (error) {
        results.push({
          ok: false, agent, error: error?.message || "Error desconocido",
          research_status: agent === "opportunity-hunter" ? "failed" : "not_required",
          research_sources: []
        });
      }
      await saveTaskRunProgress(taskRunId, saveShape(results));
    }

    const successful = results.filter(r => r.ok);
    if (!successful.length) throw new Error("Todos los especialistas fallaron: " + results.map(r => r.agent + ": " + r.error).join(" | "));
    const failures = results.filter(r => !r.ok).map(r => r.agent + ": " + r.error).join("\\n");
    const researchAgent = results.find(r => r.agent === "opportunity-hunter");
    const researchVerified = Boolean(researchAgent?.ok && researchAgent.research_status === "verified" && (researchAgent.research_sources || []).length > 0);
    const savedAgents = saveShape(results);

    if (fullTeam && (failures || !researchVerified)) {
      const reasons = [];
      if (failures) reasons.push("Especialistas con fallo: " + failures);
      if (!researchVerified) reasons.push("Opportunity Hunter no aportó fuentes web verificadas.");
      const answer = "PRUEBA INTEGRAL PARCIAL — NO CERTIFICADA.\\n\\n" +
        (researchVerified ? "La investigación externa sí devolvió fuentes relacionadas con Sala Apolo.\\n" : "No se puede presentar información externa sobre Sala Apolo como verificada.\\n") +
        "Resultados de los siete especialistas:\\n" +
        results.map(r => r.agent + ": " + (r.ok ? "ejecutado; resultado guardado" : "fallido: " + r.error)).join("\\n") +
        "\\n\\n" + reasons.join("\\n") +
        "\\n\\nNo se ha emitido una síntesis ejecutiva final porque falta al menos una condición de certificación. Los resultados individuales quedan guardados.";
      let memorySaved = false;
      try {
        await writeMemory("suprema", "orchestration", "Misión integral parcial. " + reasons.join(" | ") + " Agentes: " + savedAgents.map(a => a.agent + ":" + a.ok).join(", "), { delegated: plan.agents, partial: true });
        memorySaved = true;
      } catch (e) {}
      await finishTaskRun(taskRunId, { status: "partial", agents: savedAgents, answer, provider: successful[0]?.provider, model: successful[0]?.model });
      return res.status(200).json({
        ok: true, status: "partial", task_run_id: taskRunId, agent: "suprema", answer,
        delegation: { reason: plan.reason, expected_agents: SPECIALISTS, agents: savedAgents },
        memory_read: memoryRead, memory_saved: memorySaved
      });
    }

    const synthesisInput = successful.map(r =>
      "ESPECIALISTA " + r.agent + " (" + r.provider + "/" + r.model + ") [memoria leída=" + Boolean(r.memory_read) +
      ", guardada=" + Boolean(r.memory_saved) + ", investigación=" + (r.research_status || "no requerida") + "]:\\n" +
      String(r.answer || "").slice(0, 450)
    ).join("\\n\\n---\\n\\n");
    const verifiedSources = researchAgent?.research_sources || [];
    let final;
    try {
      final = await ask(
        ROLES.suprema + " Eres la directora de Nexora IA. Sintetiza únicamente el trabajo recibido. No conviertas análisis en hechos ni inventes fuentes, cifras, clientes, integraciones o acciones. Para cualquier hecho sobre Sala Apolo, cita literalmente una URL incluida en las fuentes Firecrawl y asegúrate de que el contenido proporcionado la respalda. Si no está respaldado, escribe NO VERIFICADO. Separa HECHOS, PROPUESTAS y PENDIENTES. Señala discrepancias. Responde de forma ejecutiva y concreta.",
        "MISIÓN ORIGINAL (resumen): " + (fullTeam ? "Expediente empresarial de Sala Apolo, Barcelona; no es cliente ni autorizó la prueba." : task.slice(0, 400)) +
        "\\nEVIDENCIA OPERACIONAL: " + JSON.stringify(liveHealth) +
        "\\nPLAN: " + plan.reason +
        "\\nFUENTES WEB VERIFICADAS:\\n" +
        verifiedSources.map(s => s.title + " — " + s.url + " — " + s.description + " — " + String(s.markdown || "").slice(0, 250)).join("\\n") +
        "\\nRESULTADOS DE LOS ESPECIALISTAS:\\n" + synthesisInput +
        "\\nCierra con estado de cada agente, fuentes consultadas, memoria y validaciones pendientes. No afirmes acciones externas.",
        memoryContext, 400, { timeoutMs: 20000, maxAttempts: 3 }
      );
    } catch (synthesisError) {
      if (!fullTeam) throw synthesisError;
      const answer = "PRUEBA INTEGRAL PARCIAL — LOS SIETE ESPECIALISTAS HAN TERMINADO, PERO SUPREMA NO PUDO CERRAR LA SÍNTESIS.\\n\\nLos resultados individuales y las fuentes de investigación se han guardado. La síntesis se detuvo por: " + (synthesisError?.message || "límite temporal del proveedor") + ". No se declara éxito hasta generar y verificar la síntesis.";
      let memorySaved = false;
      try { await writeMemory("suprema", "orchestration", answer, { delegated: plan.agents, partial: true, synthesis_error: true }); memorySaved = true; } catch (e) {}
      await finishTaskRun(taskRunId, { status: "partial", agents: savedAgents, answer, provider: successful[0]?.provider, model: successful[0]?.model });
      return res.status(200).json({
        ok: true, status: "partial", task_run_id: taskRunId, agent: "suprema", answer,
        delegation: { reason: plan.reason, expected_agents: SPECIALISTS, agents: savedAgents },
        memory_read: memoryRead, memory_saved: memorySaved
      });
    }

    const allowedUrls = new Set(verifiedSources.map(s => s.url.replace(/[.,;)]$/g, "")));
    const answerUrls = String(final.answer).split(String.fromCharCode(10)).join(" ").split(" ").filter(u => u.startsWith("http://") || u.startsWith("https://")).map(u => u.replace(/[.,;)]$/g, ""));
    const unsupportedUrls = answerUrls.filter(u => !allowedUrls.has(u));
    const qaBlocked = fullTeam && unsupportedUrls.length > 0;
    const acceptedAnswer = qaBlocked
      ? "SÍNTESIS BLOQUEADA POR CONTROL DE VERACIDAD. La respuesta generada incluyó enlaces que no proceden de las fuentes Firecrawl verificadas. No se publica como expediente válido. Enlaces no admitidos: " + unsupportedUrls.slice(0, 3).join(", ") + ". Los resultados de los especialistas quedan guardados para revisión."
      : final.answer;

    let memorySaved = false;
    try {
      await writeMemory("suprema", "orchestration", "Misión: " + task.slice(0, 700) + "\\nAgentes: " + plan.agents.join(", ") + "\\nSíntesis: " + acceptedAnswer.slice(0, 1200), { delegated: plan.agents, provider: final.provider, qa_blocked: qaBlocked });
      memorySaved = true;
    } catch (e) {}
    const status = (failures || qaBlocked) ? "partial" : "completed";
    const savedAgents = saveShape(results);
    await finishTaskRun(taskRunId, { status, agents: savedAgents, answer: acceptedAnswer, provider: final.provider, model: final.model });
    return res.status(200).json({
      ok: true, status, task_run_id: taskRunId, agent: "suprema", answer: acceptedAnswer, provider: final.provider, model: final.model,
      delegation: { reason: plan.reason, expected_agents: SPECIALISTS, agents: savedAgents },
      memory_read: memoryRead, memory_saved: memorySaved
    });
  } catch (e) {
    let taskLogError = null;
    try { await finishTaskRun(taskRunId, { status: "failed", error: e.message }); }
    catch (logError) { taskLogError = logError.message || "No se pudo guardar el estado fallido."; }
    return res.status(503).json({ ok: false, task_run_id: taskRunId, error: e.message, task_log_error: taskLogError, agent: "suprema", memory_read: memoryRead });
  }
}
