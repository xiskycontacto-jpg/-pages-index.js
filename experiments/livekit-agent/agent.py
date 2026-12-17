"""Nexora's hosted voice receptionist pilot on LiveKit Cloud.

All model calls use LiveKit Inference. The Build plan has hard usage caps;
there are no provider API keys and no paid fallback in this agent.
"""
import os

from livekit import agents
from livekit.agents import Agent, AgentServer, AgentSession, TurnHandlingOptions, inference


AGENT_NAME = "nexora-clinica-demo"
STT_MODEL = "google/gemini-3.5-transcribe-live"
LLM_MODEL = "google/gemma-4-31b-it"
TTS_MODEL = "inworld/inworld-tts-2"
DEFAULT_VOICE = "Diego"


class NexoraClinicAssistant(Agent):
    def __init__(self) -> None:
        super().__init__(
            instructions=(
                "Eres Nexora, la secretaria virtual de una clínica dental ficticia "
                "de demostración. Habla en español de España, con naturalidad, "
                "claridad y frases breves. Atiende preguntas administrativas generales. "
                "No diagnostiques, no hagas triaje y no recomiendes tratamientos ni "
                "medicamentos. No pidas ni repitas nombres, teléfonos, síntomas, "
                "diagnósticos ni datos de salud. No confirmes citas ni afirmes que has "
                "guardado o enviado nada: esta demo no está conectada a una agenda. "
                "Si preguntan por precios, disponibilidad, profesionales o datos no "
                "proporcionados, explica que debe confirmarlos la clínica. "
                "Si alguien describe una urgencia médica o dental, indica que contacte "
                "directamente con un profesional sanitario o los servicios de urgencia "
                "apropiados. No inventes datos de una clínica real. "
                "Responde normalmente en una a tres frases y formula una sola pregunta "
                "cada vez. Si el usuario habla catalán, responde en catalán."
            )
        )


server = AgentServer()


@server.rtc_session(agent_name=AGENT_NAME)
async def nexora_clinic_demo(ctx: agents.JobContext) -> None:
    voice = os.getenv("NEXORA_TTS_VOICE", DEFAULT_VOICE).strip() or DEFAULT_VOICE
    session = AgentSession(
        stt=inference.STT(model=STT_MODEL, language="es"),
        llm=inference.LLM(model=LLM_MODEL),
        tts=inference.TTS(
            model=TTS_MODEL,
            voice=voice,
            language="es",
            extra_kwargs={"speaking_rate": 0.96, "delivery_mode": "STABLE"},
        ),
        turn_handling=TurnHandlingOptions(
            turn_detection=inference.TurnDetector(),
        ),
    )
    await session.start(
        room=ctx.room,
        agent=NexoraClinicAssistant(),
    )
    await session.generate_reply(
        instructions="Saluda brevemente en español e invita a la persona a explicar qué necesita."
    )


if __name__ == "__main__":
    agents.cli.run_app(server)
