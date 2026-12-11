import { requireSession, requireSameOrigin } from "../lib/auth.js";
import { consumeApiLimit } from "../lib/memory.js";

export const config = { maxDuration: 30 };

// Conversación privada de SUPREMA: un solo modelo gratuito, sin fallback de pago.
const FREE_MODEL = "nvidia/nemotron-3.5-lightning:free";
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, private");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Método no permitido." });
  }
  if (!requireSameOrigin(req, res)) return;
  if (!requireSession(req, res)) return;

  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return res.status(503).json({ ok: false, error: "El canal gratuito de conversación no está configurado." });

  const language = String(req.body?.language || "es-ES");
  const languageNames = { "es-ES": "español de España", "ca-ES": "catalán", "en-US": "inglés", "fr-FR": "francés" };
  if (!Object.hasOwn(languageNames, language)) return res.status(400).json({ ok: false, error: "Idioma no compatible." });

  const messages = req.body?.messages;
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > 8) {
    return res.status(400).json({ ok: false, error: "Conversación no válida." });
  }
  const clean = messages.map(item => {
    const role = item?.role === "assistant" ? "assistant" : item?.role === "user" ? "user" : "";
    const content = typeof item?.content === "string" ? item.content.trim().slice(0, 900) : "";
    return role && content ? { role, content } : null;
  });
  if (clean.some(item => !item) || clean.at(-1)?.role !== "user") {
    return res.status(400).json({ ok: false, error: "Envía un mensaje válido." });
  }

  try {
    const visitorLimit = await consumeApiLimit(req, "suprema-private-voice", 30, 24 * 60 * 60);
    if (!visitorLimit.allowed) {
      res.setHeader("Retry-After", String(visitorLimit.retryAfter));
      return res.status(429).json({ ok: false, error: "Has alcanzado el límite gratuito diario de conversación. Vuelve mañana." });
    }

    const system = [
      `Eres SUPREMA, directora y coordinadora privada de Nexora IA. Responde exclusivamente en ${languageNames[language]}.`,
      "Esta ruta es conversación directa por voz o texto, no ejecución de misiones. Mantén un diálogo natural, claro, breve y útil; una pregunta cada vez cuando necesites aclarar algo.",
      "No afirmes que has ejecutado misiones, coordinado agentes, consultado sistemas, actualizado archivos o realizado acciones externas. No tienes herramientas en esta conversación.",
      "Cuando el usuario quiera ejecutar una misión real, explícale que debe utilizar el botón «Ejecutar misión» del Centro de misiones; esa acción está separada y requiere autorización explícita de posible consumo.",
      "No solicites ni reveles contraseñas, tokens, claves, datos de pacientes ni información confidencial. No inventes datos ni resultados.",
      "Responde normalmente en 1 a 4 frases. Prioriza contestar directamente antes que dar explicaciones largas."
    ].join(" ");

    const response = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://agencia-ia-agent-0.vercel.app",
        "X-Title": "Nexora SUPREMA Private Voice"
      },
      body: JSON.stringify({
        model: FREE_MODEL,
        messages: [{ role: "system", content: system }, ...clean.slice(-6)],
        temperature: 0.4,
        max_tokens: 450,
        reasoning: { enabled: false },
        stream: false
      }),
      signal: AbortSignal.timeout(22000)
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const status = response.status === 429 ? 429 : 503;
      if (status === 429) res.setHeader("Retry-After", response.headers.get("retry-after") || "60");
      console.warn("SUPREMA private voice provider response", { status: response.status, model: FREE_MODEL });
      return res.status(status).json({
        ok: false,
        error: status === 429
          ? "El proveedor gratuito está temporalmente limitado. No se ha utilizado un modelo de pago."
          : `La conversación gratuita no está disponible ahora (HTTP ${response.status}). No se ha utilizado un modelo de pago.`
      });
    }
    const answer = String(payload.choices?.[0]?.message?.content || "").trim().slice(0, 2200);
    if (!answer) return res.status(503).json({ ok: false, error: "El modelo gratuito no ha devuelto una respuesta." });
    return res.status(200).json({ ok: true, answer, model: FREE_MODEL, free_only: true });
  } catch {
    return res.status(503).json({ ok: false, error: "No se pudo conectar con el proveedor gratuito. No hay alternativa de pago activada." });
  }
}
