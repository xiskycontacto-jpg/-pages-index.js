"""Optional real-model smoke test: local Kokoro Spanish TTS -> Whisper Tiny STT.

This test is isolated from the fast transport-only CI workflow.

Downloads open model weights from their public release/model repositories.
No paid API, hosted inference, patient data, or GPU is used.
"""

import asyncio
import os
import time
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
import requests
import soundfile as sf
from faster_whisper import WhisperModel
from kokoro_onnx import Kokoro

TEXT = "Hola, soy Nexora. Te escucho y puedo ayudarte."
VOICE = "ef_dora"
LANGUAGE = "es"
CACHE = Path.home() / ".cache" / "pipecat" / "kokoro-onnx"
MODEL_PATH = CACHE / "kokoro-v1.0.onnx"
VOICES_PATH = CACHE / "voices-v1.0.bin"
MODEL_URL = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx"
VOICES_URL = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin"


def ensure_file(url: str, destination: Path) -> None:
    if destination.exists():
        return
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = destination.with_suffix(destination.suffix + ".part")
    with requests.get(url, stream=True, timeout=300) as response:
        response.raise_for_status()
        with temporary.open("wb") as output:
            for chunk in response.iter_content(chunk_size=1024 * 1024):
                if chunk:
                    output.write(chunk)
    temporary.replace(destination)


async def synthesize(kokoro: Kokoro) -> tuple[np.ndarray, int]:
    chunks = []
    sample_rate = 0
    async for audio, rate in kokoro.create_stream(
        TEXT,
        voice=VOICE,
        speed=1.0,
        lang=LANGUAGE,
    ):
        if len(audio):
            chunks.append(audio)
            sample_rate = rate
    if not chunks or not sample_rate:
        raise RuntimeError("Kokoro returned no audio")
    return np.concatenate(chunks).astype(np.float32), sample_rate


def main() -> None:
    ensure_file(MODEL_URL, MODEL_PATH)
    ensure_file(VOICES_URL, VOICES_PATH)

    started = time.monotonic()
    kokoro = Kokoro(str(MODEL_PATH), str(VOICES_PATH))
    audio, sample_rate = asyncio.run(synthesize(kokoro))
    tts_seconds = time.monotonic() - started

    if sample_rate != 24000:
        raise AssertionError(f"Unexpected Kokoro sample rate: {sample_rate}")
    if audio.size < sample_rate // 2:
        raise AssertionError("Kokoro audio is unexpectedly short")

    with TemporaryDirectory() as temporary:
        audio_path = Path(temporary) / "nexora-spanish-smoke.wav"
        sf.write(audio_path, audio, sample_rate)

        started = time.monotonic()
        whisper = WhisperModel("tiny", device="cpu", compute_type="int8")
        segments, info = whisper.transcribe(
            str(audio_path),
            language=LANGUAGE,
            task="transcribe",
            beam_size=1,
            vad_filter=False,
            condition_on_previous_text=False,
            hotwords="Nexora",
            initial_prompt="La marca se escribe Nexora. Conversación en castellano.",
        )
        transcript = " ".join(segment.text.strip() for segment in segments).strip()
        stt_seconds = time.monotonic() - started

    normalized = transcript.casefold()
    if "hola" not in normalized or "nexora" not in normalized:
        raise AssertionError(f"Whisper did not recover the Spanish greeting and brand name: {transcript!r}")

    print(f"Kokoro voice: {VOICE}; language: {LANGUAGE}; sample rate: {sample_rate}")
    print(f"Generated audio: {len(audio) / sample_rate:.2f}s in {tts_seconds:.2f}s")
    print(f"Whisper detected: {info.language} ({info.language_probability:.2f})")
    print(f"Transcript: {transcript}")
    print(f"Whisper load + transcription: {stt_seconds:.2f}s")
    print("LOCAL_MODEL_SMOKE=PASS")


if __name__ == "__main__":
    if os.getenv("NEXORA_RUN_MODEL_SMOKE") != "1":
        raise SystemExit("Set NEXORA_RUN_MODEL_SMOKE=1 to download and run local model weights.")
    main()
