"""Isolated Nexora voice lab: local Spanish STT -> scripted reply -> local TTS.

The responder stays scripted by default. An optional fail-closed adapter can call
Nexora's existing strictly-free API when explicitly enabled on the voice host.
The first conversational run downloads local model files and can be CPU-intensive.
"""

import logging
import os
import re

from pipecat.audio.vad.silero import SileroVADAnalyzer
from pipecat.frames.frames import Frame, TTSSpeakFrame
from pipecat.pipeline.pipeline import Pipeline
from pipecat.pipeline.worker import PipelineWorker
from pipecat.processors.aggregators.llm_context import LLMContext
from pipecat.processors.aggregators.llm_response_universal import (
    LLMContextAggregatorPair,
    LLMUserAggregatorParams,
)
from pipecat.processors.frame_processor import FrameDirection, FrameProcessor
from pipecat.runner.run import main
from pipecat.runner.types import RunnerArguments
from pipecat.runner.utils import create_transport
from pipecat.services.kokoro.tts import KokoroTTSService
from pipecat.services.whisper.stt import WhisperSTTService
from pipecat.transcriptions.language import Language
from pipecat.transports.base_transport import TransportParams
from pipecat.workers.runner import WorkerRunner

from nexora_conversa import FreeNexoraAPIResponder, NexoraConversationError, voice_llm_enabled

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


def build_local_voice_settings():
    """Return explicit Spanish CPU STT and Spanish TTS settings without loading models."""
    stt_settings = WhisperSTTService.Settings(
        model=os.getenv("NEXORA_WHISPER_MODEL", "tiny"),
        language=Language.ES,
        no_speech_prob=0.4,
        hotwords="Nexora",
        initial_prompt="La marca se escribe Nexora. Conversación en castellano.",
    )
    tts_settings = KokoroTTSService.Settings(
        voice=os.getenv("NEXORA_KOKORO_VOICE", "ef_dora"),
        language=Language.ES,
        speed=1.0,
    )
    return stt_settings, tts_settings


def build_turn_aggregators():
    """Create the VAD-backed user and assistant context aggregators."""
    context = LLMContext()
    user_aggregator, assistant_aggregator = LLMContextAggregatorPair(
        context,
        user_params=LLMUserAggregatorParams(
            vad_analyzer=SileroVADAnalyzer(),
        ),
    )
    return context, user_aggregator, assistant_aggregator


class ScriptedVoiceResponder(FrameProcessor):
    """Use Nexora's guarded free API only when explicitly enabled; otherwise stay scripted."""

    def __init__(self):
        super().__init__()
        self.api_responder = (
            FreeNexoraAPIResponder(os.getenv("NEXORA_CONVERSA_MODE", "discovery"))
            if voice_llm_enabled() else None
        )

    async def speak(self, transcript: str):
        if self.api_responder:
            try:
                reply = await self.api_responder.reply(transcript)
                logger.info("NEXORA_API_REPLY_VERIFIED model=meta/muse-ember-1.1:free cost=0")
            except NexoraConversationError as error:
                # Never disguise a failed AI turn as a scripted intelligent response.
                logger.warning("NEXORA_API_TURN_UNAVAILABLE reason=%s", str(error)[:180])
                reply = "Ahora mismo no puedo acceder a la conversación inteligente. Inténtalo de nuevo más tarde."
        else:
            reply = build_test_reply(transcript)
            logger.info("USER_TRANSCRIPT=%s", transcript)
            logger.info("SCRIPTED_REPLY=%s", reply)
        await self.queue_frame(
            TTSSpeakFrame(reply, append_to_context=False),
            FrameDirection.DOWNSTREAM,
        )

    async def process_frame(self, frame: Frame, direction: FrameDirection):
        await super().process_frame(frame, direction)
        await self.push_frame(frame, direction)


async def bot(runner_args: RunnerArguments):
    """Start either the AI-free transport test or the local Spanish voice lab."""
    mode = os.getenv("NEXORA_VOICE_MODE", "conversation").strip().lower()
    transport_params = {
        "webrtc": lambda: TransportParams(
            audio_in_enabled=True,
            audio_out_enabled=True,
            video_in_enabled=False,
            video_out_enabled=False,
        ),
    }
    transport = await create_transport(runner_args, transport_params)

    if mode == "loopback":
        # CI isolates WebRTC transport behavior from model downloads/inference.
        pipeline = Pipeline([transport.input(), transport.output()])
    elif mode == "conversation":
        # Whisper's multilingual tiny model is explicitly pinned to Spanish and CPU.
        # First use downloads weights into the local model cache.
        stt_settings, tts_settings = build_local_voice_settings()
        stt = WhisperSTTService(
            settings=stt_settings,
            device="cpu",
            compute_type="int8",
        )
        # Kokoro is local TTS; ef_dora is its Spanish female voice.
        tts = KokoroTTSService(settings=tts_settings)
        context, user_aggregator, assistant_aggregator = build_turn_aggregators()
        responder = ScriptedVoiceResponder()

        @user_aggregator.event_handler("on_user_turn_stopped")
        async def on_user_turn_stopped(aggregator, strategy, message):
            transcript = (message.content or "").strip()
            if transcript:
                await responder.speak(transcript)

        pipeline = Pipeline(
            [
                transport.input(),
                stt,
                user_aggregator,
                responder,
                tts,
                transport.output(),
                assistant_aggregator,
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
