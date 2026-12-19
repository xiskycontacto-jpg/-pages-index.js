import { Readable } from "node:stream";
export const config={maxDuration:300};
export default async function handler(req,res){
 if(req.method!=="GET")return res.status(405).end();
 const password=process.env.NEXORA_UPLOAD_PASSWORD;
 if(!password||req.headers["x-nexora-upload-key"]!==password)return res.status(401).json({error:"No autorizado"});
 const worker=process.env.AUDIO_WORKER_URL,token=process.env.AUDIO_WORKER_TOKEN;
 const job=String(req.query?.job||""),name=String(req.query?.file||"");
 if(!worker||!token||!/^[0-9a-f-]{36}$/i.test(job)||!/^[a-zA-Z0-9_.-]+\.(wav|mid|mp3|txt)$/i.test(name))return res.status(400).json({error:"Solicitud no válida"});
 try{
  const upstream=await fetch(worker.replace(/\/$/,"")+"/files/"+job+"/"+encodeURIComponent(name),{headers:{Authorization:"Bearer "+token},signal:AbortSignal.timeout(240000)});
  if(!upstream.ok)return res.status(upstream.status).json({error:"El archivo de entrega todavía no está disponible."});
  const lower=name.toLowerCase();
  const mime=lower.endsWith(".mid")?"audio/midi":lower.endsWith(".mp3")?"audio/mpeg":lower.endsWith(".txt")?"text/plain":"audio/wav";
  res.setHeader("Content-Type",mime);
  res.setHeader("Content-Disposition",'attachment; filename="'+name.replace(/["\\]/g,"")+'"');
  res.setHeader("Cache-Control","private, no-store");
  Readable.fromWeb(upstream.body).pipe(res);
  return;
 }catch(e){return res.status(502).json({error:"No se pudo recuperar el archivo del procesador."})}
}
