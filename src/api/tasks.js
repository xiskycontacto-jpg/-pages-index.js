import { requireSession, setCorsHeaders, getSessionContext } from "../lib/auth.js";
import { listTaskRuns, hasActiveTenantMembership } from "../lib/memory.js";

export default async function handler(req,res) {
  res.setHeader("Cache-Control","no-store, private");
  if(req.method==="OPTIONS") {
    if(!setCorsHeaders(req,res,"GET, OPTIONS")) return res.status(403).json({ok:false,error:"Origen no autorizado."});
    return res.status(204).end();
  }
  // Same-origin browser GET requests may omit the Origin header. Cross-origin
  // requests include it and must match the explicit allowlist.
  if(req.headers?.origin) {
    if(!setCorsHeaders(req,res,"GET, OPTIONS")) return res.status(403).json({ok:false,error:"Origen no autorizado."});
  } else {
    res.setHeader("Vary","Origin");
    res.setHeader("X-Content-Type-Options","nosniff");
  }
  if(req.method!=="GET") {
    res.setHeader("Allow","GET, OPTIONS");
    return res.status(405).json({ok:false,error:"Método no permitido"});
  }
  if(!requireSession(req,res)) return;
  const session=getSessionContext(req), tenantId=session?.tenantId||"agency";
  if(!session || !(await hasActiveTenantMembership(session.userId,tenantId,session.role))) return res.status(403).json({ok:false,error:"La sesión no tiene una membresía activa para esta empresa."});
  try {
    const runs=await listTaskRuns(req.query?.limit,tenantId);
    return res.status(200).json({ok:true,runs});
  } catch(e) {
    return res.status(503).json({ok:false,error:"Historial temporalmente no disponible.",runs:[]});
  }
}
