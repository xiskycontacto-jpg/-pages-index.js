"""Nexora isolated audio loopback POC. No AI services are used."""

import logging

from pipecat.pipeline.pipeline import Pipeline
from pipecat.pipeline.worker import PipelineWorker
from pipecat.runner.run import main
from pipecat.runner.types import RunnerArguments
from pipecat.transports.base_transport import TransportParams
from pipecat.transports.smallwebrtc.transport import SmallWebRTCTransport
from pipecat.workers.runner import WorkerRunner

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("nexora-voice-poc")


async def bot(runner_args: RunnerArguments):
    """Create a no-AI audio pass-through session for the SmallWebRTC runner."""
    webrtc_connection = getattr(runner_args, "webrtc_connection", None)
    if webrtc_connection is None:
        raise RuntimeError("Start this POC with the SmallWebRTC runner: python bot.py -t webrtc")

    transport = SmallWebRTCTransport(
        webrtc_connection=webrtc_connection,
        params=TransportParams(
            audio_in_enabled=True,
            audio_out_enabled=True,
            video_in_enabled=False,
            video_out_enabled=False,
        ),
    )

    # Audio frames pass directly through; no STT, LLM, TTS, or external API is called.
    pipeline = Pipeline([transport.input(), transport.output()])
    worker = PipelineWorker(pipeline)
    runner = WorkerRunner(handle_sigint=runner_args.handle_sigint)
    await runner.add_workers(worker)

    @transport.event_handler("on_client_connected")
    async def on_client_connected(transport, client):
        logger.info("WebRTC client connected")

    @transport.event_handler("on_client_disconnected")
    async def on_client_disconnected(transport, client):
        logger.info("WebRTC client disconnected")
        await runner.cancel()

    await runner.run()


if __name__ == "__main__":
    main()
