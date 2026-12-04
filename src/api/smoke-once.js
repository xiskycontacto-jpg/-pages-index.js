import runHandler from "./run.js";
export const config = { maxDuration: 120 };
export default async function handler(req,res) {
  if(req.method!=="GET") return res.status(405).json({ok:false,error:"Method not allowed"});
  if(req.query?.key!=="nexora-smoke-20261204") return res.status(404).json({ok:false,error:"Not found"});
  const captured={status:200,body:null,headers:{}};
  const mockRes={
    status(code){captured.status=code;return this;},
    json(body){captured.body=body;return this;},
    setHeader(name,value){captured.headers[name]=value;return this;}
  };
  try {
    await runHandler({
      method:"POST",
      headers:req.headers||{},
      body:{
        agent:"automation-engineer",
        task:"PRUEBA TÉCNICA MÍNIMA NEXORA 3.8. Responde en tres puntos breves: (1) objetivo recibido, (2) confirma que no se han ejecutado acciones externas, (3) identifica cualquier dato desconocido. No inventes resultados ni uses fuentes externas."
      }
    },mockRes);
    return res.status(200).json({smoke_test:"POST /api/run handler",http_status:captured.status,result:captured.body});
  } catch(e) { return res.status(502).json({ok:false,error:e.message}); }
}