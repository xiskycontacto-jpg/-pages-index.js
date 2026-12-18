import { inspectConnections } from "../lib/health.js";
import { requireApiKey } from "../lib/auth.js";
export default async function handler(req,res) {
  if(req.method!=="GET") return res.status(405).json({error:"Método no permitido"});
  if(!requireApiKey(req,res)) return;
  const result=await inspectConnections();
  return res.status(200).json({...result,version:"3.8.0"});
}
