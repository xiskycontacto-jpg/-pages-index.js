import { executeAgent } from "./run.js";
export const config = { maxDuration: 120 };
export default async function handler(req,res) {
  if(req.method!=="GET") return res.status(405).json({ok:false});
  if(req.query?.key!=="nexora-agent-qa-20261204") return res.status(404).json({ok:false});
  const result=await executeAgent("opportunity-hunter","QA CONTROL DE VERACIDAD. Evalúa una oferta hipotética de asistente administrativo para comercios locales. Separa hechos aportados, hipótesis y validaciones pendientes. No inventes clientes, cargos profesionales, fuentes externas, benchmarks ni cifras respaldadas por estudios. Si no hay datos, indícalo. Si propones validar con un estudio de mercado, preséntalo solo como acción futura, no como una fuente ya consultada.");
  return res.status(200).json({qa:"single specialist quality gate",result});
}