export const config = { maxDuration: 60 };
let dbClient;
let neonFactory;
async function db() {
  const url = process.env.POSTGRES_URL || process.env.DATABASE_URL || process.env.POSTGRES_URL_NON_POOLING;
  if (!url) throw new Error("Falta POSTGRES_URL para guardar los proyectos musicales.");
  if (!neonFactory) {
    const driver = await import("@neondatabase/serverless");
    neonFactory = driver.neon;
  }
  return dbClient || (dbClient = neonFactory(url));
}
async function ensure() {
  const sql = await db();
  await sql`CREATE TABLE IF NOT EXISTS nexora_music_jobs (
    id TEXT PRIMARY KEY,
    status TEXT NOT NULL,
    stage TEXT NOT NULL,
    input_url TEXT NOT NULL,
    request JSONB NOT NULL DEFAULT '{}'::jsonb,
    worker_job_id TEXT,
    result JSONB,
    error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`;
  await sql`CREATE INDEX IF NOT EXISTS nexora_music_jobs_created_idx ON nexora_music_jobs(created_at DESC)`;
  return sql;
}
function json(res,status,body){return res.status(status).setHeader("Cache-Control","no-store").json(body)}
function safeHttpsUrl(value) {
  try { const u=new URL(value); return u.protocol==="https:" && !["localhost","127.0.0.1","0.0.0.0"].includes(u.hostname) ? u.toString() : null; }
  catch { return null; }
}
async function capabilities() {
  return {
    upload: { ready:Boolean(process.env.BLOB_STORE_ID||process.env.BLOB_READ_WRITE_TOKEN), private:true, requires_password:Boolean(process.env.NEXORA_UPLOAD_PASSWORD) },
    worker: Boolean(process.env.AUDIO_WORKER_URL && process.env.AUDIO_WORKER_TOKEN),
    database: Boolean(process.env.POSTGRES_URL || process.env.DATABASE_URL || process.env.POSTGRES_URL_NON_POOLING),
    stages:["audio_ingest","audio_validation","stem_separation","arrangement","mixing","mastering","delivery"],
    engines: {
      separation: process.env.AUDIO_SEPARATION_ENGINE || "not_configured",
      generation: process.env.AUDIO_GENERATION_ENGINE || "not_configured",
      mastering: process.env.AUDIO_MASTERING_ENGINE || "not_configured"
    }
  };
}
export default async function handler(req,res) {
  if(req.method==="GET") {
    const caps=await capabilities();
    if(req.query?.id) {
      try {
        const sql=await ensure();
        const rows=await sql`SELECT * FROM nexora_music_jobs WHERE id=${String(req.query.id)} LIMIT 1`;
        const job=rows[0];
        if(job?.worker_job_id&&process.env.AUDIO_WORKER_URL&&process.env.AUDIO_WORKER_TOKEN) {
          try {
            const wr=await fetch(process.env.AUDIO_WORKER_URL.replace(/\\/$/,"")+"/jobs/"+encodeURIComponent(job.worker_job_id),{headers:{Authorization:"Bearer "+process.env.AUDIO_WORKER_TOKEN},signal:AbortSignal.timeout(8000)});
            if(wr.ok) {
              const wd=await wr.json();
              await sql`UPDATE nexora_music_jobs SET status=${wd.status||job.status},stage=${wd.stage||job.stage},result=${wd.result?JSON.stringify(wd.result):job.result},error=${wd.error||null},updated_at=NOW() WHERE id=${job.id}`;
              Object.assign(job,{status:wd.status||job.status,stage:wd.stage||job.stage,result:wd.result||job.result,error:wd.error||null});
            }
          } catch {}
        }
        return json(res,200,{ok:true,job:job||null,capabilities:caps});
      }
      catch(e){return json(res,503,{ok:false,error:e.message,capabilities:caps})}
    }
    return json(res,200,{ok:true,capabilities:caps});
  }
  if(req.method!=="POST") return json(res,405,{ok:false,error:"Método no permitido"});
  const body=req.body||{};
  if(body.action!=="create") return json(res,400,{ok:false,error:"Acción no válida. Usa action=create."});
  const pathname=String(body.pathname||"");
  if(!pathname||pathname.length>1000) return json(res,400,{ok:false,error:"Primero sube un archivo desde el Estudio musical."});
  const worker=process.env.AUDIO_WORKER_URL, token=process.env.AUDIO_WORKER_TOKEN;
  if(!worker||!token) return json(res,503,{ok:false,error:"Motor de audio no conectado: faltan AUDIO_WORKER_URL y AUDIO_WORKER_TOKEN. No se ha iniciado ningún procesamiento.",capabilities:await capabilities()});
  const id=crypto.randomUUID();
  const host=process.env.VERCEL_URL||process.env.VERCEL_BRANCH_URL||process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if(!host) return json(res,503,{ok:false,error:"No se pudo determinar la dirección segura de Nexora."});
  const sqlForUpload=await ensure();
  const uploads=await sqlForUpload`SELECT id,pathname FROM nexora_music_uploads WHERE pathname=${pathname} LIMIT 1`;
  if(!uploads.length) return json(res,404,{ok:false,error:"No se encuentra el archivo privado. Vuelve a subirlo."});
  const uploadId=uploads[0].id;
  const inputUrl="https://"+host+"/api/music-file?id="+encodeURIComponent(uploadId);
  const request={
    style:String(body.style||"balada emotiva").slice(0,120),
    preserve_original_voice:body.preserve_original_voice!==false,
    arrangement:Array.isArray(body.arrangement)?body.arrangement.slice(0,20):["piano","cuerdas","bajo","batería suave","coros"],
    output_formats:Array.isArray(body.output_formats)?body.output_formats.slice(0,5):["wav","mp3"],
    instructions:String(body.instructions||"").slice(0,4000)
  };
  try {
    const sql=await ensure();
    await sql`INSERT INTO nexora_music_jobs(id,status,stage,input_url,request) VALUES(${id},'queued','audio_ingest',${inputUrl},${JSON.stringify(request)}::jsonb)`;
    let response;
    try {
      response=await fetch(worker.replace(/\/$/,"")+"/jobs",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+token},body:JSON.stringify({job_id:id,input_url:inputUrl,...request}),signal:AbortSignal.timeout(20000)});
    } catch(e) {
      await sql`UPDATE nexora_music_jobs SET status='failed',stage='audio_ingest',error=${"No se pudo contactar con el motor: "+e.message},updated_at=NOW() WHERE id=${id}`;
      return json(res,502,{ok:false,id,error:"No se pudo contactar con el motor de audio."});
    }
    const data=await response.json().catch(()=>({}));
    if(!response.ok) {
      await sql`UPDATE nexora_music_jobs SET status='failed',error=${String(data.error||"El motor rechazó el trabajo").slice(0,1000)},updated_at=NOW() WHERE id=${id}`;
      return json(res,502,{ok:false,id,error:data.error||"El motor rechazó el trabajo."});
    }
    await sql`UPDATE nexora_music_jobs SET status='processing',stage=${String(data.stage||"audio_validation")},worker_job_id=${String(data.job_id||id)},result=${JSON.stringify(data)}::jsonb,updated_at=NOW() WHERE id=${id}`;
    return json(res,202,{ok:true,id,status:"processing",stage:data.stage||"audio_validation",message:"Trabajo aceptado por el motor. Consulta GET /api/music?id="+id});
  } catch(e) { return json(res,503,{ok:false,error:e.message}); }
}
