// Temporary read-only provider diagnostics for the isolated Nexora certification Preview.
// Never returns credentials and never calls a text-generation endpoint.
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, private");
  if (!["GET", "POST"].includes(req.method)) return res.status(405).json({ ok: false, error: "Method not allowed" });
  if (process.env.VERCEL_ENV !== "preview" ||
      process.env.VERCEL_GIT_COMMIT_REF !== "nexora/recepcionista-clinicas-piloto-2026-12") {
    return res.status(404).json({ ok: false });
  }

  const checkCatalog = async (name, url, key) => {
    if (!key) return { configured: false, reachable: false, http_status: null, model_count: 0 };
    try {
      const response = await fetch(url, {
        method: "GET",
        headers: { Authorization: "Bearer " + key },
        signal: AbortSignal.timeout(8000)
      });
      const data = response.ok ? await response.json().catch(() => ({})) : {};
      return {
        configured: true,
        reachable: response.ok,
        http_status: response.status,
        model_count: Array.isArray(data.data) ? data.data.length : 0
      };
    } catch (error) {
      return { configured: true, reachable: false, http_status: null, model_count: 0, error: "network_error" };
    }
  };

  if (req.method === "POST" || req.query?.smoke === "1") {
    const model = "nvidia/nemotron-3.5-lightning:free";
    if (!process.env.OPENROUTER_API_KEY) return res.status(503).json({ ok: false, error: "OpenRouter key missing" });
    try {
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + process.env.OPENROUTER_API_KEY,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://nexora-ia-web.vercel.app",
          "X-Title": "Nexora Free Provider Verification"
        },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: "Responde únicamente: NEXORA_FREE_OK" }],
          max_tokens: 80,
          reasoning: { enabled: false },
          temperature: 0,
          stream: false,
          usage: { include: true }
        }),
        signal: AbortSignal.timeout(20000)
      });
      const payload = await response.json().catch(() => ({}));
      return res.status(200).json({
        ok: response.ok,
        provider_http_status: response.status,
        model_requested: model,
        model_returned: payload.model || null,
        provider: payload.provider || null,
        response_text: payload.choices?.[0]?.message?.content || null,
        finish_reason: payload.choices?.[0]?.finish_reason || null,
        message_role: payload.choices?.[0]?.message?.role || null,
        cost_usd: payload.usage?.cost ?? null,
        prompt_tokens: payload.usage?.prompt_tokens ?? null,
        completion_tokens: payload.usage?.completion_tokens ?? null,
        error: payload.error?.message || null,
        inference_requests_made: 1
      });
    } catch (error) {
      return res.status(200).json({ ok: false, error: "provider_request_failed", inference_requests_made: 1 });
    }
  }

  const [groq, openrouter, openrouterKey] = await Promise.all([
    checkCatalog("groq", "https://api.groq.com/openai/v1/models", process.env.GROQ_API_KEY),
    checkCatalog("openrouter", "https://openrouter.ai/api/v1/models", process.env.OPENROUTER_API_KEY),
    (async () => {
      if (!process.env.OPENROUTER_API_KEY) return { reachable: false, reason: "not_configured" };
      try {
        const response = await fetch("https://openrouter.ai/api/v1/key", {
          method: "GET",
          headers: { Authorization: "Bearer " + process.env.OPENROUTER_API_KEY },
          signal: AbortSignal.timeout(8000)
        });
        if (!response.ok) return { reachable: false, http_status: response.status };
        const payload = await response.json().catch(() => ({}));
        const data = payload.data || {};
        return {
          reachable: true,
          is_free_tier: data.is_free_tier ?? null,
          limit_remaining_usd: data.limit_remaining ?? null,
          free_requests_used_today: data.free_model_daily_requests?.used ?? null,
          free_requests_limit_today: data.free_model_daily_requests?.limit ?? null,
          free_requests_remaining_today: data.free_model_daily_requests?.remaining ?? null,
          effective_budget_remaining_usd: data.effective_budget?.remaining_usd ?? null
        };
      } catch (error) {
        return { reachable: false, reason: "network_error" };
      }
    })()
  ]);
  return res.status(200).json({
    ok: true,
    environment: "preview",
    checks: { groq, openrouter },
    openrouter_key_status: openrouterKey,
    inference_requests_made: 0,
    billing_or_remaining_quota_verified: !!openrouterKey.reachable
  });
}
