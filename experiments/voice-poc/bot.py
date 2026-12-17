"""Nexora isolated audio loopback POC. No AI services are used."""

import asyncio
import logging

from pipecat.pipeline.pipeline import Pipeline
from pipecat.pipeline.worker import PipelineWorker
from pipecat.transports.base_transport import TransportParams
from pipecat.transports.smallwebrtc.transport import SmallWebRTCTransport
from pipecat.runner.types import SmallWebRTCRunnerArguments
from pipecat.runner.utils import parse_telephony_websocket
from pipecat.runner.run import RunnerArguments, main

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("nexora-voice-poc")


async def bot(runner_args: RunnerArguments):
    """Create a no-AI audio pass-through session for the SmallWebRTC runner."""
    if not isinstance(runner_args, SmallWebRTCRunnerArguments):
        raise RuntimeError("This POC only supports the SmallWebRTC runner (-t webrtc).")

    transport = SmallWebRTCTransport(
        webrtc_connection=runner_args.webrtc_connection,
        params=TransportParams(
            audio_in_enabled=True,
            audio_out_enabled=True,
            video_in_enabled=False,
            video_out_enabled=False,
        ),
    )

    # Audio frames are forwarded directly; there is no STT, LLM, TTS, or external API.
    pipeline = Pipeline([transport.input(), transport.output()])
    worker = PipelineWorker(pipeline)

    @transport.event_handler("on_client_connected")
    async def on_client_connected(transport, client):
        logger.info("WebRTC client connected")

    @transport.event_handler("on_client_disconnected")
    async def on_client_disconnected(transport, client):
        logger.info("WebRTC client disconnected")
        await worker.cancel()

    await worker.run()


if __name__ == "__main__":
    main()
