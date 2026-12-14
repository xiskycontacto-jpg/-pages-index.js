// Temporary read-only provider diagnostics for the isolated Nexora certification Preview.
// Never returns credentials and never calls a text-generation endpoint.
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, private");
  if (req.method !== "GET" && req.method !== "POST") { res.setHeader("Allow", "GET, POST"); return res.status(405).json({ ok: false, error: "Method not allowed" }); }
  if (process.env.VERCEL_ENV !== "preview" ||
      process.env.VERCEL_GIT_COMMIT_REF !== "nexora/recepcionista-clinicas-piloto-2026-12") {
    return res.status(404).json({ ok: false });
  }

  if (req.method === "GET" && req.query?.run_inference === "1") {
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
      return res.status(200).json({ ok: false, model_requested: "nvidia/nemotron-3.5-lightning:free", response_received: false, error: "request_timeout_or_network_error" });
    }
  }

  if (req.method === "POST") {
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
      return res.status(200).json({ ok: false, model_requested: "nvidia/nemotron-3.5-lightning:free", response_received: false, error: "request_timeout_or_network_error" });
    }
  }

  const checkCatalog = async (url, key) => {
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

  const checkTargetModel = async (key) => {
    if (!key) return { checked: false, reason: "not_configured" };
    const modelId = "nvidia/nemotron-3.5-lightning:free";
    try {
      const response = await fetch("https://openrouter.ai/api/v1/model/nvidia/nemotron-3.5-lightning:free", {
        method: "GET",
        headers: { Authorization: "Bearer " + key },
        signal: AbortSignal.timeout(8000)
      });
      const payload = response.ok ? await response.json().catch(() => ({})) : {};
      const model = payload.data || {};
      if (!response.ok) return { checked: true, reachable: false, http_status: response.status, found: false, model_id: modelId };
      return {
        checked: true,
        reachable: true,
        http_status: response.status,
        found: model.id === modelId,
        model_id: model.id || null,
        exact_free_variant: model.id === modelId,
        name: model.name || null,
        prompt_price_per_token: model.pricing?.prompt ?? null,
        completion_price_per_token: model.pricing?.completion ?? null,
        context_length: model.context_length ?? null,
        supports_chat_completions: Array.isArray(model.supported_parameters)
          ? model.supported_parameters.length > 0
          : null,
        checked_without_inference: true
      };
    } catch (error) {
      return { checked: true, reachable: false, http_status: null, found: false, model_id: modelId, reason: "network_error" };
    }
  };

  const [groq, openrouter, openrouterKey, targetModel] = await Promise.all([
    checkCatalog("https://api.groq.com/openai/v1/models", process.env.GROQ_API_KEY),
    checkCatalog("https://openrouter.ai/api/v1/models", process.env.OPENROUTER_API_KEY),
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
    })(),
    checkTargetModel(process.env.OPENROUTER_API_KEY)
  ]);
  return res.status(200).json({
    ok: true,
    environment: "preview",
    checks: { groq, openrouter },
    openrouter_key_status: openrouterKey,
    target_model: targetModel,
    inference_requests_made: 0,
    billing_or_remaining_quota_verified: !!openrouterKey.reachable
  });
}
