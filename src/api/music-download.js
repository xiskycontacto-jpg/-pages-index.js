import { get } from "@vercel/blob";
export const config={maxDuration:300};
async function readJson(path){
 const r=await get(path,{access:"private"});
 if(!r||r.statusCode!==200)return null;
 const chunks=[];for await(const c of r.stream)chunks.push(Buffer.from(c));
 return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
export default async function handler(req,res){
 if(req.method!=="GET")return res.status(405).end();
 const password=process.env.NEXORA_UPLOAD_PASSWORD;
 if(!password||req.headers["x-nexora-upload-key"]!==password)return res.status(401).json({error:"No autorizado"});
 const job=String(req.query?.job||""),name=String(req.query?.file||"");
 if(!/^[0-9a-f-]{36}$/i.test(job)||!/^[a-zA-Z0-9_.-]+\.(wav|mid|mp3|txt)$/i.test(name))return res.status(400).json({error:"Solicitud no válida"});
 try{
  const manifest=await readJson("music-jobs/"+job+".json");
  if(!manifest||manifest.status!=="completed")return res.status(404).json({error:"Trabajo o entrega no disponible."});
  const item=(manifest.result?.files||[]).find(x=>x.name===name);
  if(!item||!String(item.pathname||"").startsWith("music-results/"+job+"/"))return res.status(404).json({error:"Archivo no encontrado."});
  const file=await get(item.pathname,{access:"private"});
  if(!file||file.statusCode!==200)return res.status(404).end();
  const lower=name.toLowerCase(),mime=lower.endsWith(".mid")?"audio/midi":lower.endsWith(".mp3")?"audio/mpeg":lower.endsWith(".txt")?"text/plain":"audio/wav";
  res.setHeader("Content-Type",mime);res.setHeader("Content-Disposition",'attachment; filename="'+name.replace(/["\\]/g,"")+'"');
  res.setHeader("Cache-Control","private, no-store");res.setHeader("X-Content-Type-Options","nosniff");
  file.stream.pipe(res);
 }catch(e){return res.status(502).json({error:"No se pudo recuperar el archivo privado."})}
}
