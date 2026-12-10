// Temporary read-only provider diagnostics for the isolated Nexora certification Preview.
// Never returns credentials and never calls a text-generation endpoint.
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, private");
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "Method not allowed" });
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

  const [groq, openrouter] = await Promise.all([
    checkCatalog("groq", "https://api.groq.com/openai/v1/models", process.env.GROQ_API_KEY),
    checkCatalog("openrouter", "https://openrouter.ai/api/v1/models", process.env.OPENROUTER_API_KEY)
  ]);
  return res.status(200).json({
    ok: true,
    environment: "preview",
    checks: { groq, openrouter },
    inference_requests_made: 0,
    billing_or_remaining_quota_verified: false
  });
}
