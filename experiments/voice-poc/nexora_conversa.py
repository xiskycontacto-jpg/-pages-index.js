"""Fail-closed adapter to Nexora's existing strictly-free conversation API.

No provider key is stored here. The API endpoint owns provider credentials,
daily quotas, model pinning and exact-zero-cost validation.
"""
import asyncio
import json
import os
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

ALLOWED_MODEL = "meta/muse-ember-1.1:free"
DEFAULT_ORIGIN = "https://agencia-ia-agent-0.vercel.app"


class NexoraConversationError(RuntimeError):
    """The existing Nexora API did not return a verified free answer."""


def voice_llm_enabled(env=None):
    env = os.environ if env is None else env
    return env.get("NEXORA_VOICE_LLM_ENABLED", "false").strip().lower() == "true"


def request_free_answer(messages, mode="discovery", env=None, timeout=24):
    """Call the existing Nexora API; fail closed on every unverified response."""
    env = os.environ if env is None else env
    if not voice_llm_enabled(env):
        raise NexoraConversationError("La conversación IA por voz está desactivada.")
    api_url = env.get("NEXORA_CONVERSA_API_URL", "").strip()
    if not api_url:
        raise NexoraConversationError("Falta configurar un endpoint de conversación aislado; producción no se usa por defecto.")
    if not api_url.startswith("https://"):
        raise NexoraConversationError("El endpoint de conversación debe usar HTTPS.")
    origin = env.get("NEXORA_CONVERSA_ORIGIN", DEFAULT_ORIGIN).strip()
    payload = json.dumps({
        "mode": "clinic" if mode == "clinic" else "discovery",
        "messages": messages[-8:],
    }).encode("utf-8")
    request = Request(api_url, data=payload, method="POST", headers={
        "Content-Type": "application/json",
        "Origin": origin,
        "Accept": "application/json",
    })
    try:
        with urlopen(request, timeout=timeout) as response:
            data = json.loads(response.read().decode("utf-8"))
    except HTTPError as exc:
        # Do not echo provider/server details or transcript content into logs.
        raise NexoraConversationError(f"API Nexora no disponible (HTTP {exc.code}).") from None
    except (URLError, TimeoutError, OSError, ValueError):
        raise NexoraConversationError("No se pudo conectar con la conversación IA de Nexora.") from None

    if not isinstance(data, dict) or data.get("ok") is not True:
        raise NexoraConversationError(
            str(data.get("error", "La API Nexora ha rechazado la conversación."))[:240]
            if isinstance(data, dict) else "Respuesta no válida de la API Nexora."
        )
    answer = data.get("answer")
    if (data.get("free_only") is not True or data.get("cost") != 0
            or data.get("model") != ALLOWED_MODEL
            or not isinstance(answer, str) or not answer.strip()):
        raise NexoraConversationError("Nexora no ha confirmado modelo gratuito y coste cero.")
    return answer.strip()[:2200]


class FreeNexoraAPIResponder:
    """In-memory voice turn history; no transcript persistence in this adapter."""

    def __init__(self, mode="discovery"):
        self.mode = "clinic" if mode == "clinic" else "discovery"
        self.messages = []

    async def reply(self, transcript):
        text = str(transcript or "").strip()[:900]
        if not text:
            raise NexoraConversationError("No se ha reconocido voz para enviar.")
        self.messages.append({"role": "user", "content": text})
        self.messages = self.messages[-6:]
        answer = await asyncio.to_thread(
            request_free_answer, self.messages, self.mode
        )
        self.messages.append({"role": "assistant", "content": answer})
        self.messages = self.messages[-6:]
        return answer
