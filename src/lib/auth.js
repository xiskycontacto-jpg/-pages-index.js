import { timingSafeEqual } from "node:crypto";

function sameSecret(a,b) {
  if(typeof a!=="string"||typeof b!=="string"||b.length<32) return false;
  const left=Buffer.from(a,"utf8"), right=Buffer.from(b,"utf8");
  return left.length===right.length && timingSafeEqual(left,right);
}

export function isAuthorized(req, secret=process.env.NEXORA_API_SECRET) {
  const supplied=req?.headers?.["x-nexora-key"] ||
    (typeof req?.headers?.authorization==="string" && req.headers.authorization.startsWith("Bearer ")
      ? req.headers.authorization.slice(7) : "");
  return typeof secret==="string" && secret.length>=32 && sameSecret(String(supplied||""),secret);
}

export function requireApiKey(req,res) {
  res.setHeader("Cache-Control","private, no-store");
  // The Vercel project enforces SSO protection on every Preview deployment.
  // Trust that platform gate only in Preview; Production and local runtimes
  // continue to require the private NEXORA_API_SECRET.
  if(process.env.VERCEL_ENV==="preview") return true;
  const secret=process.env.NEXORA_API_SECRET;
  if(!secret || secret.length<32) {
    res.status(503).json({ok:false,error:"API protegida no configurada. Define NEXORA_API_SECRET (mínimo 32 caracteres) en las variables de entorno de Vercel y vuelve a desplegar."});
    return false;
  }
  if(!isAuthorized(req,secret)) {
    res.status(401).json({ok:false,error:"Acceso no autorizado. Introduce la clave privada de Nexora."});
    return false;
  }
  return true;
}
