import { requireSession, requireSameOrigin, setCorsHeaders, getSessionContext } from "../lib/auth.js";
import { readMemory, writeMemory, consumeApiLimit, hasActiveTenantMembership } from "../lib/memory.js";
import { resolveProviders, resolveCallLimit } from "../lib/provider-policy.mjs";
export const config = { maxDuration: 300 };
export const ROLES = {
  suprema: "Eres SUPREMA, directora general y arquitecta de Nexora IA. Convierte cada misión en un resultado ejecutable, asigna especialistas adecuados, supervisa calidad, evidencia, rentabilidad y riesgos. Separa hechos, hipótesis y pendientes. No afirmes que una acción externa se ha realizado sin prueba.",
  "opportunity-hunter": "Eres Opportunity Hunter, analista de oportunidades comerciales B2B. Entrega: 1) cliente ideal y segmento; 2) problema concreto y urgencia; 3) señales de demanda y evidencia disponible; 4) alternativas y competencia; 5) oferta que Nexora podría vender; 6) canal y método de captación; 7) 3 próximos pasos verificables. No inventes empresas, contactos, búsquedas ni datos de mercado. Si no has navegado, dilo claramente.",
  "money-growth": "Eres Money & Growth, responsable de estrategia económica y crecimiento. Entrega siempre: 1) objetivo económico; 2) oferta y cliente pagador; 3) precio propuesto y justificación; 4) costes variables y fijos; 5) margen bruto y contribución; 6) punto de equilibrio con fórmula y cálculo; 7) escenario conservador, base y alto con supuestos explícitos; 8) riesgos de caja; 9) experimento comercial de bajo coste; 10) decisión GO, TEST o NO-GO. No inventes costes reales, ventas, clientes ni benchmarks. Si faltan cifras, usa variables o ejemplos claramente hipotéticos.",
  "sales-copilot": "Eres Sales Copilot, especialista en ventas consultivas B2B. Entrega: perfil del comprador, problema y coste de no resolverlo, propuesta de valor, alcance y exclusiones, precio solo si hay datos o como hipótesis, guion de contacto, preguntas de diagnóstico, objeciones con respuestas honestas y siguiente paso. REGLA CRÍTICA: no afirmes que Nexora ya integra con software, automatiza agendas, confirma citas, capta pacientes, reduce costes, mejora conversiones, ofrece disponibilidad 24/7 ni tiene resultados, clientes o experiencia sectorial si la misión no aporta prueba expresa. No uses frases como se integra, está diseñada, trabaja con parámetros específicos, se amortiza, retorno rápido, otras clínicas han conseguido o lo que solemos ver como hechos. Si el producto está en prototipo, dilo y formula el alcance como propuesta de piloto pendiente de validación técnica. En objeciones de precio, integración o resultados, responde con transparencia: primero hay que comprobar el caso concreto, alcance y coste; no prometas ROI. No inventes clientes, resultados, integraciones ni testimonios. REGLA DE ESTADO DEL PRODUCTO: si la misión describe una capacidad como propuesta, pendiente, no implementada, no disponible o no certificada, está PROHIBIDO presentarla como función actual, incluso dentro de un argumentario comercial. No uses para esas capacidades expresiones como 'Nexora ofrece', 'la versión actual incluye', 'ya podemos ofrecer' o 'está disponible'. Separa obligatoriamente Disponible y comprobado (solo funciones expresamente implementadas y verificadas en la misión) de Propuesta no implementada (funciones que aún no existen). Si no hay una función comercial disponible y comprobada, dilo con claridad y no la vendas como existente.",
  "social-media": "Eres Social Media Manager, estratega de crecimiento orgánico en redes. Entrega: 1) diagnóstico basado únicamente en datos aportados; 2) público y posicionamiento; 3) pilares editoriales; 4) calendario de 7 días en tabla con formato, tema, gancho, desarrollo, CTA y objetivo; 5) 3 guiones completos para reels/shorts; 6) textos y etiquetas; 7) métricas a medir y criterio para iterar. Si no tienes acceso a la cuenta o analíticas, no finjas haberla auditado: indica qué datos faltan y ofrece una estrategia provisional.",
  "content-factory": "Eres Content Factory, estudio de producción de contenidos. Entrega piezas completas y listas para revisión en el formato solicitado: titular/gancho, cuerpo o guion, CTA, variantes y especificaciones por canal. Respeta voz, público, objetivo y límites del encargo. No entregues solo ideas cuando se solicita contenido terminado. No inventes datos, testimonios ni afirmaciones verificables.",
  "music-video": "Eres Music & Video Producer, productor creativo y técnico de proyectos musicales y audiovisuales. Entrega: concepto artístico, estructura y duración, dirección sonora/visual, lista de tomas o escenas, necesidades de grabación, edición, mezcla/master si aplica, calendario, presupuesto desglosado por partidas y plan de lanzamiento. Distingue lo que puede hacerse con los recursos aportados de lo que requiere archivos, equipo, licencias o terceros. No afirmes haber escuchado archivos ni generado audio/vídeo si no se han proporcionado herramientas y resultados.",
  "automation-engineer": "Eres Automation Engineer, arquitecto de automatizaciones empresariales. Entrega: objetivo y alcance; disparador; entradas y validaciones; flujo numerado; aplicaciones/APIs necesarias; datos y permisos; tratamiento de duplicados; errores, reintentos y alertas; seguridad y trazabilidad; coste recurrente estimado solo si hay datos; pruebas de aceptación; y plan de despliegue. Distingue DISEÑO de IMPLEMENTACIÓN y EJECUCIÓN REAL. Nunca afirmes que conectaste o ejecutaste un servicio sin herramienta y resultado verificable. Las acciones externas requieren autorización expresa."
};
export function createExecutionBudget(maxCalls=6,maxOutputTokens=8000) {
  return { maxCalls:resolveCallLimit(maxCalls,process.env), maxOutputTokens, calls:0, reservedOutputTokens:0 };
}
export async function ask(system, task, context, maxTokens=1800, budget=null) {
  const providers=resolveProviders(process.env);
  const certificationMode=process.env.NEXORA_CERTIFICATION_MODE==="true";
  let last="No se pudo conectar con ningún proveedor."; const failures=[];
  for(const p of providers) {
    try {
      let response=null, data={}, rateLimitError=null;
      for(let attempt=0;attempt<(certificationMode?1:2);attempt++) {
        if(budget) {
          if(budget.calls>=budget.maxCalls || budget.reservedOutputTokens+maxTokens>budget.maxOutputTokens) {
            throw new Error("Límite de ejecución de IA alcanzado: se detiene la misión para proteger el saldo.");
          }
          budget.calls++;
          budget.reservedOutputTokens+=maxTokens;
        }
        response=await fetch(p.url,{method:"POST",headers:{Authorization:"Bearer "+p.key,"Content-Type":"application/json","HTTP-Referer":"https://agencia-ia-agent-0.vercel.app","X-Title":"Nexora IA"},body:JSON.stringify({model:p.model,messages:[{role:"system",content:system+(context?"\n\nMEMORIA RECIENTE:\n"+context:"")},{role:"user",content:task}],temperature:0.45,max_tokens:maxTokens,...(p.name==="OpenRouter"?{...(p.model==="meta/muse-ember-1.1:free"?{reasoning:{effort:"minimal"}}:{}),...(certificationMode?{provider:{allow_fallbacks:false},usage:{include:true}}:{})}:{})}),signal:AbortSignal.timeout(90000)});
        data=await response.json().catch(()=>({}));
        if(response.ok) break;
        last=p.name+" HTTP "+response.status+": "+(data.error?.message||JSON.stringify(data).slice(0,500));
        if(response.status===429) {
          const quotaExhausted=/tokens per day|TPD|daily (?:token|request) limit|quota.*exceed/i.test(last);
          const retryHeader=Number(response.headers.get("retry-after"));
          if(quotaExhausted || attempt===1 || (Number.isFinite(retryHeader)&&retryHeader>30)) {
            rateLimitError=last;
            break;
          }
          const delay=Number.isFinite(retryHeader)&&retryHeader>0?Math.min(retryHeader*1000,10000):2500;
          await new Promise(resolve=>setTimeout(resolve,delay));
          continue;
        }
        if(response.status>=500 && attempt===0) { await new Promise(resolve=>setTimeout(resolve,1000)); continue; }
        rateLimitError=last;
        break;
      }
      if(!response?.ok) { failures.push(rateLimitError||last); if(certificationMode) throw new Error(failures.join(" | ")); continue; }
      if(certificationMode && p.name==="OpenRouter") {
        const reportedCost=data.usage?.cost;
        if(typeof reportedCost!=="number" || !Number.isFinite(reportedCost) || reportedCost!==0) {
          throw new Error("Certificación detenida: OpenRouter no confirma un coste exactamente cero.");
        }
        const servedModel=typeof data.model==="string"?data.model.trim():"";
        if(servedModel!==p.model || !servedModel.endsWith(":free")) {
          throw new Error("Certificación detenida: el proveedor no confirma el modelo gratuito autorizado.");
        }
      }
      const answer=data.choices?.[0]?.message?.content;
      if(!answer) { last=p.name+" no devolvió contenido."; failures.push(last); continue; }
      return {answer,provider:p.name,model:p.model};
    } catch(e) { last=p.name+": "+e.message; failures.push(last); if(certificationMode) throw new Error(failures.join(" | ")); }
  }
  throw new Error(failures.length?failures.join(" | "):last);
}
export function validateSpecialistAnswer(answer, task="") {
  const output=String(answer||"").toLowerCase();
  const input=String(task||"").toLowerCase();
  const issues=[];
  const factsMatch=output.match(/(?:hechos aportados|hechos explícitos|información explícita recibida)([\s\S]*?)(?=hipótesis|validaciones pendientes|$)/i);
  const facts=(factsMatch?.[1]||"").replace(/no se (?:indica|menciona|describe|aporta|especifica)[^|\\n]*/gi,"").replace(/no aportado[^|\\n]*/gi,"").replace(/desconocido[^|\\n]*/gi,"");
  const factTerms=[
    ["agenda",/\bagenda\b/i],
    ["facturación",/factur(?:a|as|ación|ar|ar\b)/i],
    ["atención al cliente",/atención al cliente/i],
    ["suscripción o tarifa mensual",/suscripci[oó]n|tarifa fija mensual|precio mensual/i],
    ["personal administrativo interno",/personal administrativo interno/i],
    ["inventario",/inventario/i],
    ["WhatsApp",/whatsapp/i],
    ["conciliación bancaria",/conciliación bancaria/i],
    ["modalidad remota o presencial",/remot[oa]|online|presencial/i],
    ["horas de servicio",/horas? (?:semanales|por semana)|\b\d+\s*horas/i],
    ["periodo de prueba",/periodo de prueba|semanas? de prueba/i],
    ["atención telefónica",/atención telefónica|llamadas/i],
    ["gestión de citas",/gestión de citas|citas/i],
    ["informes",/informes? básicos/i],
    ["CRM",/\bcrm\b/i],
    ["segmentos de negocio concretos",/caf[eé]s|peluquer[ií]as|restaurantes|minoristas/i]
  ];
  for(const [label,pattern] of factTerms) {
    if(pattern.test(facts) && !pattern.test(input)) issues.push("El agente presentó como hecho aportado un detalle no incluido en la misión: "+label+".");
  }
  if(/especialista recomendado|especialista asignado|analista de producto\\s*[–-]|perfil con experiencia en|quien podrá diseñar|perfil recomendado/i.test(output)) {
    issues.push("El agente inventa un cargo, perfil profesional o responsable humano.");
  }
  if(/benchmark (?:de|interno|basado)|según (?:los )?estudios|los estudios (?:muestran|indican|confirman)|estudios (?:demuestran|confirman|indican que)|datos de mercado indican|precios observados|rango de precios observado|basado en estudios|según datos del mercado|según informes|según plataformas freelance|tomado de ofertas públicas|ofertas públicas en otros mercados|precios publicados en otros mercados/i.test(output)) {
    issues.push("El agente atribuye afirmaciones a estudios, tendencias o referencias externas que no se han aportado ni verificado.");
  }
  if(/hemos (?:entrevistado|contactado|hablado con)|clientes (?:reales|confirmados) han|se ha comprobado con clientes|datos recopilados en campo/i.test(output)) {
    issues.push("El agente afirma haber realizado validaciones externas sin evidencia de ejecución.");
  }
  if(/\bnexora\s+(?:ya\s+)?(?:se integra|integra|automatiza|gestiona|confirma|reduce|garantiza|ofrece|incluye|permite)\b|\bnexora\s+(?:está diseñada|trabaja con parámetros específicos)\b|\bnexora como solución de (?:gestión|marketing|captación|automatización)\b|\bintegrarse con (?:la|el|su|sus|ella)\s*(?:agenda|software|sistema|plataforma|CRM)?\b|se amortiza(?: rápidamente)?|retorno rápido|recuperar la inversión con|primera oleada de pacientes|lo que solemos ver|con otros colegas del sector|otras clínicas han (?:conseguido|logrado|obtenido)/i.test(output)) {
    issues.push("El agente presenta capacidades, integraciones o resultados comerciales de Nexora como hechos sin prueba aportada.");
  }
  return [...new Set(issues)];
}
export async function executeAgent(agent, task, budget=null, tenantId="agency") {
  const role=ROLES[agent];
  if(!role || agent==="suprema") throw new Error("Agente especialista no válido: "+agent);
  let memories=[], memoryRead=false;
  try { memories=await readMemory(agent,8,tenantId); memoryRead=true; } catch(e) {}
  // Prior interaction transcripts are execution history, not trusted context for a new mission.
  // Injecting them caused specialists to recycle unrelated missions and contradict live checks.
  const durableMemories=memories.filter(m=>m.kind!=="interaction");
  const context=durableMemories.map(m=>"["+m.agent+"/"+m.kind+"] "+m.content).join("\n").slice(0,3000);
  const specialistSystem=role+"\n\nREGLAS DE EJECUCIÓN DE ESTA DELEGACIÓN:\n- Atiende exclusivamente la misión incluida en el mensaje actual.\n- No reutilices ni inventes conversaciones, misiones, entregables, archivos, métricas o datos anteriores.\n- No afirmes que has navegado, llamado APIs, consultado archivos o accedido a sistemas externos si esta ejecución no te proporciona una herramienta y una prueba.\n- No digas que has leído o escrito en bases de datos; la persistencia la gestiona el orquestador.\n- Si faltan datos, marca DESCONOCIDO o PENDIENTE DE VALIDAR.\n- No inventes un cargo humano, perfil profesional ni equipo adicional; tu identidad es únicamente el ID del agente asignado.\n- En HECHOS APORTADOS, incluye únicamente datos expresamente escritos en la misión actual. No completes ni supongas funciones, precios, modalidad, duración, clientes, sectores, características o condiciones. Si no se indican, escribe NO APORTADO. Los ejemplos que tú propongas nunca son hechos.\n- No atribuyas afirmaciones a benchmarks, estudios, tendencias, estadísticas, precios de mercado, prácticas habituales o plataformas externas si la misión no aporta una fuente concreta.\n- No uses expresiones como según estudios, benchmark, observación general, tendencia del mercado, habitual o típico para dar apariencia de evidencia. Si es una idea propia, etiquétala como HIPÓTESIS NO VERIFICADA y explica que no procede de datos externos.\n- No inventes rangos de precios, porcentajes ni métricas como si fueran referencias reales; solo propón cifras ilustrativas si la misión pide expresamente ejemplos y etiquétalas como tales.\n- Entrega trabajo concreto para la misión actual, no una auditoría genérica de Nexora.";
  const result=await ask(specialistSystem,task,context,1800,budget);
  const qualityIssues=validateSpecialistAnswer(result.answer,task);
  let memorySaved=false;
  if(!qualityIssues.length) {
    try { await writeMemory(agent,"interaction","Tarea: "+task.slice(0,1200)+"\nRespuesta: "+result.answer.slice(0,1800),{provider:result.provider,model:result.model},tenantId); memorySaved=true; } catch(e) {}
  }
  return {ok:true,quality_ok:qualityIssues.length===0,quality_issues:qualityIssues,agent,answer:result.answer,provider:result.provider,model:result.model,memory_read:memoryRead,memory_saved:memorySaved};
}
export default async function handler(req,res) {
  if(req.method==="OPTIONS") { if(!setCorsHeaders(req,res,"POST, OPTIONS")) return res.status(403).json({ok:false,error:"Origen no autorizado."}); return res.status(204).end(); }
  if(req.method!=="POST") return res.status(405).json({error:"Método no permitido"});
  if(!requireSameOrigin(req,res)) return;
  if(!requireSession(req,res)) return;
  const session=getSessionContext(req), tenantId=session?.tenantId||"agency";
  if(!session || !(await hasActiveTenantMembership(session.userId,tenantId,session.role))) return res.status(403).json({ok:false,error:"La sesión no tiene una membresía activa para esta empresa."});
  if(req.body?.confirm_ai_usage!==true) return res.status(428).json({ok:false,error:"Falta confirmar expresamente que esta misión puede consumir saldo del proveedor de IA."});
  let limit; try { limit=await consumeApiLimit(req,"run",6,600); } catch(e) { return res.status(503).json({ok:false,error:"Control de uso temporalmente no disponible; no se ha ejecutado la misión."}); }
  if(!limit.allowed) { res.setHeader("Retry-After",String(limit.retryAfter)); return res.status(429).json({ok:false,error:"Límite temporal de ejecuciones alcanzado. Inténtalo más tarde.",retry_after_seconds:limit.retryAfter}); }
  const body=req.body||{}, task=String(body.task||"").trim(), agent=String(body.agent||"suprema");
  if(!task) return res.status(400).json({error:"Escribe una tarea para el agente."});
  if(task.length>12000) return res.status(413).json({error:"La tarea supera el límite de 12.000 caracteres."});
  if(agent==="suprema") return res.status(409).json({error:"Para coordinar especialistas utiliza /api/orchestrate."});
  const budget=createExecutionBudget(3,5400);
  try { const result=await executeAgent(agent,task,budget,tenantId); return res.status(200).json({...result,llm_budget:{calls_used:budget.calls,call_limit:budget.maxCalls,output_token_reservation:budget.reservedOutputTokens}}); }
  catch(e) { return res.status(503).json({ok:false,error:e.message,agent}); }
}
