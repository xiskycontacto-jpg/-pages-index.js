import { handleUpload } from "@vercel/blob/client";
export const config={api:{bodyParser:{sizeLimit:"1mb"}},maxDuration:60};
export default async function handler(req,res){
  if(req.method!=="POST")return res.status(405).json({error:"Método no permitido"});
  const pass=process.env.NEXORA_UPLOAD_PASSWORD;
  if(!pass)return res.status(503).json({error:"La carga está desactivada: falta configurar NEXORA_UPLOAD_PASSWORD en Vercel."});
  try{
    const result=await handleUpload({
      request:req,
      body:req.body,
      onBeforeGenerateToken:async(pathname,clientPayload)=>{
        let payload={};try{payload=JSON.parse(clientPayload||"{}")}catch{}
        if(typeof payload.password!=="string"||payload.password.length!==pass.length||payload.password!==pass)throw new Error("Clave de carga incorrecta.");
        const originalName=String(payload.originalName||"audio").slice(0,180);
        if(!pathname.startsWith("music-uploads/"))throw new Error("Ruta de carga no válida.");
        return {
          allowedContentTypes:["audio/mpeg","audio/wav","audio/x-wav","audio/mp4","audio/aac","audio/flac","audio/ogg","audio/webm","video/mp4","video/quicktime"],
          maximumSizeInBytes:500*1024*1024,
          addRandomSuffix:true,
          access:"private",
          tokenPayload:JSON.stringify({originalName})
        };
      }
    });
    return res.status(200).json(result);
  }catch(e){return res.status(400).json({error:e.message||"No se pudo autorizar la carga."})}
}
