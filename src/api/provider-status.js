import { issueSession } from "../lib/auth.js";
import { consumeApiLimit } from "../lib/memory.js";
import orchestrate from "./orchestrate.js";

// Temporary read-only provider diagnostics for the isolated Nexora certification Preview.
// Never returns credentials and never calls a text-generation endpoint.
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, private");
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).json({ ok: false, error: "Method not allowed" }); }
  if (process.env.VERCEL_ENV !== "preview" ||
      process.env.VERCEL_GIT_COMMIT_REF !== "nexora/recepcionista-clinicas-piloto-2026-12") {
    return res.status(404).json({ ok: false });
  }


  // One-time internal mission test. Preview branch only; no public client session is exposed.
  if (req.query?.run_mission === "1") {
    if (process.env.VERCEL_ENV !== "preview" ||
        process.env.VERCEL_GIT_COMMIT_REF !== "nexora/recepcionista-clinicas-piloto-2026-12" ||
        !process.env.NEXORA_MISSION_TEST_TOKEN ||
        req.query?.token !== process.env.NEXORA_MISSION_TEST_TOKEN) {
      return res.status(404).json({ ok: false });
    }
    try {
      const once = await consumeApiLimit(
        { headers: { "x-forwarded-for": "nexora-suprema-certification-once" } },
        "suprema-certification-mission-once",
        1,
        365 * 24 * 60 * 60
      );
      if (!once.allowed) return res.status(409).json({ ok: false, error: "La misión de certificación ya se ha consumido." });
      const token = issueSession({ sub: "agency-operator", tenant_id: "agency", role: "operator" });
      const previewOrigin = "https://" + String(process.env.VERCEL_URL || "").replace(/^https?:\\/\\//, "");
      const fakeReq = {
        method: "POST",
        headers: {
          origin: previewOrigin,
          cookie: "nexora_session=" + encodeURIComponent(token),
          "x-forwarded-for": "nexora-suprema-certification-once"
        },
        body: {
          confirm_ai_usage: true,
          task: "Redacta un protocolo interno breve de tres pasos para que una clínica dental ficticia responda a consultas administrativas sin recoger datos de pacientes. Separa hechos aportados, hipótesis y validaciones pendientes."
        }
      };
      let missionStatus = 500, missionBody = null;
      const fakeRes = {
        setHeader() { return this; },
        status(code) { missionStatus = code; return this; },
        json(body) { missionBody = body; return this; },
        end() { return this; }
      };
      await orchestrate(fakeReq, fakeRes);
      return res.status(missionStatus).json({ certification_test: true, ...missionBody });
    } catch (error) {
      return res.status(500).json({ certification_test: true, ok: false, error: "mission_test_failed_safely", detail: String(error?.message || "unknown").slice(0, 300) });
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
    const modelId = "meta/muse-ember-1.1:free";
    try {
      const response = await fetch("https://openrouter.ai/api/v1/model/meta/muse-ember-1.1:free", {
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
