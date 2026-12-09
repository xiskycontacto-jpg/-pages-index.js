import { requireSession, setCorsHeaders } from "../lib/auth.js";
import { listServices } from "../lib/memory.js";

export default async function handler(req,res) {
  res.setHeader("Cache-Control","no-store, private");
  if(req.method==="OPTIONS") {
    if(!setCorsHeaders(req,res,"GET, OPTIONS")) return res.status(403).json({ok:false,error:"Origen no autorizado."});
    return res.status(204).end();
  }
  if(!setCorsHeaders(req,res,"GET, OPTIONS")) return res.status(403).json({ok:false,error:"Origen no autorizado."});
  if(req.method!=="GET") {
    res.setHeader("Allow","GET, OPTIONS");
    return res.status(405).json({ok:false,error:"Método no permitido."});
  }
  if(!requireSession(req,res)) return;
  try {
    const services=await listServices(req.query?.limit);
    return res.status(200).json({ok:true,services});
  } catch(e) {
    return res.status(503).json({ok:false,error:"No se pudo consultar el catálogo de servicios."});
  }
}
