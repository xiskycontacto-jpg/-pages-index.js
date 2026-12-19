import { get, head, put } from "@vercel/blob";
import { QueueClient } from "@vercel/queue";
const { send } = new QueueClient({ region: "fra1" });

export const config={maxDuration:60};

function json(res,status,body){return res.status(status).setHeader("Cache-Control","no-store").json(body)}
async function readJson(path){
  const found=await get(path,{access:"private"});
  if(!found||found.statusCode!==200)return null;
  const chunks=[];
  for await(const chunk of found.stream)chunks.push(Buffer.from(chunk));
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
async function writeJson(path,value){
  await put(path,JSON.stringify(value),{access:"private",contentType:"application/json",allowOverwrite:true,cacheControlMaxAge:60});
}
async function capabilities(){
  return {
    upload:{ready:Boolean(process.env.BLOB_STORE_ID||process.env.BLOB_READ_WRITE_TOKEN),private:true,requires_password:Boolean(process.env.NEXORA_UPLOAD_PASSWORD)},
    queue:true,
    worker_enabled:process.env.NEXORA_AUDIO_DAEMON_ENABLED==="true",
    stages:["audio_ingest","audio_validation","stem_separation","arrangement","instrument_render","mixing","mastering","delivery"],
    engines:{separation:"Demucs htdemucs",generation:"FluidSynth + FluidR3Mono GM",mastering:"FFmpeg loudness and dynamics"}
  };
}
export default async function handler(req,res){
  if(req.method==="GET"){
    const caps=await capabilities();
    if(req.query?.id){
      const id=String(req.query.id);
      if(!/^[0-9a-f-]{36}$/i.test(id))return json(res,400,{ok:false,error:"Identificador no válido."});
      try{
        const job=await readJson("music-jobs/"+id+".json");
        if(!job)return json(res,404,{ok:false,error:"Trabajo no encontrado.",capabilities:caps});
        return json(res,200,{ok:true,job,capabilities:caps});
      }catch(e){return json(res,503,{ok:false,error:"No se pudo consultar el estado del trabajo.",capabilities:caps})}
    }
    return json(res,200,{ok:true,capabilities:caps});
  }
  if(req.method!=="POST")return json(res,405,{ok:false,error:"Método no permitido"});
  const password=process.env.NEXORA_UPLOAD_PASSWORD;
  if(!password||req.headers["x-nexora-upload-key"]!==password)return json(res,401,{ok:false,error:"Clave de carga incorrecta."});
  const body=req.body||{};
  if(body.action!=="create")return json(res,400,{ok:false,error:"Acción no válida. Usa action=create."});
  const pathname=String(body.pathname||"");
  if(!pathname.startsWith("music-uploads/")||pathname.includes("..")||pathname.length>900)return json(res,400,{ok:false,error:"El archivo no pertenece al área privada de música. Vuelve a subirlo."});
  if(process.env.NEXORA_AUDIO_DAEMON_ENABLED!=="true")return json(res,503,{ok:false,error:"El procesador está preparado pero permanece pausado para evitar consumo. Falta activar el daemon de audio en producción."});
  const id=crypto.randomUUID();
  const request={
    style:String(body.style||"balada emotiva").slice(0,120),
    instructions:String(body.instructions||"").slice(0,4000),
    preserve_original_voice:body.preserve_original_voice!==false,
    arrangement:Array.isArray(body.arrangement)?body.arrangement.slice(0,20):["piano","guitarra acústica","cuerdas","bajo cálido","batería suave"],
    output_formats:["wav","mp3"],
    bpm:72,
    chord_progression:["Bm","G","D","A"]
  };
  try{
    const source=await head(pathname);
    if(!source)return json(res,404,{ok:false,error:"No se encuentra el audio privado. Vuelve a subirlo."});
    const manifest={id,status:"queued",stage:"queued",input_pathname:pathname,request,created_at:new Date().toISOString(),updated_at:new Date().toISOString(),result:null,error:null};
    await writeJson("music-jobs/"+id+".json",manifest);
    const queued=await send("nexora-music-jobs",{job_id:id,input_pathname:pathname,...request},{idempotencyKey:id,retentionSeconds:86400});
    return json(res,202,{ok:true,id,status:"queued",stage:"queued",message_id:queued?.messageId||null,message:"Trabajo añadido a la cola musical."});
  }catch(e){
    try{await writeJson("music-jobs/"+id+".json",{id,status:"failed",stage:"queue",error:String(e.message||e).slice(0,300),updated_at:new Date().toISOString()})}catch{}
    return json(res,503,{ok:false,error:"No se pudo guardar o encolar el trabajo musical: "+String(e.message||e).slice(0,300)});
  }
}
