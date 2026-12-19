FROM python:3.11-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 DATA_DIR=/data
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fluidsynth libfluidsynth3 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py production.py ./
RUN python -m py_compile app.py production.py && python -c "from pathlib import Path; from tempfile import mkdtemp; from production import build_arrangement; r=build_arrangement(Path(mkdtemp()), bpm=76, bars=8); assert r['status']=='midi_ready' and len(r['tracks'])==4"
RUN mkdir -p /data
EXPOSE 8000
CMD ["uvicorn","app:app","--host","0.0.0.0","--port","8000"]
