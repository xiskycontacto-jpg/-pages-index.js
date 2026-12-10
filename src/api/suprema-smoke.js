// Isolated end-to-end SUPREMA certification runner. Preview branch only.
import orchestrateHandler from "./orchestrate.js";
import { issueSession } from "../lib/auth.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, private");
  if (req.method !== "GET") return res.status(405).json({ ok: false });
  if (process.env.VERCEL_ENV !== "preview" ||
      process.env.VERCEL_GIT_COMMIT_REF !== "nexora/recepcionista-clinicas-piloto-2026-12") {
    return res.status(404).json({ ok: false });
  }
  if (req.query?.run !== "1") return res.status(200).json({ ok: true, ready: true, inference_requests_made: 0 });

  try {
    const token = issueSession({ sub: "agency-operator", tenant_id: "agency", role: "operator" });
    const origin = "https://" + String(process.env.VERCEL_URL || "");
    const missionReq = {
      method: "POST",
      headers: {
        origin,
        authorization: "Bearer " + token,
        "x-forwarded-for": "127.0.0.1",
        "content-type": "application/json"
      },
      body: {
        task: "Prepara una propuesta comercial B2B para vender un piloto de recepcionista IA a una clínica dental independiente del Maresme. Incluye propuesta de valor, alcance, exclusiones, objeciones y siguiente paso. No inventes datos locales, clientes, métricas ni precios observados; marca toda hipótesis.",
        confirm_ai_usage: true,
        mission_mode: "focused"
      }
    };
    const missionRes = {
      statusCode: 200,
      headers: {},
      setHeader(name, value) { this.headers[name] = value; return this; },
      status(code) { this.statusCode = code; return this; },
      json(payload) { this.payload = payload; return this; },
      end() { return this; }
    };
    await orchestrateHandler(missionReq, missionRes);
    return res.status(200).json({
      ok: missionRes.statusCode === 200 && missionRes.payload?.ok === true,
      http_status: missionRes.statusCode,
      result: missionRes.payload || null,
      runner: "preview-only synthetic operator; no external actions",
      maximum_inference_calls: 3
    });
  } catch (error) {
    return res.status(200).json({ ok: false, error: error?.message || "Certification runner failed", inference_requests_made: "unknown" });
  }
}
