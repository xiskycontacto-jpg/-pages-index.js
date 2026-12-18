const FIRECRAWL_SEARCH_URL = "https://api.firecrawl.dev/v2/search";

export async function searchWeb(query, options = {}) {
  const apiKey = process.env.FIRECRAWL_API_KEY;
  if (!apiKey) throw new Error("Opportunity Hunter necesita FIRECRAWL_API_KEY; no se ha ejecutado ninguna búsqueda.");
  const cleanQuery = String(query || "").trim().slice(0, 1200);
  if (!cleanQuery) throw new Error("La búsqueda necesita una consulta no vacía.");
  const timeoutMs = Math.max(5000, Math.min(30000, Number(options.timeoutMs) || 18000));
  const response = await fetch(FIRECRAWL_SEARCH_URL, {
    method: "POST",
    headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({
      query: cleanQuery,
      limit: Math.max(1, Math.min(5, Number(options.limit) || 3)),
      country: "ES",
      scrapeOptions: { formats: [{ type: "markdown" }] }
    }),
    signal: AbortSignal.timeout(timeoutMs)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success === false) {
    const detail = payload.error || payload.message || JSON.stringify(payload).slice(0, 400);
    throw new Error("Firecrawl Search HTTP " + response.status + ": " + detail);
  }
  const raw = Array.isArray(payload.data) ? payload.data : (payload.data?.web || payload.web || []);
  const sources = raw.filter(item => item && typeof item.url === "string" && /^https?:\/\//i.test(item.url))
    .slice(0, 5)
    .map(item => ({
      title: String(item.title || item.url).slice(0, 240),
      url: item.url,
      description: String(item.description || item.snippet || item.metadata?.description || "").slice(0, 1000),
      markdown: String(item.markdown || item.content || "").slice(0, 6000)
    }));
  if (!sources.length) throw new Error("Firecrawl respondió correctamente, pero no devolvió fuentes web utilizables.");
  return { ok: true, query: cleanQuery, provider: "Firecrawl", sources };
}
