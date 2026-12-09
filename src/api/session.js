import { consumeApiLimit } from "../lib/memory.js";
import { clearSessionCookie, hasSession, issueSession, requireSameOrigin, setCorsHeaders, setSessionCookie, verifyPassword } from "../lib/auth.js";

export const config = { maxDuration: 10 };

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, private");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method === "OPTIONS") {
    if (!setCorsHeaders(req, res, "GET, POST, DELETE, OPTIONS")) return res.status(403).json({ ok: false, error: "Origen no autorizado." });
    return res.status(204).end();
  }
  if (req.method === "GET") {
    if (req.headers?.origin && !setCorsHeaders(req, res, "GET, POST, DELETE, OPTIONS")) {
      return res.status(403).json({ ok: false, error: "Origen no autorizado." });
    }
    return res.status(200).json({ ok: true, authenticated: hasSession(req) });
  }
  if (req.method !== "POST" && req.method !== "DELETE") {
    res.setHeader("Allow", "GET, POST, DELETE");
    return res.status(405).json({ ok: false, error: "Método no permitido." });
  }
  if (!requireSameOrigin(req, res)) return;
  if (req.method === "DELETE") {
    clearSessionCookie(res);
    return res.status(200).json({ ok: true, authenticated: false });
  }
  let limit;
  try {
    limit = await consumeApiLimit(req, "login", 5, 900);
  } catch {
    return res.status(503).json({ ok: false, error: "Control de acceso temporalmente no disponible." });
  }
  if (!limit.allowed) {
    res.setHeader("Retry-After", String(limit.retryAfter));
    return res.status(429).json({ ok: false, error: "Demasiados intentos. Espera antes de volver a probar." });
  }
  const password = String(req.body?.password || "");
  if (!password || password.length > 200 || !verifyPassword(password)) {
    return res.status(401).json({ ok: false, error: "Contraseña incorrecta." });
  }
  setSessionCookie(res, issueSession());
  return res.status(200).json({ ok: true, authenticated: true, expires_in: 28800 });
}
