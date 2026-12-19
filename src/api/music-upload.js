import { handleUpload } from "@vercel/blob/client";
import { neon } from "@neondatabase/serverless";

export const config = { api: { bodyParser: { sizeLimit: "1mb" } }, maxDuration: 60 };
let client;
function sql() {
  const url=process.env.POSTGRES_URL||process.env.DATABASE_URL||process.env.POSTGRES_URL_NON_POOLING;
  if(!url) throw new Error("Falta la conexión de base de datos.");
  return client||(client=neon(url));
}
async function ensure() {
  const db=sql();
  await db`CREATE TABLE IF NOT EXISTS nexora_music_uploads (
    id TEXT PRIMARY KEY, pathname TEXT NOT NULL, url TEXT NOT NULL,
    original_name TEXT NOT NULL, content_type TEXT NOT NULL,
    size_bytes BIGINT, status TEXT NOT NULL DEFAULT 'uploaded',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`;
  return db;
}
export default async function handler(req,res) {
  if(req.method!=="POST") return res.status(405).json({error:"Método no permitido"});
  const pass=process.env.NEXORA_UPLOAD_PASSWORD;
  if(!pass) return res.status(503).json({error:"La carga está desactivada: falta configurar NEXORA_UPLOAD_PASSWORD en Vercel."});
  try {
    const result=await handleUpload({
      request:req,
      body:req.body,
      onBeforeGenerateToken:async(pathname,clientPayload)=>{
        let payload={};
        try { payload=JSON.parse(clientPayload||"{}"); } catch {}
        if(typeof payload.password!=="string"||payload.password.length!==pass.length||payload.password!==pass) {
          throw new Error("Clave de carga incorrecta.");
        }
        const originalName=String(payload.originalName||"audio").slice(0,180);
        return {
          allowedContentTypes:["audio/mpeg","audio/wav","audio/x-wav","audio/mp4","audio/aac","audio/flac","audio/ogg","audio/webm","video/mp4","video/quicktime"],
          maximumSizeInBytes:500*1024*1024,
          addRandomSuffix:true,
          access:"private",
          tokenPayload:JSON.stringify({uploadId:crypto.randomUUID(),originalName})
        };
      },
      onUploadCompleted:async({blob,tokenPayload})=>{
        const payload=JSON.parse(tokenPayload||"{}");
        const db=await ensure();
        await db`INSERT INTO nexora_music_uploads(id,pathname,url,original_name,content_type,size_bytes)
          VALUES(${payload.uploadId},${blob.pathname},${blob.url},${payload.originalName||blob.pathname},${blob.contentType||"application/octet-stream"},${blob.size||null})
          ON CONFLICT(id) DO NOTHING`;
      }
    });
    return res.status(200).json(result);
  } catch(e) {
    return res.status(400).json({error:e.message||"No se pudo autorizar la carga."});
  }
}
