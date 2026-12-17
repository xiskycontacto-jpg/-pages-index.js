"""Isolated Nexora voice lab: local Spanish STT -> scripted reply -> local TTS.

No LLM, external inference API, patient data, or production integration is used.
The first conversational run downloads local model files and can be CPU-intensive.
"""

import logging
import os
import re

from pipecat.audio.vad.silero import SileroVADAnalyzer
from pipecat.audio.vad.vad_analyzer import VADParams
from pipecat.frames.frames import Frame, TranscriptionFrame, TTSSpeakFrame
from pipecat.pipeline.pipeline import Pipeline
from pipecat.pipeline.worker import PipelineWorker
from pipecat.processors.frame_processor import FrameDirection, FrameProcessor
from pipecat.runner.run import main
from pipecat.runner.types import RunnerArguments
from pipecat.runner.utils import create_transport
from pipecat.services.kokoro.tts import KokoroTTSService
from pipecat.services.whisper.stt import WhisperSTTService
from pipecat.transcriptions.language import Language
from pipecat.transports.base_transport import TransportParams
from pipecat.workers.runner import WorkerRunner

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("nexora-voice-lab")


def build_test_reply(transcript: str) -> str:
    """Return a short deterministic Spanish reply; this is deliberately not an LLM."""
    cleaned = re.sub(r"\s+", " ", transcript).strip()
    normalized = cleaned.casefold()
    if not cleaned:
        return "No he podido reconocer lo que has dicho. ¿Puedes repetirlo?"
    if re.search(r"\b(hola|buenas|buenos días|buenas tardes)\b", normalized):
        return "Hola. Soy Nexora. Te escucho. ¿En qué puedo ayudarte?"
    if re.search(r"\b(cita|reservar|reserva)\b", normalized):
        return "Puedo ayudarte a solicitar una cita. Dime qué día y qué horario te viene bien."
    if re.search(r"\b(precio|cuesta|presupuesto)\b", normalized):
        return "Puedo orientarte sobre precios. Dime qué servicio te interesa."
    if re.search(r"\b(gracias|muchas gracias)\b", normalized):
        return "De nada. Cuando quieras, seguimos."
    return (
        f"Te he entendido decir: {cleaned}. "
        "Esta es una respuesta de prueba local. Todavía no estoy conectada "
        "a un modelo de inteligencia artificial."
    )


class ScriptedVoiceResponder(FrameProcessor):
    """Turn final Spanish transcripts into spoken test replies."""

    async def process_frame(self, frame: Frame, direction: FrameDirection):
        await super().process_frame(frame, direction)
        if isinstance(frame, TranscriptionFrame):
            transcript = frame.text.strip()
            if transcript:
                reply = build_test_reply(transcript)
                logger.info("USER_TRANSCRIPT=%s", transcript)
                logger.info("SCRIPTED_REPLY=%s", reply)
                await self.push_frame(
                    TTSSpeakFrame(reply, append_to_context=False),
                    FrameDirection.DOWNSTREAM,
                )
        await self.push_frame(frame, direction)


async def bot(runner_args: RunnerArguments):
    """Start either the AI-free transport test or the local Spanish voice lab."""
    mode = os.getenv("NEXORA_VOICE_MODE", "conversation").strip().lower()
    if mode == "loopback":
        transport_params = {
            "webrtc": lambda: TransportParams(
                audio_in_enabled=True,
                audio_out_enabled=True,
                video_in_enabled=False,
                video_out_enabled=False,
            ),
        }
    else:
        transport_params = {
            "webrtc": lambda: TransportParams(
                audio_in_enabled=True,
                audio_out_enabled=True,
                video_in_enabled=False,
                video_out_enabled=False,
                vad_analyzer=SileroVADAnalyzer(
                    params=VADParams(
                        confidence=0.65,
                        start_secs=0.2,
                        stop_secs=0.55,
                        min_volume=0.4,
                    )
                ),
            ),
        }
    transport = await create_transport(runner_args, transport_params)

    if mode == "loopback":
        # CI isolates WebRTC transport behavior from model downloads/inference.
        pipeline = Pipeline([transport.input(), transport.output()])
    elif mode == "conversation":
        # Whisper's multilingual tiny model is explicitly pinned to Spanish and CPU.
        # First use downloads weights into the local model cache.
        stt = WhisperSTTService(
            settings=WhisperSTTService.Settings(
                model=os.getenv("NEXORA_WHISPER_MODEL", "tiny"),
                language=Language.ES,
                no_speech_prob=0.4,
            ),
            device="cpu",
            compute_type="int8",
            audio_passthrough=False,
        )
        # Kokoro is local TTS; ef_dora is its Spanish female voice.
        tts = KokoroTTSService(
            settings=KokoroTTSService.Settings(
                voice=os.getenv("NEXORA_KOKORO_VOICE", "ef_dora"),
                language=Language.ES,
                speed=1.0,
            )
        )
        responder = ScriptedVoiceResponder()
        pipeline = Pipeline(
            [
                transport.input(),
                stt,
                responder,
                tts,
                transport.output(),
            ]
        )
    else:
        raise ValueError("NEXORA_VOICE_MODE must be 'conversation' or 'loopback'")

    worker = PipelineWorker(pipeline)
    runner = WorkerRunner(handle_sigint=runner_args.handle_sigint)
    await runner.add_workers(worker)

    @transport.event_handler("on_client_connected")
    async def on_client_connected(transport, client):
        logger.info("WebRTC client connected; voice mode=%s", mode)

    @transport.event_handler("on_client_disconnected")
    async def on_client_disconnected(transport, client):
        logger.info("WebRTC client disconnected")
        await runner.cancel()

    await runner.run()


if __name__ == "__main__":
    main()
