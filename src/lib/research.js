const FIRECRAWL_SEARCH_URL = "https://api.firecrawl.dev/v2/search";

function collectWebResults(value, output = [], seen = new Set(), depth = 0) {
  if (!value || depth > 7) return output;
  if (Array.isArray(value)) {
    for (const item of value) collectWebResults(item, output, seen, depth + 1);
    return output;
  }
  if (typeof value !== "object") return output;
  const url = value.url || value.link || value.metadata?.sourceURL || value.metadata?.url;
  if (typeof url === "string" && /^https?:\/\//i.test(url) && !seen.has(url)) {
    seen.add(url);
    output.push({
      ...value,
      url,
      title: value.title || value.metadata?.title || url,
      description: value.description || value.snippet || value.highlight || value.metadata?.description || "",
      markdown: value.markdown || value.content?.markdown || value.content || value.scrape?.markdown || ""
    });
  }
  for (const [key, child] of Object.entries(value)) {
    if (["images", "news", "papers", "tools"].includes(key)) continue;
    if (child && typeof child === "object") collectWebResults(child, output, seen, depth + 1);
  }
  return output;
}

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
      sources: ["web"],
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
  let candidates = collectWebResults(payload.data ?? payload.web ?? payload.results);
  if (/sala\\s*[-_]*\\s*apolo/i.test(cleanQuery)) {
    candidates = candidates.filter(item => /sala[\\s_-]*apolo|salaapolo/i.test(
      [item.title, item.url, item.description, item.markdown].join(" ")
    ));
  }
  const sources = candidates.slice(0, 5).map(item => ({
    title: String(item.title || item.url).slice(0, 240),
    url: item.url,
    description: String(item.description || "").slice(0, 1000),
    markdown: String(item.markdown || "").slice(0, 6000)
  }));
  if (!sources.length) {
    const shape = {
      topLevel: Object.keys(payload || {}),
      dataType: Array.isArray(payload.data) ? "array" : typeof payload.data,
      dataKeys: payload.data && typeof payload.data === "object" ? Object.keys(payload.data).slice(0, 12) : []
    };
    throw new Error("Firecrawl respondió HTTP " + response.status + " sin resultados web utilizables. Estructura: " + JSON.stringify(shape));
  }
  return { ok: true, query: cleanQuery, provider: "Firecrawl", sources };
}
