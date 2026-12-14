// One-shot, minimal OpenRouter inference smoke test for Nexora certification Preview.
// POST only. Exact free model, tiny prompt, max 16 output tokens. Never returns secrets.
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, private");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ ok: false, error: "Method not allowed" }); }
  if (process.env.VERCEL_ENV !== "preview" ||
      process.env.VERCEL_GIT_COMMIT_REF !== "nexora/recepcionista-clinicas-piloto-2026-12") {
    return res.status(404).json({ ok: false });
  }
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return res.status(503).json({ ok: false, error: "OpenRouter key not configured" });

  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + key,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://nexora-ia-web.vercel.app",
        "X-Title": "Nexora model certification"
      },
      body: JSON.stringify({
        model: "nvidia/nemotron-3.5-lightning:free",
        messages: [{ role: "user", content: "Responde únicamente: NEXORA_OK" }],
        max_tokens: 16,
        temperature: 0,
        stream: false
      }),
      signal: AbortSignal.timeout(20000)
    });
    const payload = await response.json().catch(() => ({}));
    const choice = payload.choices?.[0];
    const answer = choice?.message?.content;
    return res.status(200).json({
      ok: response.ok && typeof answer === "string" && answer.trim().length > 0,
      provider_http_status: response.status,
      model_requested: "nvidia/nemotron-3.5-lightning:free",
      model_returned: payload.model || null,
      response_received: typeof answer === "string" && answer.trim().length > 0,
      response_text: typeof answer === "string" ? answer.slice(0, 100) : null,
      finish_reason: choice?.finish_reason || null,
      usage: payload.usage || null,
      request_id: payload.id || null,
      error: response.ok ? (payload.error?.message || null) : (payload.error?.message || "Provider request failed")
    });
  } catch (error) {
    return res.status(200).json({
      ok: false,
      model_requested: "nvidia/nemotron-3.5-lightning:free",
      response_received: false,
      error: "request_timeout_or_network_error"
    });
  }
}
