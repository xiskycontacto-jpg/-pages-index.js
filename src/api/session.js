import { randomUUID } from "node:crypto";
import { AccessToken } from "livekit-server-sdk";
import { consumeApiLimit } from "../lib/memory.js";
import { clearSessionCookie, hasSession, issueSession, requireSameOrigin, requireSession, setSessionCookie, verifyPassword } from "../lib/auth.js";

export const config = { maxDuration: 10 };

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, private");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method === "GET") {
    return res.status(200).json({ ok: true, authenticated: hasSession(req) });
  }
  if (req.method !== "POST" && req.method !== "DELETE") {
    res.setHeader("Allow", "GET, POST, DELETE");
    return res.status(405).json({ ok: false, error: "Método no permitido." });
  }
  if (!requireSameOrigin(req, res)) return;
  if (req.method === "POST" && req.body?.action === "livekit-token") {
    if (!requireSession(req, res)) return;
    if (process.env.NEXORA_LIVEKIT_ENABLED !== "true") {
      return res.status(503).json({ ok: false, error: "La conexión de voz todavía no está activada." });
    }
    const serverUrl = String(process.env.LIVEKIT_URL || "").trim();
    const apiKey = String(process.env.LIVEKIT_API_KEY || "").trim();
    const apiSecret = String(process.env.LIVEKIT_API_SECRET || "");
    if (!/^wss:\/\//i.test(serverUrl) || !apiKey || apiSecret.length < 20) {
      return res.status(503).json({ ok: false, error: "Falta la configuración segura de LiveKit en el entorno de pruebas." });
    }
    try {
      const tokenLimit = await consumeApiLimit(req, "livekit-demo-token", 5, 10 * 60);
      if (!tokenLimit.allowed) {
        res.setHeader("Retry-After", String(tokenLimit.retryAfter));
        return res.status(429).json({ ok: false, error: "Has alcanzado el límite temporal de conexiones de prueba." });
      }
      const room = "nexora-demo-" + randomUUID();
      const identity = "visitor-" + randomUUID();
      const access = new AccessToken(apiKey, apiSecret, {
        identity,
        name: "Nexora Demo",
        ttl: "10m"
      });
      access.addGrant({
        roomJoin: true,
        room,
        canPublish: true,
        canSubscribe: true,
        canPublishData: true
      });
      const token = await access.toJwt();
      return res.status(200).json({ ok: true, serverUrl, token, room, identity, expiresIn: 600 });
    } catch (error) {
      console.error("Nexora LiveKit token issue failed", {
        name: error?.name || "Error",
        message: String(error?.message || "unknown").slice(0, 160)
      });
      return res.status(503).json({ ok: false, error: "No se ha podido preparar la conexión de voz." });
    }
  }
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
