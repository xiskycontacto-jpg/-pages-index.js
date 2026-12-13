import { consumeApiLimit } from "../lib/memory.js";
import { requireSameOrigin } from "../lib/auth.js";

export const config = { maxDuration: 30 };

// Strictly free model only. No paid fallback, no provider-policy fallback.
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
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return res.status(503).json({ ok: false, error: "La conversación IA gratuita no está configurada." });

  const requestedLanguage = String(req.body?.language || "es-ES");
  const languageNames = { "es-ES": "español de España", "ca-ES": "catalán", "en-US": "inglés", "fr-FR": "francés" };
  if (!Object.hasOwn(languageNames, requestedLanguage)) return res.status(400).json({ ok: false, error: "Idioma no compatible." });

  const messages = req.body?.messages;
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > 8) {
    return res.status(400).json({ ok: false, error: "Conversación no válida." });
  }
  const clean = messages.map((item) => {
    const role = item?.role === "assistant" ? "assistant" : item?.role === "user" ? "user" : "";
    const content = typeof item?.content === "string" ? item.content.trim().slice(0, 900) : "";
    return role && content ? { role, content } : null;
  });
  if (clean.some((item) => !item) || clean.at(-1)?.role !== "user") {
    return res.status(400).json({ ok: false, error: "Envía un mensaje de texto válido." });
  }

  try {
    // Limits are deliberately conservative. Only a one-way IP hash is retained by this limiter;
    // conversation text is never written to Nexora storage.
    const visitorLimit = await consumeApiLimit(req, "nexora-conversa-free", 15, 24 * 60 * 60);
    if (!visitorLimit.allowed) {
      res.setHeader("Retry-After", String(visitorLimit.retryAfter));
      return res.status(429).json({ ok: false, error: "Has alcanzado el límite gratuito diario de esta demo. Vuelve mañana." });
    }
    const globalReq = { headers: { "x-forwarded-for": "nexora-conversa-free-global" } };
    const globalLimit = await consumeApiLimit(globalReq, "nexora-conversa-free-global", 60, 24 * 60 * 60);
    if (!globalLimit.allowed) {
      res.setHeader("Retry-After", String(globalLimit.retryAfter));
      return res.status(429).json({ ok: false, error: "La cuota gratuita diaria de la demo está completa. Vuelve mañana." });
    }

    const system = [
      `Eres Nexora Conversa, asistente de descubrimiento para negocios. Responde SIEMPRE exclusivamente en ${languageNames[requestedLanguage]}. No uses español con acento extranjero: el texto completo debe estar escrito en el idioma seleccionado.`,
      "Mantén una conversación breve, humana y útil. Haz una sola pregunta cada vez. Comprende primero el negocio, sus tareas repetitivas, problemas y objetivos. No fuerces un cuestionario si ya tienes contexto.",
      "No afirmes que Nexora ya integra agendas, WhatsApp, teléfono, CRM, pagos ni otros sistemas. No confirmes citas ni ejecutes acciones. No inventes clientes, resultados, precios ni capacidades.",
      "No des consejo médico, legal ni financiero personalizado. Si el usuario menciona una clínica, no solicites nombres, datos de pacientes, diagnósticos ni información de salud.",
      "No solicites contraseñas, claves, números de cuenta ni datos personales sensibles. Si recibes información sensible, indica que no debe compartirse y no la repitas.",
      "No afirmes que has guardado o enviado nada. No tienes herramientas ni acceso a sistemas externos. Explica que esta demo solo conversa y orienta.",
      "Responde normalmente en 1 a 4 frases y termina con una pregunta concreta cuando ayude a avanzar."
    ].join(" ");

    const response = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://nexora-ia-web.vercel.app",
        "X-Title": "Nexora Conversa Free"
      },
      body: JSON.stringify({
        model: FREE_MODEL,
        messages: [{ role: "system", content: system }, ...clean.slice(-6)],
        temperature: 0.4,
        max_tokens: 400,
        reasoning: { enabled: false },
        stream: false
      }),
      signal: AbortSignal.timeout(22000)
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      // The pinned model ID ends in :free. Never retry with another model or paid provider.
      const status = response.status === 429 ? 429 : 503;
      if (status === 429) res.setHeader("Retry-After", response.headers.get("retry-after") || "60");
      // Diagnostic code only: never expose provider response bodies, credentials, or user content.
      console.warn("Nexora Conversa free provider response", { status: response.status, model: FREE_MODEL });
      return res.status(status).json({
        ok: false,
        provider_status: response.status,
        error: status === 429
          ? "El proveedor gratuito está temporalmente limitado (HTTP 429). No se ha usado un modelo de pago."
          : `La IA gratuita no está disponible ahora (error del proveedor HTTP ${response.status}). No se ha usado un modelo de pago.`
      });
    }
    const answer = String(payload.choices?.[0]?.message?.content || "").trim().slice(0, 2200);
    if (!answer) return res.status(503).json({ ok: false, error: "La IA gratuita no ha devuelto una respuesta. Inténtalo más tarde." });
    return res.status(200).json({ ok: true, answer, model: FREE_MODEL, free_only: true });
  } catch (error) {
    return res.status(503).json({ ok: false, error: "No se pudo conectar con la IA gratuita. No hay alternativa de pago activada." });
  }
}
