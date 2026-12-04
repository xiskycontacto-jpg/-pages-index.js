import orchestrateHandler from "./orchestrate.js";
export const config = { maxDuration: 300 };
export default async function handler(req,res) {
  if(req.method!=="GET") return res.status(405).json({ok:false});
  if(req.query?.key!=="nexora-qa-gate-20261204") return res.status(404).json({ok:false});
  const captured={status:200,body:null};
  const mockRes={
    status(code){captured.status=code;return this;},
    json(body){captured.body=body;return this;},
    setHeader(){return this;}
  };
  await orchestrateHandler({
    method:"POST",headers:req.headers||{},
    body:{task:"QA CONTROL DE VERACIDAD. Evalúa una oferta hipotética de asistente administrativo para comercios locales. Separa hechos aportados, hipótesis y validaciones pendientes. No inventes clientes, cargos profesionales, fuentes externas, benchmarks ni cifras respaldadas por estudios. Si no hay datos, indícalo."}
  },mockRes);
  return res.status(200).json({qa:"specialist quality gate",http_status:captured.status,result:captured.body});
}