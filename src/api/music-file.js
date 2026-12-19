import { get } from "@vercel/blob";
export default async function handler(req,res){
 if(req.method!=="GET")return res.status(405).end();
 const token=process.env.AUDIO_WORKER_TOKEN;
 if(!token||req.headers.authorization!=="Bearer "+token)return res.status(401).json({error:"No autorizado"});
 const pathname=String(req.query?.pathname||"");
 if(!pathname.startsWith("music-uploads/")||pathname.includes("..")||pathname.length>900)return res.status(400).json({error:"Ruta no válida"});
 try{
  const result=await get(pathname,{access:"private"});
  if(!result||result.statusCode!==200)return res.status(404).end();
  res.setHeader("Content-Type",result.blob.contentType||"application/octet-stream");
  res.setHeader("Cache-Control","private, no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  result.stream.pipe(res);
 }catch(e){return res.status(502).json({error:"No se pudo recuperar el archivo privado."})}
}
