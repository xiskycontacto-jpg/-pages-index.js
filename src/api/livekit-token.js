import { randomUUID } from "node:crypto";
import { AccessToken } from "livekit-server-sdk";
import { consumeApiLimit } from "../lib/memory.js";
import { requireSameOrigin, requireSession } from "../lib/auth.js";

export const config = { maxDuration: 10 };

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, private");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (req.method === "OPTIONS") {
    if (!requireSameOrigin(req, res)) return;
    return res.status(204).end();
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    return res.status(405).json({ ok: false, error: "Método no permitido." });
  }
  if (!requireSameOrigin(req, res)) return;
  if (!requireSession(req, res)) return;

  // Closed by default: enable only after the isolated LiveKit project is configured.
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
    const limit = await consumeApiLimit(req, "livekit-demo-token", 5, 10 * 60);
    if (!limit.allowed) {
      res.setHeader("Retry-After", String(limit.retryAfter));
      return res.status(429).json({ ok: false, error: "Has alcanzado el límite temporal de conexiones de prueba." });
    }

    const roomName = "nexora-demo-" + randomUUID();
    const identity = "visitor-" + randomUUID();
    const access = new AccessToken(apiKey, apiSecret, {
      identity,
      name: "Nexora Demo",
      ttl: "10m",
    });
    access.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });
    const token = await access.toJwt();

    return res.status(200).json({
      ok: true,
      serverUrl,
      token,
      room: roomName,
      identity,
      expiresIn: 600,
    });
  } catch (error) {
    console.error("Nexora LiveKit token issue failed", {
      name: error?.name || "Error",
      message: String(error?.message || "unknown").slice(0, 160),
    });
    return res.status(503).json({ ok: false, error: "No se ha podido preparar la conexión de voz." });
  }
}
