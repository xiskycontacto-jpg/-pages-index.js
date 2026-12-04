import runHandler from "./run.js";
import orchestrateHandler from "./orchestrate.js";
export const config = { maxDuration: 300 };
function mockResponse() {
  const captured={status:200,body:null,headers:{}};
  return {captured,response:{
    status(code){captured.status=code;return this;},
    json(body){captured.body=body;return this;},
    setHeader(name,value){captured.headers[name]=value;return this;}
  }};
}
export default async function handler(req,res) {
  if(req.method!=="GET") return res.status(405).json({ok:false,error:"Method not allowed"});
  if(req.query?.key!=="nexora-smoke-20261204") return res.status(404).json({ok:false,error:"Not found"});
  try {
    const direct=mockResponse();
    await runHandler({
      method:"POST",headers:req.headers||{},
      body:{agent:"automation-engineer",task:"PRUEBA TÉCNICA MÍNIMA NEXORA 3.8. Responde en tres puntos breves: (1) objetivo recibido, (2) confirma que no se han ejecutado acciones externas, (3) identifica cualquier dato desconocido. No inventes resultados ni uses fuentes externas."}
    },direct.response);
    const orchestrated=mockResponse();
    await orchestrateHandler({
      method:"POST",headers:req.headers||{},
      body:{task:"PRUEBA DE SUPREMA NEXORA 3.8. Coordina un único especialista adecuado para evaluar una oferta hipotética de asistente administrativo para comercios locales. Separa hechos aportados, hipótesis y validaciones pendientes. No inventes datos, clientes ni fuentes externas. Responde brevemente."}
    },orchestrated.response);
    return res.status(200).json({
      smoke_test:"POST handlers",
      direct:{http_status:direct.captured.status,result:direct.captured.body},
      suprema:{http_status:orchestrated.captured.status,result:orchestrated.captured.body}
    });
  } catch(e) { return res.status(502).json({ok:false,error:e.message}); }
}