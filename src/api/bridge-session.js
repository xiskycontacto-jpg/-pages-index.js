import { consumeApiLimit } from "../lib/memory.js";
import { issueSession, setCorsHeaders, setSessionCookie, verifyPassword } from "../lib/auth.js";

export const config = { maxDuration: 10 };

export default async function handler(req, res) {
  if (req.method === "OPTIONS") {
    if (!setCorsHeaders(req, res, "POST, OPTIONS")) return res.status(403).json({ ok:false, error:"Origen no autorizado." });
    return res.status(204).end();
  }
  if (!setCorsHeaders(req, res, "POST, OPTIONS")) return res.status(403).json({ ok:false, error:"Origen no autorizado." });
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    return res.status(405).json({ ok:false, error:"Método no permitido." });
  }
  let limit;
  try { limit = await consumeApiLimit(req, "bridge-login", 5, 900); }
  catch { return res.status(503).json({ ok:false, error:"Control de acceso temporalmente no disponible." }); }
  if (!limit.allowed) {
    res.setHeader("Retry-After", String(limit.retryAfter));
    return res.status(429).json({ ok:false, error:"Demasiados intentos. Espera antes de volver a probar." });
  }
  const password = String(req.body?.password || "");
  if (!password || password.length > 200 || !verifyPassword(password)) {
    return res.status(401).json({ ok:false, error:"Contraseña incorrecta." });
  }
  const token = issueSession();
  setSessionCookie(res, token);
  return res.status(200).json({ ok:true, authenticated:true, token, expires_in:28800 });
}
