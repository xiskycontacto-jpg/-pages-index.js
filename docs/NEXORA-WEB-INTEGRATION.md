# Nexora web ↔ agent runtime integration (preview)

## Scope of this change
This branch prepares only the read-only catalogue handshake between the commercial site and the agent runtime.

- Commercial frontend: https://nexora-ia-web.vercel.app/
- Runtime API base: https://agencia-ia-agent-0.vercel.app
- Read-only endpoint: GET /api/agents
- Allowed browser origin: https://nexora-ia-web.vercel.app
- No LLM provider is called and no database is read or written by /api/agents.

## Browser integration snippet

```js
const NEXORA_RUNTIME = "https://agencia-ia-agent-0.vercel.app";

export async function loadNexoraAgents() {
  const response = await fetch(`${NEXORA_RUNTIME}/api/agents`, {
    method: "GET",
    headers: { "Accept": "application/json" },
    cache: "no-store"
  });
  if (!response.ok) throw new Error(`Nexora runtime HTTP ${response.status}`);
  const payload = await response.json();
  if (!payload.ok || !Array.isArray(payload.agents)) {
    throw new Error("Respuesta de catálogo Nexora no válida");
  }
  return payload;
}
```

## Important safety boundary

This change deliberately does **not** enable browser access to POST /api/run or POST /api/orchestrate. Those routes invoke paid/limited LLM providers and can write persistent memory/task records. CORS is not authentication; allowing a website origin does not stop scripts or direct HTTP clients from calling a public endpoint.

Before enabling execution from the commercial UI, implement a server-side authenticated gateway (or equivalent verified user/session authentication), apply quotas per authenticated account, and ensure the runtime secret never appears in browser JavaScript. Then test against a preview deployment with explicit approval for any LLM call and possible provider spend.

## Preview verification checklist

1. Deploy this branch as a Vercel Preview.
2. From the commercial origin, request GET /api/agents and confirm HTTP 200, `Access-Control-Allow-Origin` is exactly the commercial origin, `ok=true`, and eight agent entries are returned.
3. From an unapproved origin, confirm no permissive CORS header is returned and OPTIONS is rejected.
4. Confirm POST to /api/agents returns 405.
5. Do not call /api/run, /api/orchestrate, /api/health, or /api/tasks as part of this smoke test.

## Known integration gap

The commercial Vercel project is currently a standalone static deployment with a single deployed HTML file and no configured environment variables. Its complete HTML source was not available in the repository inspected for this branch. Therefore this branch prepares the runtime-side read-only API contract, but does not claim that the commercial page has been wired to it. The frontend still needs a controlled source-of-truth/repository and a server-side execution gateway before the eight agents can be operated safely from the UI.
