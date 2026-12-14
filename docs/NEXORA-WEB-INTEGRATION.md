# Nexora web ↔ agent runtime integration (preview)

## Scope of this change
This branch prepares only the read-only catalogue handshake between the commercial site and the agent runtime.

- Commercial frontend: https://nexora-ia-web.vercel.app/
- Runtime API base: https://agencia-ia-agent-0.vercel.app
- Read-only endpoint: GET /api/agents
- Allowed browser origin: https://nexora-ia-web.vercel.app
- No LLM provider is called and no database is read or written by /api/agents.

## Public clinic-reception prototype (Preview)
- Preview page: /recepcionista-clinica.html
- API: POST /api/conversa with { mode: "clinic" }
- Uses only the pinned OpenRouter model variant ending in :free; no paid fallback is implemented.
- Public demos share a 25-request daily ceiling to preserve headroom below the provider's published 50-request free allowance.
- The demo uses a fictional clinic and fictional administrative facts. It does not store conversation text, collect patient details, book appointments, send messages, or connect to clinic systems.
- A non-zero cost reported by the provider causes the response to be rejected.
- This is a conversational prototype, not a certified clinic deployment.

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

## Next phase: tenant isolation and authenticated execution

### Verified current limitation (2026-12-10)
- The current session payload contains only an expiration timestamp; it does not identify a user, organization, or tenant.
- The current login uses one shared access password. It is not a customer identity or membership system.
- The current memory table is scoped to the literal value `agency`; task runs and task steps do not carry a tenant identifier.
- The commercial page is not yet wired to an authenticated execution gateway. The runtime's `/api/agents` endpoint is only a public, read-only catalogue handshake.
- The bridge-session endpoint currently returns a bearer token in its JSON response as well as setting a cookie. Before customer launch, review and remove browser-readable bearer-token exposure unless a documented client requirement proves it necessary.

### Required tenant model (do not infer tenant from browser input)
1. Add `nexora_tenants` (stable tenant UUID, name, status, created_at).
2. Add `nexora_users` and `nexora_memberships` (user identity, tenant_id, role, membership status); enforce unique user/tenant membership.
3. Issue signed sessions with immutable `sub`, `tenant_id`, `role`, `exp`, and a session identifier. Resolve tenant membership server-side at login; never trust a tenant_id sent in request JSON, query parameters, or browser storage.
4. Keep agency/operator access as a distinct explicit role and scope. Do not silently map the current shared agency password to a customer tenant.
5. Add `tenant_id` to customer-owned memory, conversations, task runs, task steps, files/references, usage and audit records. Preserve existing agency data as agency-owned; do not bulk-assign it to a customer.
6. Make every read/write API require a validated tenant context for customer operations. Include tenant_id in every query predicate and foreign-key relationship.
7. Add PostgreSQL Row-Level Security as a second boundary where practical. Set the tenant context transaction-locally and use a database role that cannot bypass RLS; test owner/BYPASSRLS behavior explicitly. RLS is not a substitute for application authorization.
8. Add cross-tenant negative tests for SELECT, INSERT, UPDATE, DELETE, task history, memory retrieval, and specialist context injection. Missing tenant context must fail closed.

### Commercial execution gateway
- The browser talks only to a same-origin commercial server endpoint (BFF/gateway).
- The gateway authenticates the customer, checks membership and role, validates the mission schema, applies per-tenant quotas, records an audit event, and forwards a short-lived signed server-to-server assertion to the runtime.
- The runtime validates issuer, audience, expiry, nonce/session, tenant and allowed role; it does not accept a tenant identifier as authority merely because the browser supplied it.
- Provider keys and gateway signing secrets remain server-side in Vercel environment variables. Never put them in HTML, JavaScript bundles, NEXT_PUBLIC variables, local storage, or browser-visible JSON.
- Require explicit approval for provider spend and for external side effects. Keep a safe read-only catalogue separate from execution.
- Add request IDs and idempotency keys; return task/run IDs and poll authenticated task status. Apply per-tenant concurrency and usage budgets.

### Acceptance gates before customer execution
- Two test tenants with separate users and different seeded memory.
- Tenant A cannot read, infer, overwrite, or delete Tenant B's records, including via guessed IDs and task history.
- No tenant claim in a request body can override the signed session.
- Missing, expired, revoked, or mismatched membership blocks execution.
- Browser network inspection shows no provider key, gateway secret, or reusable bearer token.
- Preview-only end-to-end test from the commercial site proves login -> gateway -> runtime -> task ledger -> result retrieval.
- Production remains unchanged until all tests pass and the owner explicitly approves deployment.

## Global mission: eight-agent certification protocol

The registered agents are not certified merely because they appear in the catalogue. A certification run must show, for each agent, its actual delegated input, output, status, evidence, quality checks, and cost/usage metadata.

1. Run a no-LLM dry validation first: catalogue IDs match role definitions; every specialist has a unique route/contract; unsupported agent IDs are rejected; output schemas and safety rules are present.
2. Run one bounded live mission per specialist only after explicit approval for provider usage. Do not claim a live certification from a dry run.
3. Run one cross-functional mission that requires SUPREMA to delegate to all seven specialists where justified, collect their results, reject failed/partial outputs, and produce one evidence-labelled synthesis. The current two-specialist orchestration cap must be deliberately changed and budgeted before this test; do not bypass the cap ad hoc.
4. Verify the persisted ledger contains the planner/route decision, each specialist start and completion, quality outcome, synthesis, final mission status, usage and errors.
5. Verify replay/retry behavior and tenant isolation before customer data is used. Current task-step logging is observability, not durable exactly-once execution or automatic resume.
6. Certification outcome is per agent: PASS only with an actual run and acceptance evidence; PARTIAL for a real but incomplete run; NOT TESTED for dry/static checks only.

No LLM call, paid provider usage, external publication, customer message, or production deployment is authorized by this document alone.
