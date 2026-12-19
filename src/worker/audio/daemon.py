from __future__ import annotations
import asyncio, json, os, signal, sqlite3, time
from pathlib import Path
from collections.abc import AsyncIterator
from vercel import blob
from vercel.queue import QueueClient
from app import DATA, conn, run_job

TOPIC="nexora-music-jobs"
GROUP="nexora-music-audio"
REGION=os.getenv("NEXORA_QUEUE_REGION","fra1")
CHUNK=1024*1024

async def read_manifest(job_id:str)->dict:
    try:
        result=await blob.get_blob(f"music-jobs/{job_id}.json",access="private")
        return json.loads(result.body.decode("utf-8"))
    except Exception:
        return {}

async def write_manifest(job_id:str,manifest:dict)->None:
    manifest["updated_at"]=time.time()
    await blob.put_blob(f"music-jobs/{job_id}.json",json.dumps(manifest,ensure_ascii=False).encode("utf-8"),
        access="private",content_type="application/json",allow_overwrite=True,cache_control_max_age=60)

async def read_chunks(path:Path)->AsyncIterator[bytes]:
    with path.open("rb") as f:
        while True:
            chunk=await asyncio.to_thread(f.read,CHUNK)
            if not chunk: break
            yield chunk

async def download_input(pathname:str,destination:Path)->None:
    destination.parent.mkdir(parents=True,exist_ok=True)
    total=0
    async with blob.stream_blob(pathname,access="private") as download:
        with destination.open("wb") as out:
            async for chunk in download:
                total+=len(chunk)
                if total>600*1024*1024: raise ValueError("El archivo supera el límite de 600 MB.")
                await asyncio.to_thread(out.write,chunk)
    if total<1024: raise ValueError("El archivo de origen está vacío o no es válido.")

def register_local_job(job_id:str,payload:dict)->None:
    with conn() as c:
        c.execute("INSERT OR REPLACE INTO jobs(id,status,stage,request_json,created,updated) VALUES(?,?,?,?,?,?)",
          (job_id,"queued","queued",json.dumps(payload),time.time(),time.time()))
        c.commit()

def local_job(job_id:str)->dict:
    with conn() as c:
        row=c.execute("SELECT status,stage,result_json,error FROM jobs WHERE id=?",(job_id,)).fetchone()
    if not row:return {"status":"failed","error":"No se encontró el trabajo local."}
    return {"status":row["status"],"stage":row["stage"],
      "result":json.loads(row["result_json"]) if row["result_json"] else None,"error":row["error"]}

def content_type(name:str)->str:
    ext=Path(name).suffix.lower()
    return {".wav":"audio/wav",".mp3":"audio/mpeg",".mid":"audio/midi",".txt":"text/plain"}.get(ext,"application/octet-stream")

async def handle_job(payload:dict)->None:
    job_id=str(payload.get("job_id") or "")
    pathname=str(payload.get("input_pathname") or "")
    if not job_id or not pathname.startswith("music-uploads/"):
        raise ValueError("Mensaje de cola incompleto o ruta de audio no válida.")
    manifest=await read_manifest(job_id)
    if manifest.get("status")=="completed":
        print(f"Job {job_id} already completed; skipping duplicate delivery.")
        return
    manifest.update({"id":job_id,"status":"processing","stage":"audio_ingest","error":None})
    await write_manifest(job_id,manifest)
    incoming=DATA/"incoming"/f"{job_id}.source"
    try:
        await download_input(pathname,incoming)
    except Exception as exc:
        manifest.update({"status":"failed","stage":"audio_ingest","error":str(exc)[:1000]})
        await write_manifest(job_id,manifest)
        return
    payload["local_input_path"]=str(incoming)
    register_local_job(job_id,payload)
    await asyncio.to_thread(run_job,job_id,payload)
    local=local_job(job_id)
    if local["status"]!="completed" or not local.get("result"):
        manifest.update({"status":"failed","stage":local.get("stage","failed"),"error":local.get("error") or "El procesador no pudo completar el trabajo."})
        await write_manifest(job_id,manifest)
        return
    result=local["result"]
    delivery=DATA/"jobs"/job_id/"delivery"
    uploaded=[]
    for item in result.get("files",[]):
        name=Path(str(item.get("name",""))).name
        source=delivery/name
        if not source.is_file(): continue
        target=f"music-results/{job_id}/{name}"
        uploaded_blob=await blob.put_blob(target,read_chunks(source),access="private",
          content_length=source.stat().st_size,content_type=content_type(name),allow_overwrite=True)
        uploaded.append({"name":name,"size":source.stat().st_size,"pathname":uploaded_blob.pathname})
    if not uploaded:
        raise RuntimeError("El trabajo terminó sin archivos de entrega que se pudieran subir.")
    result["files"]=uploaded
    manifest.update({"status":"completed","stage":"delivery","result":result,"error":None})
    await write_manifest(job_id,manifest)
    print(f"Job {job_id} completed with {len(uploaded)} private deliverables.")

async def main():
    queue=QueueClient(region=REGION)
    stop=asyncio.Event()
    loop=asyncio.get_running_loop()
    for sig in (signal.SIGTERM,signal.SIGINT):
        loop.add_signal_handler(sig,stop.set)
    print(f"Nexora audio daemon online · topic={TOPIC} · region={REGION}")
    while not stop.is_set():
        try:
            found=False
            async for delivery in queue.poll(TOPIC,GROUP,limit=1,lease_duration=3600):
                found=True
                async with delivery as message:
                    await handle_job(message.payload)
            if not found:
                try: await asyncio.wait_for(stop.wait(),timeout=2.0)
                except asyncio.TimeoutError: pass
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"Queue poll/worker error: {exc}")
            try: await asyncio.wait_for(stop.wait(),timeout=5.0)
            except asyncio.TimeoutError: pass
    print("Nexora audio daemon stopped cleanly.")

if __name__=="__main__":
    asyncio.run(main())
