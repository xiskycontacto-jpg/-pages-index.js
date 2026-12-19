# Nexora Audio Worker

Container service for asynchronous audio preparation and source separation.

## What this first worker does
- Authenticates every request with `AUDIO_WORKER_TOKEN`.
- Downloads the source from Nexora's private authenticated file endpoint.
- Validates and converts audio/video input with FFmpeg.
- Separates stems with Demucs `htdemucs` (vocals, drums, bass, other).
- Produces a loudness-normalized reference master of the original audio.
- Persists job metadata in SQLite and output files under `DATA_DIR`.

## Important limitations
This is the first functional processing stage, not a complete music production studio:
- Instrumental arrangement generation, harmony creation, mixing stems, and final commercial mastering are not implemented.
- Output files currently live on the worker's persistent volume and are served behind the worker token. A production deployment must connect durable object storage and a user-authorized download flow.
- CPU Demucs can be slow. Use a persistent disk and a worker with enough RAM/CPU; GPU is recommended for practical turnaround.
- Do not deploy with an ephemeral filesystem if jobs must survive restarts.

## Deploy
Build the Dockerfile as a container on a host that supports persistent volumes.
Set:
- `AUDIO_WORKER_TOKEN`: same high-entropy secret configured in Nexora Vercel.
- `WORKER_PUBLIC_URL`: public HTTPS base URL of this worker.
- `DATA_DIR`: persistent mounted directory (default `/data`).

Health check: `GET /health`.
Job creation: authenticated `POST /jobs`.
Status: authenticated `GET /jobs/{job_id}`.
Download: authenticated `GET /files/{job_id}/{filename}`.

The worker must be reachable over HTTPS. Never expose the token in browser code.
