from __future__ import annotations
import os, json, uuid, shutil, sqlite3, subprocess, threading, time, math
from pathlib import Path
from typing import Any
import requests
from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import FileResponse
from production import build_arrangement, render_midi, find_soundfont

DATA=Path(os.getenv("DATA_DIR","/data")); DATA.mkdir(parents=True,exist_ok=True)
DB=DATA/"jobs.sqlite3"
TOKEN=os.getenv("AUDIO_WORKER_TOKEN","")
BASE_URL=os.getenv("WORKER_PUBLIC_URL","").rstrip("/")
app=FastAPI(title="Nexora Audio Worker",version="0.3.0")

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

def ffmpeg_run(args, timeout=1200):
    return subprocess.run(["ffmpeg","-y",*args],check=True,capture_output=True,text=True,timeout=timeout)

def run_job(job_id, payload):
    folder=DATA/"jobs"/job_id; folder.mkdir(parents=True,exist_ok=True)
    source=folder/"source"
    try:
        update(job_id,"processing","audio_ingest")
        total=0
        if payload.get("local_input_path"):
            local_source=Path(payload["local_input_path"])
            if not local_source.is_file(): raise RuntimeError("Downloaded private input is missing")
            shutil.copy2(local_source,source)
            total=source.stat().st_size
        else:
            r=requests.get(payload["input_url"],headers={"Authorization":f"Bearer {TOKEN}"},stream=True,timeout=(20,180))
            r.raise_for_status()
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
        ffmpeg_run(["-i",str(source),"-vn","-ac","2","-ar","44100","-c:a","pcm_s24le",str(wav)],600)
        final=folder/"delivery"; final.mkdir(exist_ok=True)
        shutil.copy2(wav,final/"original_source.wav")

        # Keep separation failure isolated: the source and arrangement remain deliverable.
        update(job_id,"processing","stem_separation")
        outdir=folder/"stems"; candidates=[]; separation_error=None
        try:
            subprocess.run(["python","-m","demucs.separate","-n","htdemucs","-o",str(outdir),str(wav)],
                           check=True,capture_output=True,text=True,timeout=7200)
            candidates=list(outdir.rglob("*.wav"))
            if not candidates: separation_error="Demucs finished without producing stems"
        except Exception as exc:
            separation_error=str(exc)[:1200]
        for stem in candidates:
            shutil.copy2(stem,final/stem.name)

        update(job_id,"processing","arrangement")
        bpm=max(50,min(140,int(payload.get("bpm",72))))
        duration_bars=math.ceil(duration/(240.0/bpm))
        bars=payload.get("bars") or min(128,max(4,duration_bars))
        arrangement=build_arrangement(final,bpm=bpm,
            progression=payload.get("chord_progression") or ["Bm","G","D","A"],bars=bars)
        render_info={"status":"midi_only"}
        if arrangement.get("midi_path"):
            render_info=render_midi(Path(arrangement["midi_path"]),final/"instrumental_bed.wav")

        vocal_candidates=[p for p in final.glob("*.wav") if p.stem.lower()=="vocals"]
        mix_info={"status":"not_rendered","reason":"vocal_stem_or_instrumental_unavailable"}
        if render_info.get("status")=="rendered" and vocal_candidates:
            update(job_id,"processing","mixing")
            vocal=vocal_candidates[0]
            instrumental=final/"instrumental_bed.wav"
            mixed=final/"final_mix.wav"
            # Preserve the separated original vocal; place the sampled arrangement underneath.
            ffmpeg_run(["-i",str(vocal),"-i",str(instrumental),
              "-filter_complex",
              "[0:a]highpass=f=75,acompressor=threshold=0.10:ratio=2.2:attack=12:release=180,volume=1.15[v];"
              "[1:a]volume=0.58[m];[v][m]amix=inputs=2:duration=first:dropout_transition=2:normalize=0[out]",
              "-map","[out]","-ar","48000","-c:a","pcm_s24le",str(mixed)],1200)
            mix_info={"status":"mixed","voice_source":"Demucs isolated original vocal","arrangement":"FluidSynth sampled instruments"}
        elif render_info.get("status")=="rendered":
            # Never mistake a full mix for an isolated vocal. This is a clearly named reference preview.
            preview=final/"original_plus_instrumental_preview.wav"
            ffmpeg_run(["-i",str(wav),"-i",str(final/"instrumental_bed.wav"),
              "-filter_complex","[0:a]volume=0.82[a];[1:a]volume=0.35[b];[a][b]amix=inputs=2:duration=first:normalize=0[out]",
              "-map","[out]","-ar","48000","-c:a","pcm_s24le",str(preview)],1200)
            mix_info={"status":"reference_preview_only","reason":"Demucs did not provide an isolated vocal stem"}

        update(job_id,"processing","mastering")
        master_input=final/"final_mix.wav"
        master_status="mastered_mix"
        if not master_input.exists():
            master_input=final/"original_plus_instrumental_preview.wav"
            master_status="reference_preview_mastered"
        if not master_input.exists():
            master_input=wav
            master_status="original_reference_normalized"
        mastered=final/"reference_master.wav"
        ffmpeg_run(["-i",str(master_input),"-af",
          "highpass=f=28,acompressor=threshold=0.125:ratio=1.7:attack=25:release=220,loudnorm=I=-14:TP=-1.0:LRA=11",
          "-ar","48000","-c:a","pcm_s24le",str(mastered)],1200)
        mp3_source=mastered
        ffmpeg_run(["-i",str(mp3_source),"-codec:a","libmp3lame","-b:a","320k",str(final/"delivery_320.mp3")],1200)

        # Include the soundfont's MIT notice alongside generated audio files.
        notice=Path("/usr/share/doc/fluidr3mono-gm-soundfont/copyright")
        if notice.is_file():
            shutil.copy2(notice,final/"SOUNDFONT_LICENSE_NOTICE.txt")
        update(job_id,"processing","delivery")
        files=[]
        for p in sorted(final.iterdir()):
            if p.is_file() and p.suffix.lower() in {".wav",".mid",".mp3",".txt"}:
                files.append({"name":p.name,"size":p.stat().st_size})
        result={"duration_seconds":duration,"source_sample_rate":44100,"preserve_original_voice":True,
          "original_source":"original_source.wav",
          "stems":[f["name"] for f in files if f["name"].lower().startswith(("vocals","drums","bass","other"))],
          "files":files,"arrangement":arrangement,
          "stem_separation":{"status":"completed" if any(p.stem.lower()=="vocals" for p in candidates) else "unavailable","error":separation_error},
          "instrument_render":render_info,"mix":mix_info,"mastering_status":master_status,
          "soundfont":render_info.get("soundfont"),"delivery_mp3":"delivery_320.mp3"}
        update(job_id,"completed","delivery",result)
    except Exception as e:
        update(job_id,"failed","failed",error=str(e)[:2000])

@app.get("/health")
def health():
    return {"ok":True,"worker":"nexora-audio-worker","demucs":"htdemucs",
      "midi_engine":"pretty_midi" if __import__("production").pretty_midi else "not_installed",
      "fluidsynth":bool(shutil.which("fluidsynth")),
      "soundfont":Path(find_soundfont()).name if find_soundfont() else None,
      "storage":str(DATA)}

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
    suffix=target.suffix.lower()
    media="audio/midi" if suffix==".mid" else ("audio/mpeg" if suffix==".mp3" else ("text/plain" if suffix==".txt" else "audio/wav"))
    return FileResponse(target,filename=target.name,media_type=media)
