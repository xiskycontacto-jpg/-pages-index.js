from __future__ import annotations
import os, json, uuid, shutil, sqlite3, subprocess, threading, time, math
from pathlib import Path
from typing import Any
import requests
from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import FileResponse
from production import build_arrangement, render_midi

DATA=Path(os.getenv("DATA_DIR","/data")); DATA.mkdir(parents=True,exist_ok=True)
DB=DATA/"jobs.sqlite3"
TOKEN=os.getenv("AUDIO_WORKER_TOKEN","")
BASE_URL=os.getenv("WORKER_PUBLIC_URL","").rstrip("/")
app=FastAPI(title="Nexora Audio Worker",version="0.2.0")
def conn():
    c=sqlite3.connect(DB,timeout=30); c.row_factory=sqlite3.Row
    c.execute("""CREATE TABLE IF NOT EXISTS jobs(
      id TEXT PRIMARY KEY,status TEXT NOT NULL,stage TEXT NOT NULL,
      request_json TEXT NOT NULL,result_json TEXT,error TEXT,
      created REAL NOT NULL,updated REAL NOT NULL)""")
    c.commit(); return c

def auth(value):
    if not TOKEN or value!=f"Bearer {TOKEN}":
        raise HTTPException(401,"Unauthorized")

def update(job_id,status=None,stage=None,result=None,error=None):
    with conn() as c:
        row=c.execute("SELECT * FROM jobs WHERE id=?",(job_id,)).fetchone()
        if not row: return
        c.execute("UPDATE jobs SET status=?,stage=?,result_json=?,error=?,updated=? WHERE id=?",
          (status or row["status"],stage or row["stage"],
           json.dumps(result) if result is not None else row["result_json"],
           error,row["updated"] if status is None and stage is None and result is None and error is None else time.time(),job_id))
        c.commit()

def run_job(job_id, payload):
    folder=DATA/"jobs"/job_id; folder.mkdir(parents=True,exist_ok=True)
    source=folder/"source"
    try:
        update(job_id,"processing","audio_ingest")
        r=requests.get(payload["input_url"],headers={"Authorization":f"Bearer {TOKEN}"},stream=True,timeout=(20,180))
        r.raise_for_status()
        total=0
        with source.open("wb") as out:
            for chunk in r.iter_content(1024*1024):
                if chunk:
                    total+=len(chunk)
                    if total>600*1024*1024: raise RuntimeError("Audio exceeds 600 MB worker limit")
                    out.write(chunk)
        if total<1024: raise RuntimeError("Input file is empty or invalid")
        update(job_id,"processing","audio_validation")
        probe=subprocess.run(["ffprobe","-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",str(source)],capture_output=True,text=True,timeout=30)
        if probe.returncode: raise RuntimeError("FFmpeg could not read the uploaded audio/video")
        duration=float(probe.stdout.strip() or 0)
        if duration<=0 or duration>3600: raise RuntimeError("Audio duration must be between 1 second and 60 minutes")
        wav=folder/"source.wav"
        subprocess.run(["ffmpeg","-y","-i",str(source),"-vn","-ac","2","-ar","44100","-c:a","pcm_s24le",str(wav)],check=True,capture_output=True,timeout=600)
        final=folder/"delivery"; final.mkdir(exist_ok=True)
        shutil.copy2(wav,final/"original_source.wav")
        update(job_id,"processing","stem_separation")
        outdir=folder/"stems"
        candidates=[]
        separation_error=None
        try:
            subprocess.run(["python","-m","demucs.separate","-n","htdemucs","-o",str(outdir),str(wav)],check=True,capture_output=True,text=True,timeout=7200)
            candidates=list(outdir.rglob("*.wav"))
            if not candidates:
                separation_error="Demucs finished without producing stems"
        except Exception as exc:
            separation_error=str(exc)[:1000]
        for stem in candidates:
            shutil.copy2(stem,final/stem.name)
        update(job_id,"processing","arrangement")
        bpm=max(50,min(140,int(payload.get("bpm",76))))
        duration_bars=math.ceil(duration/(240.0/bpm))
        bars=payload.get("bars") or min(128,max(4,duration_bars))
        arrangement=build_arrangement(final,bpm=bpm,
            progression=payload.get("chord_progression"),bars=bars)
        render_info={"status":"midi_only"}
        if arrangement.get("midi_path"):
            render_info=render_midi(Path(arrangement["midi_path"]),final/"instrumental_bed.wav")
        mix_info={"status":"not_rendered"}
        vocal_candidates=[p for p in final.glob("*.wav") if p.stem.lower()=="vocals"]
        instrumental=final/"instrumental_bed.wav"
        if render_info.get("status")=="rendered" and vocal_candidates:
            update(job_id,"processing","mixing")
            mixed=final/"arrangement_preview.wav"
            subprocess.run(["ffmpeg","-y","-i",str(vocal_candidates[0]),"-i",str(instrumental),
                "-filter_complex","[0:a]volume=1.0[v];[1:a]volume=0.62[m];[v][m]amix=inputs=2:duration=longest:normalize=0[out]",
                "-map","[out]","-ar","48000","-c:a","pcm_s24le",str(mixed)],check=True,capture_output=True,timeout=900)
            mix_info={"status":"preview_rendered","voice_source":"Demucs vocals stem","arrangement":"generated MIDI via FluidSynth"}
        update(job_id,"processing","mastering")
        mastered=final/"reference_master.wav"
        master_input=final/"arrangement_preview.wav" if (final/"arrangement_preview.wav").exists() else wav
        subprocess.run(["ffmpeg","-y","-i",str(master_input),"-af","loudnorm=I=-16:TP=-1.0:LRA=11","-ar","48000","-c:a","pcm_s24le",str(mastered)],check=True,capture_output=True,timeout=900)
        update(job_id,"processing","delivery")
        files=[]
        for p in sorted(final.iterdir()):
            if p.is_file() and p.suffix.lower() in {".wav",".mid"}:
                files.append({"name":p.name,"size":p.stat().st_size,"url":f"{BASE_URL}/files/{job_id}/{p.name}"})
        result={"duration_seconds":duration,"source_sample_rate":44100,"preserve_original_voice":True,
          "original_source":"original_source.wav","stems":[f["name"] for f in files if f["name"] not in {"reference_master.wav","arrangement.mid","original_source.wav"}],
          "files":files,"arrangement":arrangement,"stem_separation":{"status":"completed" if candidates else "unavailable","error":separation_error},"instrument_render":render_info,"mix":mix_info,
          "mastering_status":"loudness_normalized_reference_only"}
        update(job_id,"completed","delivery",result)
    except Exception as e:
        update(job_id,"failed","failed",error=str(e)[:2000])

@app.get("/health")
def health():
    return {"ok":True,"worker":"nexora-audio-worker","demucs":"htdemucs",
      "midi_engine":"pretty_midi" if __import__("production").pretty_midi else "not_installed",
      "fluidsynth":bool(shutil.which("fluidsynth")),
      "soundfont_configured":bool(os.getenv("NEXORA_SOUNDFONT_PATH")),"storage":str(DATA)}

@app.post("/jobs",status_code=202)
def create_job(payload:dict,authorization:str|None=Header(default=None)):
    auth(authorization)
    job_id=str(payload.get("job_id") or uuid.uuid4())
    try: uuid.UUID(job_id)
    except ValueError: raise HTTPException(400,"job_id must be a UUID")
    if not payload.get("input_url","").startswith("https://"): raise HTTPException(400,"HTTPS input_url required")
    with conn() as c:
        existing=c.execute("SELECT id FROM jobs WHERE id=?",(job_id,)).fetchone()
        if existing: return {"job_id":job_id,"stage":"queued","status":"already_exists"}
        c.execute("INSERT INTO jobs(id,status,stage,request_json,created,updated) VALUES(?,?,?,?,?,?)",
          (job_id,"queued","queued",json.dumps(payload),time.time(),time.time())); c.commit()
    threading.Thread(target=run_job,args=(job_id,payload),daemon=True).start()
    return {"job_id":job_id,"stage":"queued","status":"queued"}

@app.get("/jobs/{job_id}")
def job_status(job_id:str,authorization:str|None=Header(default=None)):
    auth(authorization)
    with conn() as c: row=c.execute("SELECT * FROM jobs WHERE id=?",(job_id,)).fetchone()
    if not row: raise HTTPException(404,"Job not found")
    return {"job_id":row["id"],"status":row["status"],"stage":row["stage"],
      "result":json.loads(row["result_json"]) if row["result_json"] else None,"error":row["error"]}

@app.get("/files/{job_id}/{filename}")
def get_file(job_id:str,filename:str,authorization:str|None=Header(default=None)):
    auth(authorization)
    base=(DATA/"jobs"/job_id/"delivery").resolve()
    target=(base/filename).resolve()
    if base not in target.parents or not target.is_file(): raise HTTPException(404,"File not found")
    media="audio/midi" if target.suffix.lower()==".mid" else "audio/wav"
    return FileResponse(target,filename=target.name,media_type=media)
