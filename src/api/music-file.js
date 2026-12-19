import { get } from "@vercel/blob";
import { neon } from "@neondatabase/serverless";
let client;
function db(){const url=process.env.POSTGRES_URL||process.env.DATABASE_URL||process.env.POSTGRES_URL_NON_POOLING;if(!url)throw new Error("Falta base de datos.");return client||(client=neon(url))}
export default async function handler(req,res){
 if(req.method!=="GET")return res.status(405).end();
 const token=process.env.AUDIO_WORKER_TOKEN;
 if(!token||req.headers.authorization!=="Bearer "+token)return res.status(401).json({error:"No autorizado"});
 const id=String(req.query?.id||"");
 if(!/^[0-9a-f-]{36}$/i.test(id))return res.status(400).json({error:"Identificador no válido"});
 try{
  const rows=await db()`SELECT pathname,content_type FROM nexora_music_uploads WHERE id=${id} LIMIT 1`;
  if(!rows.length)return res.status(404).json({error:"Archivo no encontrado"});
  const result=await get(rows[0].pathname,{access:"private"});
  if(!result||result.statusCode!==200)return res.status(404).end();
  res.setHeader("Content-Type",rows[0].content_type||"application/octet-stream");
  res.setHeader("Cache-Control","private, no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  result.stream.pipe(res);
 }catch(e){return res.status(502).json({error:"No se pudo recuperar el archivo privado."})}
}
