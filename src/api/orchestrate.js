import { ask, executeAgent, ROLES } from "./run.js";
import { readMemory, writeMemory, createTaskRun, finishTaskRun } from "../lib/memory.js";

export const config = { maxDuration: 300 };

const ROUTING_RULES = [
  ["opportunity-hunter", ["buscar clientes", "oportunidad", "demanda", "competencia", "investigar mercado", "negocios locales", "captar clientes", "prospectar"]],
  ["money-growth", ["precio", "precios", "coste", "costes", "margen", "rentabilidad", "ingresos", "monetizar", "monetizacion", "modelo de negocio", "punto de equilibrio", "presupuesto"]],
  ["sales-copilot", ["vender", "ventas", "propuesta comercial", "argumentario", "objeciones", "oferta comercial", "mensaje comercial", "cerrar clientes"]],
  ["social-media", ["instagram", "tiktok", "youtube", "redes sociales", "calendario editorial", "crecimiento social", "metricas sociales", "publicaciones"]],
  ["content-factory", ["crear contenido", "copy", "texto publicitario", "guion", "post", "articulo", "newsletter", "descripcion de producto"]],
  ["music-video", ["cancion", "musica", "videoclip", "produccion musical", "mezcla", "mastering", "letra", "composicion"]],
  ["automation-engineer", ["automatizacion", "automatizar", "integracion", "api", "codigo", "bug", "error tecnico", "checklist", "prueba tecnica", "test", "verificar", "despliegue", "backend", "workflow", "flujo de trabajo"]]
];

function normalize(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function findRelevantSpecialists(task) {
  const text = normalize(task);
  return ROUTING_RULES
    .map(([agent, terms]) => ({ agent, score: terms.reduce((n, term) => n + (text.includes(normalize(term)) ? 1 : 0), 0) }))
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .map(item => item.agent);
}

function parsePlan(raw, allowed) {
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
  const chosen = [...new Set(parsed.agents)].filter(x => allowed.includes(x)).slice(0, 2);
  return { agents: chosen, reason: String(parsed.reason || "Selección limitada por relevancia de la misión.") };
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Método no permitido" });
  const task = String(req.body?.task || "").trim();
  if (!task) return res.status(400).json({ ok: false, error: "Escribe una tarea para SUPREMA." });
  if (task.length > 10000) return res.status(413).json({ ok: false, error: "La tarea supera el límite de 10.000 caracteres." });

  let supremaMemory = [], memoryRead = false, taskRunId = null;
  try { supremaMemory = await readMemory("suprema", 8); memoryRead = true; } catch (e) {}
  const memoryContext = supremaMemory.map(m => "[" + m.kind + "] " + m.content).join("\n").slice(0, 1200);

  try {
    taskRunId = await createTaskRun(task);
    if (!taskRunId) throw new Error("No se pudo registrar la ejecución en la memoria persistente; se cancela para no perder trazabilidad.");

    const candidates = findRelevantSpecialists(task);
    let plan = { agents: candidates, reason: candidates.length
      ? "Especialistas preseleccionados mediante reglas de relevancia; SUPREMA no puede delegar fuera de esta lista."
      : "No se detectó una especialidad clara. SUPREMA responderá directamente sin delegación irrelevante." };

    if (candidates.length > 1) {
      try {
        const planner = await ask(
          ROLES.suprema + " Eres también la directora de un equipo multiagente. Selecciona solo entre los especialistas autorizados para esta misión.",
          'Elige 1 o 2 especialistas SOLO de esta lista permitida: ' + candidates.join(", ") +
          '. Devuelve ÚNICAMENTE JSON válido: {"agents":["id"],"reason":"motivo breve"}. ' +
          'No añadas agentes externos a la lista. Si ninguno aporta valor, devuelve {"agents":[],"reason":"ninguno necesario"}. Misión: ' + task,
          memoryContext, 350
        );
        const proposed = parsePlan(planner.answer, candidates);
        if (proposed.agents.length) plan = proposed;
      } catch (e) {
        // A planner failure must not block a mission whose relevant specialists are already known.
      }
    }

    const results = [];
    for (const agent of plan.agents) {
      const delegated =
        "MISIÓN DELEGADA POR SUPREMA. Objetivo principal: " + task +
        "\nTu responsabilidad: aporta trabajo especializado, concreto y ceñido a esta misión. No cambies el tema ni inventes un ejemplo distinto. " +
        "REGLAS DE EVIDENCIA: no inventes empresas, clientes, entrevistas, registros, métricas, volúmenes, infraestructuras, presupuestos, fuentes ni hechos locales. " +
        "No conviertas ejemplos hipotéticos en recomendaciones factuales. Si falta un dato, decláralo DESCONOCIDO o PENDIENTE DE VALIDAR. " +
        "Separa HECHOS APORTADOS, ANÁLISIS/HIPÓTESIS y VALIDACIONES PENDIENTES. No afirmes que has usado herramientas ni ejecutado acciones externas.";
      try {
        const result = await executeAgent(agent, delegated);
        if (agent === "automation-engineer") {
          const allowedFiles = new Set([
            "src/api/health.js", "src/api/agents.js", "src/api/tasks.js",
            "src/api/run.js", "src/api/orchestrate.js", "src/api/image.js",
            "src/lib/memory.js", "src/package.json", "src/vercel.json"
          ]);
          const citedFiles = [...new Set(String(result.answer || "").match(/src\/[A-Za-z0-9_.*\/-]+\.js/g) || [])];
          const unsupportedFiles = citedFiles.filter(path => !allowedFiles.has(path));
          if (unsupportedFiles.length) {
            results.push({
              ok: false, agent,
              error: "Respuesta rechazada por citar archivos no presentes en el repositorio: " + unsupportedFiles.join(", "),
              evidence_validation: "failed"
            });
            continue;
          }
        }
        results.push(result);
      } catch (error) {
        results.push({ ok: false, agent, error: error?.message || "Error desconocido" });
      }
    }

    const successful = results.filter(r => r.ok);
    if (plan.agents.length && !successful.length) {
      throw new Error("Todos los especialistas fallaron: " + results.map(r => r.agent + ": " + r.error).join(" | "));
    }

    const failures = results.filter(r => !r.ok).map(r => r.agent + ": " + r.error).join("\n");
    const synthesisInput = successful.map(r =>
      "ESPECIALISTA " + r.agent + " (" + r.provider + "/" + r.model + "):\n" + String(r.answer || "").slice(0, 2200)
    ).join("\n\n---\n\n");

    const final = await ask(
      ROLES.suprema +
      " Eres la directora de Nexora IA y sintetizas el trabajo realmente recibido. REGLAS DE VERACIDAD: " +
      "(1) Los datos explícitos de la misión son hechos aportados por el usuario. " +
      "(2) Las respuestas de especialistas son análisis generados, no pruebas externas. " +
      "(3) No inventes clientes, personas, empresas, entrevistas, métricas, presupuestos, fuentes, enlaces, acciones realizadas ni resultados. " +
      "(4) No afirmes que has navegado, consultado registros, contactado a nadie, publicado contenido o ejecutado acciones externas salvo que exista una herramienta y un resultado verificable. " +
      "(5) No inventes nombres de modelos, plataformas, registros internos ni fuentes. " +
      "(6) Separa HECHOS APORTADOS, ANÁLISIS/HIPÓTESIS, TRABAJO REALIZADO y PENDIENTES. " +
      "(7) Si un dato no está respaldado, escribe NO VERIFICADO o PENDIENTE DE VALIDAR. " +
      "(8) Distingue recomendaciones y planes de tareas ya ejecutadas. " +
      "CONTEXTO TÉCNICO VERIFICADO: las rutas del runtime son /api/health, /api/agents, /api/tasks, /api/run, /api/orchestrate y /api/image; la memoria usa nexora_memory y nexora_task_runs; /api/image llama a Cloudflare Flux; FIRECRAWL_API_KEY solo se comprueba por presencia, no existe aún búsqueda Firecrawl demostrada desde SUPREMA. En el código inspeccionado NO constan /suprema/ingreso, JWT/RSA/JWKS, SupremaService, SupremaVerifier, suprema_events ni suprema_audit.log. " +
      "No conviertas afirmaciones de especialistas en hechos. Si contradicen este contexto o añaden componentes no demostrados, descártalas o márcalas NO VERIFICADAS. " +
      "Responde a la misión original de forma concreta. No añadas un escenario, negocio, cifra o diagnóstico que el usuario no haya pedido.",
      "MISIÓN ORIGINAL:\n" + task +
      "\n\nPLAN DE DELEGACIÓN:\n" + plan.reason +
      "\n\nRESULTADOS RECIBIDOS:\n" + (synthesisInput || "No se delegó a especialistas. SUPREMA debe resolver directamente la misión original sin inventar información.") +
      (failures ? "\n\nESPECIALISTAS QUE FALLARON:\n" + failures : "") +
      "\n\nRedacta una respuesta que responda exactamente a la misión. Usa solo información respaldada. Si faltan datos, identifícalos como pendientes.",
      memoryContext, 900
    );

    let memorySaved = false;
    try {
      await writeMemory("suprema", "orchestration",
        "Misión: " + task.slice(0, 1000) + "\nAgentes: " + plan.agents.join(", ") + "\nSíntesis: " + final.answer.slice(0, 1500),
        { delegated: plan.agents, provider: final.provider }
      );
      memorySaved = true;
    } catch (e) {}

    const status = failures ? "completed_with_limitations" : "completed";
    await finishTaskRun(taskRunId, {
      status,
      agents: results.map(r => ({ agent: r.agent, ok: r.ok, provider: r.provider, model: r.model, answer: r.answer, error: r.error })),
      answer: final.answer,
      provider: final.provider,
      model: final.model
    });

    return res.status(200).json({
      ok: true, status, task_run_id: taskRunId, agent: "suprema", answer: final.answer,
      provider: final.provider, model: final.model,
      delegation: {
        reason: plan.reason,
        agents: results.map(r => ({
          agent: r.agent, ok: r.ok, provider: r.provider, model: r.model, error: r.error,
          memory_read: r.memory_read, memory_saved: r.memory_saved, answer: r.answer
        }))
      },
      memory_read: memoryRead, memory_saved: memorySaved
    });
  } catch (e) {
    let taskLogError = null;
    try { await finishTaskRun(taskRunId, { status: "failed", error: e.message }); }
    catch (logError) { taskLogError = logError.message || "No se pudo guardar el estado fallido."; }
    return res.status(503).json({
      ok: false, task_run_id: taskRunId, error: e.message, task_log_error: taskLogError,
      agent: "suprema", memory_read: memoryRead
    });
  }
}
