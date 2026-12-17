"""Unit tests for the deterministic voice-lab response stage."""

import unittest

from bot import build_local_voice_settings, build_test_reply, build_turn_aggregators
from pipecat.transcriptions.language import Language


class ScriptedReplyTests(unittest.TestCase):
    def test_greeting(self):
        self.assertIn("Soy Nexora", build_test_reply("Hola, buenos días"))

    def test_appointment_intent(self):
        self.assertIn("solicitar una cita", build_test_reply("Quiero reservar una cita"))

    def test_price_intent(self):
        self.assertIn("precios", build_test_reply("¿Cuánto cuesta?"))

    def test_unknown_text_is_echoed_without_claiming_ai(self):
        reply = build_test_reply("Necesito cambiar una hora")
        self.assertIn("Necesito cambiar una hora", reply)
        self.assertIn("no estoy conectada", reply)


    def test_local_voice_settings_are_spanish_and_cpu_friendly(self):
        stt, tts = build_local_voice_settings()
        self.assertEqual(stt.model, "tiny")
        self.assertEqual(stt.language, Language.ES)
        self.assertEqual(tts.voice, "ef_dora")
        self.assertEqual(tts.language, Language.ES)

    def test_silero_vad_turn_aggregators_initialize(self):
        context, user_aggregator, assistant_aggregator = build_turn_aggregators()
        self.assertIsNotNone(context)
        self.assertIsNotNone(user_aggregator._vad_controller)
        self.assertIsNotNone(assistant_aggregator)

    def test_empty_transcript_requests_repeat(self):
        self.assertIn("repetirlo", build_test_reply("   "))


if __name__ == "__main__":
    unittest.main()
