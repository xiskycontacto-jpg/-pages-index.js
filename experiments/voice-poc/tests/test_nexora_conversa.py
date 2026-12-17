"""Tests for the fail-closed Nexora free conversation API adapter."""
import asyncio
import json
import unittest
from unittest.mock import patch

from nexora_conversa import (
    ALLOWED_MODEL,
    FreeNexoraAPIResponder,
    NexoraConversationError,
    request_free_answer,
    voice_llm_enabled,
)


class FakeResponse:
    def __init__(self, payload):
        self.payload = json.dumps(payload).encode()

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def read(self):
        return self.payload


class NexoraConversationAdapterTests(unittest.TestCase):
    def valid_payload(self, **overrides):
        payload = {
            "ok": True,
            "answer": "Hola, soy Nexora.",
            "model": ALLOWED_MODEL,
            "cost": 0,
            "free_only": True,
        }
        payload.update(overrides)
        return payload

    def test_disabled_by_default_and_no_request(self):
        self.assertFalse(voice_llm_enabled({}))
        with self.assertRaises(NexoraConversationError):
            request_free_answer([{"role": "user", "content": "Hola"}], env={})

    @patch("nexora_conversa.urlopen")
    def test_verified_free_response_is_accepted(self, mocked):
        mocked.return_value = FakeResponse(self.valid_payload())
        result = request_free_answer(
            [{"role": "user", "content": "Hola"}],
            env={"NEXORA_VOICE_LLM_ENABLED": "true", "NEXORA_CONVERSA_API_URL": "https://nexora-preview.example/api/conversa"},
        )
        self.assertEqual(result, "Hola, soy Nexora.")
        request = mocked.call_args.args[0]
        self.assertEqual(request.get_header("Origin"), "https://agencia-ia-agent-0.vercel.app")
        self.assertEqual(request.get_header("Content-type"), "application/json")

    @patch("nexora_conversa.urlopen")
    def test_nonzero_cost_is_rejected(self, mocked):
        mocked.return_value = FakeResponse(self.valid_payload(cost=0.01))
        with self.assertRaises(NexoraConversationError):
            request_free_answer([{"role": "user", "content": "Hola"}],
                                env={"NEXORA_VOICE_LLM_ENABLED": "true"})

    @patch("nexora_conversa.urlopen")
    def test_wrong_model_is_rejected(self, mocked):
        mocked.return_value = FakeResponse(self.valid_payload(model="paid/model"))
        with self.assertRaises(NexoraConversationError):
            request_free_answer([{"role": "user", "content": "Hola"}],
                                env={"NEXORA_VOICE_LLM_ENABLED": "true"})

    @patch("nexora_conversa.urlopen")
    def test_missing_endpoint_is_rejected_without_request(self, mocked):
        with self.assertRaises(NexoraConversationError):
            request_free_answer([{"role": "user", "content": "Hola"}],
                                env={"NEXORA_VOICE_LLM_ENABLED": "true"})
        mocked.assert_not_called()

    @patch("nexora_conversa.urlopen")
    def test_non_https_endpoint_is_rejected(self, mocked):
        with self.assertRaises(NexoraConversationError):
            request_free_answer([{"role": "user", "content": "Hola"}],
                                env={"NEXORA_VOICE_LLM_ENABLED": "true",
                                     "NEXORA_CONVERSA_API_URL": "http://example.test/api/conversa"})
        mocked.assert_not_called()

    @patch("nexora_conversa.urlopen")
    def test_history_is_sent_and_kept_in_memory(self, mocked):
        mocked.return_value = FakeResponse(self.valid_payload())
        responder = FreeNexoraAPIResponder()
        with patch.dict("os.environ", {"NEXORA_VOICE_LLM_ENABLED": "true", "NEXORA_CONVERSA_API_URL": "https://nexora-preview.example/api/conversa"}):
            answer = asyncio.run(responder.reply("Hola"))
        self.assertEqual(answer, "Hola, soy Nexora.")
        self.assertEqual(responder.messages[-1], {"role": "assistant", "content": answer})


if __name__ == "__main__":
    unittest.main()
