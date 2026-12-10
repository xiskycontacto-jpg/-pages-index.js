import { createHmac, createHash, timingSafeEqual } from "node:crypto";

const COOKIE = "nexora_session";
const SESSION_SECONDS = 8 * 60 * 60;
const APP_ORIGIN = "https://agencia-ia-agent-0.vercel.app";
const COMMERCIAL_ORIGIN = "https://nexora-ia-web.vercel.app";
const ALLOWED_ORIGINS = new Set([APP_ORIGIN, COMMERCIAL_ORIGIN]);

function secret() {
  const value = process.env.NEXORA_SESSION_SECRET || "";
  if (value.length < 32) throw new Error("NEXORA_SESSION_SECRET no está configurado correctamente.");
  return value;
}
function sign(value) {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}
function safeEqual(a, b) {
  const left = createHash("sha256").update(String(a)).digest();
  const right = createHash("sha256").update(String(b)).digest();
  return timingSafeEqual(left, right);
}
function cookieValue(req) {
  const raw = String(req.headers?.cookie || "");
  const entry = raw.split(";").map(x => x.trim()).find(x => x.startsWith(COOKIE + "="));
  return entry ? decodeURIComponent(entry.slice(COOKIE.length + 1)) : "";
}
function bearerValue(req) {
  const header = String(req.headers?.authorization || "");
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : "";
}
export function setCorsHeaders(req, res, methods = "GET, POST, OPTIONS") {
  const origin = String(req.headers?.origin || "");
  const previewOrigins = process.env.VERCEL_ENV === "preview"
    ? [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL]
        .filter(Boolean)
        .map(value => "https://" + String(value).replace(/^https?:\/\//, "").replace(/\/$/, ""))
    : [];
  if (!ALLOWED_ORIGINS.has(origin) && !previewOrigins.includes(origin)) return false;
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", methods);
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Max-Age", "600");
  res.setHeader("Cache-Control", "no-store, private");
  res.setHeader("X-Content-Type-Options", "nosniff");
  return true;
}
export function requireSameOrigin(req, res) {
  if (!setCorsHeaders(req, res, "POST, OPTIONS")) {
    res.status(403).json({ ok: false, error: "Origen no autorizado." });
    return false;
  }
  return true;
}
export function issueSession(claims = {}) {
  const tenantId=String(claims.tenant_id||"agency");
  if(!/^[a-zA-Z0-9][a-zA-Z0-9_-]{1,63}$/.test(tenantId)) throw new Error("Empresa de sesión no válida.");
  const role=String(claims.role||"operator");
  if(!["operator","owner","admin","member","viewer"].includes(role)) throw new Error("Rol de sesión no válido.");
  const payload = Buffer.from(JSON.stringify({
    sub:String(claims.sub||"agency-operator"),
    tenant_id:tenantId,
    role,
    exp:Math.floor(Date.now()/1000)+SESSION_SECONDS
  })).toString("base64url");
  return payload + "." + sign(payload);
}
export function getSessionContext(req) {
  try {
    const token = cookieValue(req) || bearerValue(req);
    const [payload, signature, extra] = token.split(".");
    if (!payload || !signature || extra || !safeEqual(signature, sign(payload))) return null;
    const data=JSON.parse(Buffer.from(payload,"base64url").toString("utf8"));
    if(!Number.isFinite(data.exp)||data.exp<=Math.floor(Date.now()/1000)) return null;
    // Legacy sessions are deliberately confined to the agency tenant.
    const tenantId=String(data.tenant_id||"agency");
    if(!/^[a-zA-Z0-9][a-zA-Z0-9_-]{1,63}$/.test(tenantId)) return null;
    return {userId:String(data.sub||"agency-operator"),tenantId,role:String(data.role||"operator")};
  } catch { return null; }
}
export function hasSession(req) { return !!getSessionContext(req); }
export function requireSession(req, res) {
  if (hasSession(req)) return true;
  res.status(401).json({ ok: false, error: "Sesión no válida. Inicia sesión para ejecutar misiones." });
  return false;
}
export function verifyPassword(candidate) {
  const expected = process.env.NEXORA_ACCESS_PASSWORD || "";
  if (expected.length < 20) throw new Error("NEXORA_ACCESS_PASSWORD no está configurado correctamente.");
  return safeEqual(candidate, expected);
}
export function setSessionCookie(res, token) {
  res.setHeader("Set-Cookie", COOKIE + "=" + encodeURIComponent(token) + "; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=" + SESSION_SECONDS);
}
export function clearSessionCookie(res) {
  res.setHeader("Set-Cookie", COOKIE + "=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0");
}
