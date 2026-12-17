"""Nexora isolated audio loopback POC. No AI services are used."""

import logging

from pipecat.pipeline.pipeline import Pipeline
from pipecat.pipeline.worker import PipelineWorker
from pipecat.runner.run import main
from pipecat.runner.types import RunnerArguments
from pipecat.runner.utils import create_transport
from pipecat.transports.base_transport import TransportParams
from pipecat.workers.runner import WorkerRunner

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("nexora-voice-poc")


async def bot(runner_args: RunnerArguments):
    """Create a no-AI audio pass-through session using Pipecat's runner."""
    transport_params = {
        "webrtc": lambda: TransportParams(
            audio_in_enabled=True,
            audio_out_enabled=True,
            video_in_enabled=False,
            video_out_enabled=False,
        ),
    }
    transport = await create_transport(runner_args, transport_params)

    # No STT, LLM, TTS, API keys, or external inference.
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
