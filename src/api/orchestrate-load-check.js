export const config = { maxDuration: 300 };
export default async function handler(req,res) {
  try {
    const mod=await import("./orchestrate.js");
    const captured={status:200,body:null,headers:{}};
    const mockRes={
      status(code){captured.status=code;return this;},
      json(body){captured.body=body;return this;},
      setHeader(name,value){captured.headers[name]=value;return this;}
    };
    await mod.default({
      method:"POST",headers:req.headers||{},
      body:{task:"PRUEBA QA SUPREMA 3.8. Evalúa de forma breve una oferta hipotética de asistente administrativo para comercios locales. Elige un único especialista adecuado. Separa hechos aportados, hipótesis y validaciones pendientes. No inventes clientes ni fuentes externas."}
    },mockRes);
    return res.status(200).json({smoke_test:"SUPREMA POST",http_status:captured.status,result:captured.body});
  } catch(e) { return res.status(500).json({error:e.message,stack:e.stack}); }
}