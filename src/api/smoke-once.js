export const config = { maxDuration: 120 };
export default async function handler(req,res) {
  if(req.method!=="GET") return res.status(405).json({ok:false,error:"Method not allowed"});
  if(req.query?.key!=="nexora-smoke-20261204") return res.status(404).json({ok:false,error:"Not found"});
  try {
    const host=process.env.VERCEL_URL||req.headers.host;
    const response=await fetch("https://"+host+"/api/run",{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({
        agent:"automation-engineer",
        task:"PRUEBA TÉCNICA MÍNIMA NEXORA 3.8. Responde en tres puntos breves: (1) objetivo recibido, (2) confirma que no se han ejecutado acciones externas, (3) identifica cualquier dato desconocido. No inventes resultados ni uses fuentes externas."
      }),
      signal:AbortSignal.timeout(110000)
    });
    const data=await response.json().catch(()=>({error:"Respuesta no JSON"}));
    return res.status(200).json({smoke_test:"POST /api/run",http_status:response.status,result:data});
  } catch(e) { return res.status(502).json({ok:false,error:e.message}); }
}