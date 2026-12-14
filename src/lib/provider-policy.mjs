const PROVIDERS = {
  groq: { name: "Groq", url: "https://api.groq.com/openai/v1/chat/completions", keyName: "GROQ_API_KEY" },
  openrouter: { name: "OpenRouter", url: "https://openrouter.ai/api/v1/chat/completions", keyName: "OPENROUTER_API_KEY" }
};

/**
 * Resolve provider configuration. Certification mode fails closed: one explicitly
 * selected provider, an explicitly supplied model, and a human-confirmed free quota.
 * This flag is NOT proof that the provider account is free; it records an operator check.
 */
export function resolveProviders(env = process.env) {
  const certification = env.NEXORA_CERTIFICATION_MODE === "true";
  if (certification) {
    const id = String(env.NEXORA_CERTIFICATION_PROVIDER || "").trim().toLowerCase();
    if (id !== "openrouter") throw new Error("Certificación bloqueada: para verificar coste exactamente cero se exige OpenRouter con modelo :free.");
    if (env.NEXORA_CERTIFICATION_FREE_QUOTA_CONFIRMED !== "true") {
      throw new Error("Certificación bloqueada: la cuota gratuita debe verificarse y confirmarse en el panel del proveedor antes de ejecutar.");
    }
    const model = String(env.NEXORA_CERTIFICATION_MODEL || "").trim();
    if (!model) throw new Error("Certificación bloqueada: falta fijar el modelo exacto.");
    if (id === "openrouter" && !model.endsWith(":free")) {
      throw new Error("Certificación bloqueada: OpenRouter requiere un identificador de modelo terminado en :free.");
    }
    const provider = PROVIDERS[id];
    const key = env[provider.keyName];
    if (!key) throw new Error("Certificación bloqueada: falta la credencial del único proveedor seleccionado.");
    return [{ name: provider.name, key, url: provider.url, model, certification: true }];
  }

  const providers = [];
  if (env.GROQ_API_KEY) providers.push({
    name: "Groq", key: env.GROQ_API_KEY,
    url: PROVIDERS.groq.url, model: env.GROQ_MODEL || "openai/gpt-oss-120b"
  });
  if (env.OPENROUTER_API_KEY) providers.push({
    name: "OpenRouter", key: env.OPENROUTER_API_KEY,
    url: PROVIDERS.openrouter.url, model: env.OPENROUTER_MODEL || "openrouter/free"
  });
  if (!providers.length) throw new Error("No hay proveedor LLM configurado.");
  return providers;
}

export function resolveCallLimit(requested, env = process.env) {
  if (env.NEXORA_CERTIFICATION_MODE !== "true") return requested;
  const raw = env.NEXORA_CERTIFICATION_MAX_CALLS;
  if (raw === undefined || raw === "") return Math.min(requested, 1);
  const limit = Number(raw);
  if (!Number.isInteger(limit) || limit < 1 || limit > 3) {
    throw new Error("Certificación bloqueada: NEXORA_CERTIFICATION_MAX_CALLS debe ser 1, 2 o 3.");
  }
  return Math.min(requested, limit);
}
