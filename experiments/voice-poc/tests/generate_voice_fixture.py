"""Create a 48 kHz WAV fixture for Chromium's fake microphone input."""

import asyncio
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

from model_smoke import MODEL_PATH, VOICES_PATH, VOICE, ensure_file, synthesize, MODEL_URL, VOICES_URL


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python tests/generate_voice_fixture.py OUTPUT.wav")

    ensure_file(MODEL_URL, MODEL_PATH)
    ensure_file(VOICES_URL, VOICES_PATH)
    kokoro = Kokoro(str(MODEL_PATH), str(VOICES_PATH))
    audio, sample_rate = asyncio.run(synthesize(kokoro))

    target_rate = 48000
    target_length = round(len(audio) * target_rate / sample_rate)
    source_positions = np.arange(len(audio), dtype=np.float64)
    target_positions = np.linspace(0, len(audio) - 1, target_length)
    resampled = np.interp(target_positions, source_positions, audio).astype(np.float32)

    # A quiet tail lets Silero VAD and Smart Turn close the test utterance.
    silence = np.zeros(round(target_rate * 2.0), dtype=np.float32)
    fixture = np.concatenate([resampled, silence])

    output = Path(sys.argv[1])
    output.parent.mkdir(parents=True, exist_ok=True)
    sf.write(output, fixture, target_rate, subtype="PCM_16")
    print(f"Generated {output}: {len(fixture) / target_rate:.2f}s at {target_rate} Hz, voice={VOICE}")


if __name__ == "__main__":
    main()
