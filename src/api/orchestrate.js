import { ask, executeAgent, ROLES } from "./run.js";
import { readMemory, writeMemory, createTaskRun, finishTaskRun } from "../lib/memory.js";
export const config = { maxDuration: 300 };
const SPECIALISTS = Object.keys(ROLES).filter(x=>x!=="suprema");

function explicitlyRequestedAgents(task) {
  const t=String(task||"").toLowerCase();
  const requested=[];
  if(/opportunity\s*[-& ]?\s*hunter/.test(t)) requested.push("opportunity-hunter");
  if(/money\s*(?:&|and)\s*growth|money-growth/.test(t)) requested.push("money-growth");
  if(/sales\s*copilot/.test(t)) requested.push("sales-copilot");
  if(/social\s*media(?:\s*manager)?/.test(t)) requested.push("social-media");
  if(/content\s*factory/.test(t)) requested.push("content-factory");
  if(/music(?:\s*(?:&|and)\s*video)?\s*producer|music-video/.test(t)) requested.push("music-video");
  if(/automation\s*engineer/.test(t)) requested.push("automation-engineer");
  return [...new Set(requested)].filter(x=>SPECIALISTS.includes(x)).slice(0,2);
}
function parsePlan(raw, task) {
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
  const forced=explicitlyRequestedAgents(task);
  const chosen=[...new Set([...forced,...parsed.agents])].filter(x=>SPECIALISTS.includes(x)).slice(0,2);
  if(!chosen.length) throw new Error("SUPREMA no seleccionó ningún especialista válido.");
  return {agents:chosen,reason:String(parsed.reason||"Especialistas seleccionados según la tarea.")};
}

function requestedMoneyFields(task) {
  const t=String(task||"").toLowerCase();
  const fields=[];
  if(/precio|precios|tarifa|tarifas|pricing|cu[aá]nto cobrar/.test(t)) fields.push("precios con importes o rango explícito");
  if(/coste|costes|costo|costos|gastos|inversi[oó]n inicial/.test(t)) fields.push("costes con importes o indicación expresa de dato desconocido");
  if(/costes?\s+fijos|gastos?\s+fijos|fixed costs/.test(t)) fields.push("costes fijos mensuales con importe numérico");
  if(/punto de equilibrio|break[- ]even|umbral de rentabilidad/.test(t)) fields.push("punto de equilibrio expresado en número de clínicas o fórmula");
  if(/margen|rentabilidad|beneficio/.test(t)) fields.push("margen o rentabilidad con cálculo/porcentaje o dato pendiente");
  if(/go\s*\/\s*test|no-go|go-no-go|decisi[oó]n\s+(?:go|test)|criterio\s+go/.test(t)) fields.push("decisión GO / TEST / NO-GO razonada");
  return fields;
}
function validateMoneyAnswer(task, answer) {
  const requested=requestedMoneyFields(task);
  if(!requested.length) return [];
  const a=String(answer||"").toLowerCase();
  const euroAmount=/(?:€\s*\d+(?:[.,]\d+)?|\d+(?:[.,]\d+)?\s*(?:€|eur|euros?))/i;
  const pct=/\d+(?:[.,]\d+)?\s*%/;
  const arithmetic=/\d+(?:[.,]\d+)?\s*(?:€|eur)?\s*[-+*/]\s*\d+(?:[.,]\d+)?/;
  const missing=[];
  if(requested.some(x=>x.startsWith("precios")) && !(/precio|tarifa|plan|paquete/.test(a) && euroAmount.test(a))) missing.push("precios con importes numéricos en euros (las etiquetas PENDIENTE DE VALIDAR no cuentan como importe)");
  if(requested.some(x=>x.startsWith("costes con")) && !(/coste|costo|gasto|inversi[oó]n/.test(a) && euroAmount.test(a))) missing.push("costes con importes numéricos en euros (las etiquetas PENDIENTE DE VALIDAR no cuentan como importe)");
  if(requested.some(x=>x.startsWith("costes fijos")) && !(/(?:costes?|gastos?)\s+fijos[\s\S]{0,100}?(?:€\s*\d+(?:[.,]\d+)?|\d+(?:[.,]\d+)?\s*(?:€|eur|euros?))/i.test(a))) missing.push("costes fijos mensuales con importe numérico explícito");
  if(requested.some(x=>x.startsWith("punto de equilibrio")) && !(/(?:punto de equilibrio|break[-\s\u2010-\u2015]even)[\s\S]{0,500}?\d+(?:[.,]\d+)?\s*(?:cl[ií]nicas?|clientes?|unidades?)/i.test(a))) missing.push("punto de equilibrio expresado con número de clínicas/clientes o fórmula");
  if(requested.some(x=>x.startsWith("margen")) && !(/margen|rentabilidad|beneficio/.test(a) && (pct.test(a)||arithmetic.test(a)))) missing.push("margen con porcentaje numérico o fórmula aritmética con cifras (PENDIENTE DE VALIDAR no cuenta)");
  if(requested.some(x=>x.startsWith("decisión")) && !(/decisi[oó]n[\s\S]{0,120}?\b(go|test|no-go)\b/i.test(a))) missing.push("decisión GO / TEST / NO-GO expresamente etiquetada y razonada");
  return missing;
}

function requestedOpportunityFields(task) {
  const t=String(task||"").toLowerCase();
  const fields=[];
  if(/problema|dolor|necesidad/.test(t)) fields.push("problema o necesidad del cliente");
  if(/cliente|p[uú]blico objetivo|segmento/.test(t)) fields.push("cliente objetivo");
  if(/oportunidad|demanda|mercado/.test(t)) fields.push("oportunidad o demanda");
  if(/evidencia|fuente|validaci[oó]n|validar/.test(t)) fields.push("evidencias y validaciones necesarias");
  return fields;
}
function validateOpportunityAnswer(task, answer) {
  const requested=requestedOpportunityFields(task);
  if(!requested.length) return [];
  const a=String(answer||"").toLowerCase();
  const unknown=/(pendiente|desconocido|no disponible|no verificable|requiere validaci[oó]n|no se dispone)/i;
  const missing=[];
  if(requested.some(x=>x.startsWith("problema")) && !(/problema|dolor|necesidad/.test(a))) missing.push("problema o necesidad del cliente");
  if(requested.some(x=>x.startsWith("cliente")) && !(/cliente|p[uú]blico objetivo|segmento/.test(a))) missing.push("cliente objetivo");
  if(requested.some(x=>x.startsWith("oportunidad")) && !(/oportunidad|demanda|mercado/.test(a))) missing.push("oportunidad o demanda");
  if(requested.some(x=>x.startsWith("evidencias")) && !(/evidencia|fuente|validaci[oó]n|validar/.test(a) || unknown.test(a))) missing.push("evidencias y validaciones necesarias");
  return missing;
}
function validateTaskAlignment(task, answer) {
  const t=String(task||"").toLowerCase();
  const a=String(answer||"").toLowerCase();
  const missing=[];
  const rules=[
    {when:/llamadas?\s+(?:perdidas?|no\s+atendidas?)/,has:/llamadas?\s+(?:perdidas?|no\s+atendidas?)|llamadas?\s+sin\s+responder/,label:"la respuesta debe abordar expresamente las llamadas perdidas/no atendidas"},
    {when:/solicitudes?\s+de\s+cita/,has:/solicitudes?\s+de\s+cita|citas?|agenda/,label:"la respuesta debe abordar las solicitudes de cita o la agenda"},
    {when:/cl[ií]nicas?\s+dentales?/,has:/cl[ií]nicas?\s+dentales?|consultorios?\s+odontol[oó]gicos?/,label:"la respuesta debe mantenerse centrada en clínicas dentales"},
    {when:/automatizaci[oó]n|automatizar/,has:/automatiz|autom[aá]tic/,label:"la respuesta debe abordar la automatización solicitada"}
  ];
  for(const rule of rules) if(rule.when.test(t)&&!rule.has.test(a)) missing.push(rule.label);
  return missing;
}
function validateAnswerCompleteness(answer) {
  const value=String(answer||"").trim();
  if(!value) return ["respuesta vacía"];
  const tail=value.slice(-180).trim();
  if(/[–—,:;]$/.test(tail) || /\b(?:y|o|de|para|con|en|que|el|la|un|una|los|las)\s*$/i.test(tail)) return ["respuesta aparentemente truncada: termina en una frase o lista sin cerrar"];
  return [];
}
function validateAgentAnswer(task, agent, answer) {
  const missing=agent==="money-growth"?validateMoneyAnswer(task,answer):agent==="opportunity-hunter"?validateOpportunityAnswer(task,answer):[];
  return [...missing,...validateTaskAlignment(task,answer),...validateAnswerCompleteness(answer)];
}

function firstEuroAmount(text, patterns) {
  const source=String(text||"");
  for(const pattern of patterns) {
    const m=source.match(pattern);
    if(m) {
      let raw=String(m[1]||m[2]||"").replace(/\s/g,"");
      const comma=raw.lastIndexOf(","), dot=raw.lastIndexOf(".");
      if(comma>=0&&dot>=0) {
        raw=comma>dot?raw.replace(/\./g,"").replace(",","."):raw.replace(/,/g,"");
      } else if(comma>=0) {
        const decimals=raw.length-comma-1;
        raw=decimals===3&&!/^0,/.test(raw)?raw.replace(/,/g,""):raw.replace(",",".");
      } else if(dot>=0) {
        const decimals=raw.length-dot-1;
        if(decimals===3&&!/^0\./.test(raw)) raw=raw.replace(/\./g,"");
      }
      const value=Number(raw);
      if(Number.isFinite(value)&&value>=0) return value;
    }
  }
  return null;
}
function extractFinancialScenario(source) {
  const price=firstEuroAmount(source,[
    /precio\s+(?:mensual|piloto)[\s\S]{0,220}?(?:€\s*([\d.,\s\u00A0\u202F]+)|([\d.,\s\u00A0\u202F]+)\s*€)/i,
    /precio\s+medio(?:\s+esperado)?\s+por\s+cl[ií]nica[\s\S]{0,220}?(?:€\s*([\d.,\s\u00A0\u202F]+)|([\d.,\s\u00A0\u202F]+)\s*€)/i,
    /(?:suscripci[oó]n|tarifa)[\s\S]{0,180}?(?:€\s*([\d.,\s\u00A0\u202F]+)|([\d.,\s\u00A0\u202F]+)\s*€)/i
  ]);
  const direct=firstEuroAmount(source,[
    /coste\s+directo(?:\s+variable)?(?:\s+total)?[\s\S]{0,240}?(?:€\s*([\d.,\s\u00A0\u202F]+)|([\d.,\s\u00A0\u202F]+)\s*€)/i,
    /coste\s+variable\s+(?:directo\s+)?(?:total\s+)?(?:por\s+cl[ií]nica)?[\s\S]{0,220}?(?:€\s*([\d.,\s\u00A0\u202F]+)|([\d.,\s\u00A0\u202F]+)\s*€)/i,
    /coste\s+variable\s+total[\s\S]{0,220}?(?:€\s*([\d.,\s\u00A0\u202F]+)|([\d.,\s\u00A0\u202F]+)\s*€)/i,
    /coste\s+directo\s+por\s+cl[ií]nica[\s\S]{0,220}?(?:€\s*([\d.,\s\u00A0\u202F]+)|([\d.,\s\u00A0\u202F]+)\s*€)/i,
    /total\s+cogs[\s\S]{0,180}?(?:€\s*([\d.,\s\u00A0\u202F]+)|([\d.,\s\u00A0\u202F]+)\s*€)/i
  ]);
  const fixed=firstEuroAmount(source,[
    /total\s+costes?\s+fijos[\s\S]{0,220}?(?:€\s*([\d.,\s\u00A0\u202F]+)|([\d.,\s\u00A0\u202F]+)\s*€)/i,
    /total\s+opex\s+fijo(?:\/mes)?[\s\S]{0,220}?(?:€\s*([\d.,\s\u00A0\u00A0\u202F]+)|([\d.,\s\u00A0\u202F]+)\s*€)/i,
    /opex\s+fijo\/mes[\s\S]{0,180}?(?:€\s*([\d.,\s\u00A0\u202F]+)|([\d.,\s\u00A0\u202F]+)\s*€)/i,
    /costes?\s+fijos\s+(?:totales?\s+)?mensuales?[\s\S]{0,220}?(?:€\s*([\d.,\s\u00A0\u202F]+)|([\d.,\s\u00A0\u202F]+)\s*€)/i,
    /gastos?\s+fijos\s+(?:totales?\s+)?mensuales?[\s\S]{0,220}?(?:€\s*([\d.,\s\u00A0\u202F]+)|([\d.,\s\u00A0\u202F]+)\s*€)/i
  ]);
  return {price,direct,fixed};
}
function buildFinancialSupplement(task, results) {
  const t=String(task||"").toLowerCase();
  const wantsFinance=/precio|precios|tarifa|coste|costes|costo|costos|gastos|margen|rentabilidad|beneficio|punto de equilibrio|break[- ]even/.test(t);
  if(!wantsFinance) return "";
  const money=results.find(r=>r.agent==="money-growth"&&r.ok);
  if(!money) return "";
  const source=String(money.answer||"");
  const parts=source.split(/RESPUESTA INICIAL:/i);
  let model=extractFinancialScenario(parts[0]);
  const complete=m=>m.price!==null&&m.direct!==null&&m.fixed!==null&&m.price>0&&m.direct>=0&&m.direct<m.price&&m.fixed>=0;
  let scenarioLabel="respuesta revisada";
  if(!complete(model)&&parts.length>1) {
    const initial=extractFinancialScenario(parts.slice(1).join("\n"));
    if(complete(initial)) { model=initial; scenarioLabel="respuesta inicial completa, al faltar campos en la revisión"; }
  }
  const {price,direct,fixed}=model;
  // Currency values outside EUR are intentionally not converted or treated as euros.
  if(price===null||direct===null||price<=0||direct<0||direct>=price) return "";
  const margin=(price-direct)/price*100;
  const lines=[
    "COMPLEMENTO DE SÍNTESIS — MODELO FINANCIERO EXTRAÍDO DEL ESPECIALISTA",
    "Se utiliza un único escenario coherente de Money & Growth ("+scenarioLabel+"). Todas las cifras son HIPÓTESIS ILUSTRATIVAS, no datos verificados.",
    "Precio piloto: €"+price+" por clínica/mes",
    "Coste directo total = €"+direct+" por clínica/mes",
    "Margen bruto ≈ "+margin.toFixed(1)+" % (fórmula: (precio - coste directo) / precio × 100)",
    "Los costes fijos no se incluyen en el margen bruto."
  ];
  if(fixed!==null) {
    lines.push("Costes fijos mensuales: €"+fixed);
    const breakEven=Math.ceil(fixed/(price-direct));
    lines.push("Punto de equilibrio: "+breakEven+" clínicas (fórmula: costes fijos / (precio - coste directo)).");
  } else if(/costes?\s+fijos|gastos?\s+fijos|punto de equilibrio|break[- ]even/.test(t)) {
    lines.push("Costes fijos mensuales: PENDIENTE DE VALIDAR; no se ha podido extraer un importe en euros del especialista.");
    lines.push("Punto de equilibrio: PENDIENTE DE VALIDAR; depende de los costes fijos mensuales.");
  }
  if(/decisi[oó]n|go\s*\/\s*test|no-go/.test(t)) {
    const decision=source.match(/decisi[oó]n\s*:\s*(GO|TEST|NO-GO)(?:\s*[—-]\s*([^\n]+))?/i);
    const requested=/no-go/.test(t)?"NO-GO":/decisi[oó]n\s*:\s*go\b/i.test(t)?"GO":"TEST";
    lines.push("Decisión: "+(decision?.[1]||requested)+" — "+(decision?.[2]||"realizar un piloto controlado y validar las hipótesis antes de escalar."));
    lines.push("Validaciones pendientes: porcentaje real de llamadas perdidas; valor medio de una cita; disposición a pagar; coste operativo y de telecomunicaciones; integración con la agenda y protección de datos.");
  }
  return lines.join("\n");
}

function validateFinancialConsistency(task,answer) {
  const t=String(task||"").toLowerCase();
  const asksPrice=/precio|precios|tarifa|tarifas|pricing|cu[aá]nto cobrar/.test(t);
  const asksDirectCost=/coste directo|coste variable|coste por cl[ií]nica|coste unitario|coste mensual por cl[ií]nica|costos? directos?|costos? variables?/.test(t);
  const asksMargin=/margen|rentabilidad|beneficio/.test(t);
  const asksFixed=/costes?\s+fijos|gastos?\s+fijos|fixed costs/.test(t);
  const asksBreakEven=/punto de equilibrio|break[- ]even|umbral de rentabilidad/.test(t);
  if(!(asksPrice||asksDirectCost||asksMargin||asksFixed||asksBreakEven)) return [];
  const marker="COMPLEMENTO DE SÍNTESIS";
  const index=String(answer||"").indexOf(marker);
  const section=index<0?String(answer||""):String(answer||"").slice(index);
  const priceMatch=section.match(/precio piloto[\s\S]{0,100}?€\s*([\d.,]+)/i);
  const costMatch=section.match(/coste directo total[\s\S]{0,260}?=\s*\*{0,2}€\s*([\d.,]+)/i);
  const marginMatch=section.match(/margen bruto[\s\S]{0,260}?≈\s*\*{0,2}([\d.,]+)\s*%/i);
  const fixedMatch=section.match(/(?:costes?|gastos?)\s+fijos(?:\s+mensuales?)?[\s\S]{0,100}?(?:=\s*)?€\s*([\d.,]+)/i);
  const breakEvenMatch=section.match(/punto de equilibrio[\s\S]{0,500}?(\d+(?:[.,]\d+)?)\s*cl[ií]nicas?/i);
  const missing=[];
  if((asksPrice||asksMargin||asksBreakEven)&&!priceMatch) missing.push("el modelo consolidado debe indicar el precio piloto con importe explícito");
  if((asksDirectCost||asksMargin||asksBreakEven)&&!costMatch) missing.push("el modelo consolidado debe indicar el coste directo total con importe explícito");
  if(asksMargin&&!marginMatch) missing.push("el modelo consolidado debe mostrar el margen bruto porcentual");
  if(asksFixed&&!fixedMatch) missing.push("el modelo consolidado debe indicar los costes fijos mensuales con un importe explícito");
  if(asksBreakEven&&!breakEvenMatch) missing.push("el modelo consolidado debe expresar el punto de equilibrio en número de clínicas");
  if(missing.length) return missing;
  const num=s=>{
    const raw=String(s).replace(/\s/g,"");
    if(raw.includes(",")&&raw.includes(".")) return Number(raw.replace(/\./g,"").replace(",","."));
    if(raw.includes(",")) return Number(raw.replace(",","."));
    return Number(raw);
  }; 
  if(priceMatch&&costMatch&&marginMatch) {
    const price=num(priceMatch[1]), cost=num(costMatch[1]), margin=num(marginMatch[1]);
    if(!Number.isFinite(price)||!Number.isFinite(cost)||!Number.isFinite(margin)||price<=0) return ["no se pudieron interpretar las cifras del complemento financiero"];
    const expected=(price-cost)/price*100;
    if(Math.abs(expected-margin)>2) missing.push("el porcentaje de margen no coincide con el precio y el coste directo del modelo financiero");
  }
  if(asksBreakEven&&fixedMatch&&breakEvenMatch&&priceMatch&&costMatch) {
    const fixed=num(fixedMatch[1]), price=num(priceMatch[1]), cost=num(costMatch[1]), clinics=num(breakEvenMatch[1]);
    if(!Number.isFinite(fixed)||!Number.isFinite(price)||!Number.isFinite(cost)||!Number.isFinite(clinics)||price<=cost) missing.push("no se pudieron interpretar los costes fijos, precio, coste directo o punto de equilibrio");
    else {
      const expectedClinics=fixed/(price-cost);
      if(Math.abs(expectedClinics-clinics)>1) missing.push("el punto de equilibrio no coincide con costes fijos / (precio - coste directo)");
    }
  }
  return missing;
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
    taskRunId=await createTaskRun(task);
    if(!taskRunId) throw new Error("No se pudo registrar la ejecución en la memoria persistente; se cancela para no perder trazabilidad.");
    const explicitlyRequested=explicitlyRequestedAgents(task);
    const plan=explicitlyRequested.length
      ? {agents:explicitlyRequested,reason:"Delegación directa a los especialistas nombrados expresamente en la misión."}
      : parsePlan((await ask(ROLES.suprema+" Eres también la directora de un equipo multiagente. Debes delegar trabajo real a especialistas.", 
          'Analiza la misión y elige de 1 a 2 especialistas que aporten trabajo sustancial. Devuelve ÚNICAMENTE JSON válido con esta forma: {"agents":["opportunity-hunter","money-growth"],"reason":"motivo breve"}. IDs permitidos: '+SPECIALISTS.join(", ")+'. No incluyas suprema. Misión: '+task,
          memoryContext,500)).answer,task);
    const results=[];
    // Sequential specialist calls avoid concurrent bursts against free-provider RPM/TPM quotas.
    for(const agent of plan.agents) {
      const specialistScope=agent==="opportunity-hunter" && plan.agents.includes("money-growth")
        ? "\nALCANCE EXCLUSIVO: Money & Growth es el único responsable del modelo financiero de esta misión. No propongas precios, tarifas, costes, márgenes, punto de equilibrio ni cifras financieras; céntrate en cliente, problema, oportunidad, evidencias y validaciones."
        : agent==="money-growth"
          ? "\nRESPONSABILIDAD FINANCIERA: entrega un único escenario financiero coherente. Separa precio mensual por clínica, coste variable directo por clínica, costes fijos mensuales, margen bruto y punto de equilibrio. Incluye fórmulas y supuestos. No presentes cifras como hechos verificados ni mezcles costes fijos con margen bruto."
          : "";
      const delegated="MISIÓN DELEGADA POR SUPREMA. Objetivo principal: "+task+"\nTu responsabilidad: aporta tu análisis especializado, concreto y accionable. Cumple todos los entregables expresamente solicitados para tu especialidad y utiliza encabezados separados para cada uno. Si se solicitan precios, costes o márgenes, proporciona estimaciones numéricas conservadoras etiquetadas HIPÓTESIS ILUSTRATIVA, con supuestos y fórmula; nunca las presentes como hechos verificados. Usa PENDIENTE DE VALIDAR solo cuando sea imposible construir una estimación responsable; en ese caso el control de calidad dejará la misión PARCIAL. Para precios, costes y márgenes, muestra importes, fórmulas y supuestos; si no hay base fiable, indícalo expresamente. Termina con una lista de entregables completados y pendientes. REGLA DE EVIDENCIA: no inventes empresas, clientes, entrevistas, registros, métricas, volúmenes, infraestructuras, presupuestos, fuentes ni hechos locales. Separa HECHOS aportados, HIPÓTESIS y VALIDACIONES PENDIENTES."+specialistScope;
      try {
        let result=await executeAgent(agent,delegated);
        let missing=validateAgentAnswer(task,agent,result.answer);
        if(missing.length) {
          const retryTask=delegated+"\n\nREVISIÓN OBLIGATORIA: tu primera respuesta no cubrió de forma comprobable estos puntos: "+missing.join("; ")+". Completa únicamente los puntos que faltan, con cifras marcadas como hipótesis cuando no estén verificadas, o declara qué dato concreto no se conoce. No omitas los apartados solicitados.";
          try {
            const retry=await executeAgent(agent,retryTask);
            const retryMissing=validateAgentAnswer(task,agent,retry.answer);
            if(retry.answer) result={...retry,answer:"RESPUESTA REVISADA TRAS CONTROL DE COBERTURA:\n"+retry.answer+"\n\nRESPUESTA INICIAL:\n"+result.answer};
            missing=retryMissing;
          } catch(retryError) {
            result={...result,retry_error:retryError?.message||"Falló el reintento de cobertura."};
          }
        }
        results.push({...result,deliverables_missing:missing});
      } catch(error) { results.push({ok:false,agent,error:error?.message||"Error desconocido",deliverables_missing:[]}); }
    }
    const successful=results.filter(r=>r.ok);
    if(!successful.length) throw new Error("Todos los especialistas fallaron: "+results.map(r=>r.agent+": "+r.error).join(" | "));
    let missingDeliverables=results.flatMap(r=>(r.deliverables_missing||[]).map(item=>r.agent+": "+item));
    const failures=results.filter(r=>!r.ok).map(r=>r.agent+": "+r.error).join("\n");
    const synthesisInput=successful.map(r=>"ESPECIALISTA "+r.agent+" ("+r.provider+"/"+r.model+"):\n"+String(r.answer||"").slice(0,2600)).join("\n\n---\n\n");
    const synthesisSystem=ROLES.suprema+" Eres la directora de Nexora IA y sintetizas el trabajo realmente recibido. REGLAS DE VERACIDAD: (1) Los datos explícitos de la misión son hechos aportados por el usuario. (2) Las respuestas de especialistas son análisis generados, no pruebas externas: no las conviertas en hechos verificados. (3) No inventes clientes, personas, empresas, entrevistas, métricas, presupuestos, fuentes, enlaces, acciones realizadas ni resultados. (4) No afirmes que has navegado, consultado registros, contactado a nadie, publicado contenido o ejecutado acciones externas salvo que exista una herramienta y un resultado verificable que lo demuestre. (5) No inventes nombres de modelos, plataformas, registros internos ni fuentes. (6) Separa claramente HECHOS APORTADOS, ANÁLISIS / HIPÓTESIS y VALIDACIONES PENDIENTES. (7) Distingue recomendaciones y planes de tareas ya ejecutadas. (8) No omitas precios, costes, márgenes ni decisión GO/TEST/NO-GO si aparecen en la respuesta de Money & Growth. (9) Si se delegó Money & Growth, ese agente es la única fuente de hipótesis financieras: no mezcles ni repitas precios o costes propuestos por otros especialistas; si hay discrepancias, indícalas y no las presentes como un modelo único. (10) Si la misión pide decisión, incluye un apartado con la etiqueta exacta 'Decisión: GO', 'Decisión: TEST' o 'Decisión: NO-GO' y una razón. (11) Si pide un modelo financiero, incluye una única sección con precio piloto, coste directo total, margen bruto y fórmula; separa costes fijos y explica si están excluidos del margen bruto. (12) Si se piden costes fijos o punto de equilibrio, incluye el importe mensual de costes fijos y el número de clínicas de equilibrio, con la fórmula costes fijos / (precio - coste directo). Responde a la misión original de forma concreta y conserva los entregables específicos.";
    const synthesisTask="INSTRUCCIÓN DE BREVEDAD: redacta una síntesis ejecutiva de máximo 550 palabras, sin tablas extensas ni repetir el informe de los especialistas. Incluye una sola sección financiera con precio, coste directo, margen calculado, costes fijos y punto de equilibrio si se solicitan. Usa exactamente las etiquetas requeridas por el control de calidad y termina con 'Decisión: TEST' (o la decisión que corresponda) y sus validaciones pendientes.\nMISIÓN ORIGINAL:\n"+task+"\n\nPLAN DE DELEGACIÓN:\n"+plan.reason+"\n\nRESULTADOS COMPLETOS DE LOS ESPECIALISTAS (no son pruebas externas):\n"+synthesisInput+(failures?"\n\nESPECIALISTAS QUE FALLARON:\n"+failures:"");
    let final={answer:"",provider:"deterministic-fallback",model:"local-qa"};
    let answer="";
    let synthesisProviderError=null;
    try {
      final=await ask(synthesisSystem,synthesisTask,memoryContext,1100);
      answer=String(final.answer||"");
      if(!answer.trim()) throw new Error("SUPREMA devolvió una síntesis vacía.");
    } catch(error) {
      synthesisProviderError=error?.message||"Falló el proveedor de síntesis.";
      const market=results.find(r=>r.agent==="opportunity-hunter"&&r.ok);
      answer="# SUPREMA — Síntesis de contingencia\n\nLa síntesis automática no estuvo disponible. Se conserva el trabajo real de los especialistas sin presentarlo como evidencia externa.\n\n## Problema y cliente objetivo\n"+(market?String(market.answer||"").slice(0,5000):"Pendiente de análisis.")+"\n\n## Modelo financiero\nSe incorpora el bloque financiero estructurado de Money & Growth cuando sus importes en euros pueden extraerse y comprobarse.\n\n## Estado de la evidencia\nNo se han verificado fuentes externas en esta ejecución. Las cifras y descripciones de mercado son hipótesis pendientes de validar.";
    }
    const financialSupplement=buildFinancialSupplement(task,results);
    if(financialSupplement) {
      answer+="\n\n"+financialSupplement;
      const completeFinancial=/Precio piloto: €\d+[\s\S]*Coste directo total = €\d+[\s\S]*Margen bruto ≈ [\d.,]+ %[\s\S]*Costes fijos mensuales: €\d+[\s\S]*Punto de equilibrio: \d+ clínicas/i.test(financialSupplement);
      if(completeFinancial) missingDeliverables=missingDeliverables.filter(item=>!/^money-growth:/i.test(item));
    }
    if(synthesisProviderError) answer+="\n\nSÍNTESIS DE CONTINGENCIA — motivo: "+synthesisProviderError;
    // Validate SUPREMA's synthesis; if it omits required sections, give it one bounded repair attempt.
    let synthesisMissing=[...validateMoneyAnswer(task,answer),...validateOpportunityAnswer(task,answer),...validateTaskAlignment(task,answer),...validateFinancialConsistency(task,answer),...validateAnswerCompleteness(answer)];
    if(synthesisProviderError) synthesisMissing.push("SUPREMA no pudo generar la síntesis automática; la contingencia determinista requiere recuperación para certificarse.");
    let synthesisRetryUsed=false, synthesisRetryError=null;
    if(synthesisMissing.length) {
      synthesisRetryUsed=true;
      try {
        const repairSystem="Eres SUPREMA. Completa únicamente los entregables que faltan. Usa los datos de Money & Growth como única fuente de hipótesis financieras si está delegado; no uses cifras de Opportunity Hunter para el modelo financiero. No inventes cifras ni evidencias. Si un dato no existe, decláralo pendiente. Si hay una decisión solicitada, escribe una línea explícita 'Decisión: GO', 'Decisión: TEST' o 'Decisión: NO-GO' seguida de su justificación. Si hay modelo financiero, escribe en una sola sección y con estas etiquetas: 'Precio piloto: €X por clínica/mes'; 'Coste directo total = €Y por clínica/mes'; 'Margen bruto ≈ Z % (fórmula: (precio - coste directo) / precio × 100)'; añade 'Costes fijos mensuales: €Z' y 'Punto de equilibrio: N clínicas (fórmula: costes fijos / (precio - coste directo))' cuando la misión lo solicite, e indica que los costes fijos no se incluyen en el margen bruto.";
        const repairTask="COMPLEMENTA LA SÍNTESIS EXISTENTE; no la reescribas. Campos que faltan: "+synthesisMissing.join("; ")+".\nMISIÓN: "+task.slice(0,1200)+"\nDATOS DE LOS ESPECIALISTAS:\n"+synthesisInput.slice(0,3500)+"\nREGLAS: usa un solo modelo financiero coherente y solo las cifras de Money & Growth; si existen discrepancias con otro especialista, no las mezcles. Devuelve exactamente las etiquetas 'Precio piloto: €X por clínica/mes', 'Coste directo total = €Y por clínica/mes', 'Margen bruto ≈ Z %' y su fórmula; añade 'Costes fijos mensuales: €Z' y 'Punto de equilibrio: N clínicas' con fórmula si se solicitan. Incluye la línea 'Decisión: GO/TEST/NO-GO — razón'. Si no puedes respaldar un dato ni como hipótesis, marca ese campo PENDIENTE DE VALIDAR.";
        const repaired=await ask(repairSystem,repairTask,memoryContext,900);
        if(repaired.answer) { answer+="\n\nCOMPLEMENTO DE SÍNTESIS — REINTENTO DE SUPREMA\nEsta sección prevalece y sustituye cualquier cifra financiera contradictoria indicada anteriormente.\n"+String(repaired.answer); synthesisProviderError=null; }
      } catch(retryError) {
        synthesisRetryError=retryError?.message||"Falló el reintento de síntesis.";
      }
      synthesisMissing=[...validateMoneyAnswer(task,answer),...validateOpportunityAnswer(task,answer),...validateTaskAlignment(task,answer),...validateFinancialConsistency(task,answer),...validateAnswerCompleteness(answer)];
      if(synthesisProviderError) synthesisMissing.push("SUPREMA no pudo recuperar la síntesis automática; la misión no puede certificarse como COMPLETED.");
    }
    const synthesisMissingLabels=synthesisMissing.map(x=>"SUPREMA: "+x);
    const allMissing=[...new Set([...missingDeliverables,...synthesisMissingLabels])];
    if(allMissing.length) answer+="\n\nENTREGABLES NO COMPLETADOS — CONTROL DE CALIDAD\n"+allMissing.map(x=>"- "+x).join("\n")+"\nLa misión queda PARCIAL; no debe considerarse completada.";
    if(synthesisRetryError) answer+="\n\nERROR EN REINTENTO DE SÍNTESIS\n"+synthesisRetryError;
    if(failures) answer+="\n\nESPECIALISTAS CON ERROR\n"+failures+"\nLa misión queda PARCIAL; no debe considerarse completada.";
    const persistenceMissing=[];
    if(!memoryRead) persistenceMissing.push("SUPREMA: no pudo leer la memoria antes de ejecutar la misión");
    for(const r of results) {
      if(r.ok && !r.memory_read) persistenceMissing.push(r.agent+": no pudo leer su memoria");
      if(r.ok && !r.memory_saved) persistenceMissing.push(r.agent+": no pudo guardar su registro de interacción");
    }
    const preWriteStatus=allMissing.length||failures||persistenceMissing.length?"partial":"completed";
    let memorySaved=false;
    try { await writeMemory("suprema","orchestration","Misión: "+task.slice(0,1000)+"\nAgentes: "+plan.agents.join(", ")+"\nEstado: "+preWriteStatus+"\nEntregables pendientes: "+missingDeliverables.join("; ")+"\nSíntesis: "+answer.slice(0,1500),{delegated:plan.agents,provider:final.provider,status:preWriteStatus}); memorySaved=true; } catch(e) {}
    if(!memorySaved) persistenceMissing.push("SUPREMA: no pudo guardar el registro de orquestación");
    const finalMissing=[...new Set([...allMissing,...persistenceMissing])];
    if(persistenceMissing.length) answer+="\n\nPERSISTENCIA NO CERTIFICADA — CONTROL DE CALIDAD\n"+persistenceMissing.map(x=>"- "+x).join("\n")+"\nLa misión queda PARCIAL porque la lectura o el guardado de memoria no se ha podido confirmar.";
    const status=finalMissing.length||failures?"partial":"completed";
    await finishTaskRun(taskRunId,{status,agents:results.map(r=>({agent:r.agent,ok:r.ok,provider:r.provider,model:r.model,answer:r.answer,error:r.error,deliverables_missing:r.deliverables_missing,memory_read:r.memory_read,memory_saved:r.memory_saved})),answer,provider:final.provider,model:final.model});
    return res.status(200).json({ok:status==="completed",status:status.toUpperCase(),task_run_id:taskRunId,agent:"suprema",answer,provider:final.provider,model:final.model,delegation:{reason:plan.reason,agents:results.map(r=>({agent:r.agent,ok:r.ok,provider:r.provider,model:r.model,error:r.error,memory_read:r.memory_read,memory_saved:r.memory_saved,deliverables_missing:r.deliverables_missing,answer:r.answer}))},missing_deliverables:finalMissing,synthesis_retry_used:synthesisRetryUsed,synthesis_retry_error:synthesisRetryError,memory_read:memoryRead,memory_saved:memorySaved});
  } catch(e) {
    let taskLogError=null;
    try { await finishTaskRun(taskRunId,{status:"failed",error:e.message}); } catch(logError) { taskLogError=logError.message||"No se pudo guardar el estado fallido."; }
    return res.status(503).json({ok:false,status:"FAILED",task_run_id:taskRunId,error:e.message,task_log_error:taskLogError,agent:"suprema",memory_read:memoryRead});
  }
}
