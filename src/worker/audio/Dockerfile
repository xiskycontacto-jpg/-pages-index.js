FROM python:3.11-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 DATA_DIR=/data NEXORA_SOUNDFONT_PATH=/usr/share/sounds/sf3/FluidR3Mono_GM.sf3
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fluidsynth libfluidsynth3 fluidr3mono-gm-soundfont && rm -rf /var/lib/apt/lists/*
WORKDIR /app
# Build-time verification imports the queue/blob daemon and renders a five-track WAV.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py production.py daemon.py ./
RUN test -s "$NEXORA_SOUNDFONT_PATH" && python -m py_compile app.py production.py daemon.py && python -c "import daemon; from pathlib import Path; from tempfile import mkdtemp; from production import build_arrangement, render_midi; d=Path(mkdtemp()); r=build_arrangement(d, bpm=72, progression=['Bm','G','D','A'], bars=8); assert r['status']=='midi_ready' and len(r['tracks'])==5; assert render_midi(Path(r['midi_path']),d/'smoke.wav')['status']=='rendered'"
RUN mkdir -p /data
CMD ["python","daemon.py"]
