"""Unit tests for the deterministic voice-lab response stage."""

import unittest

from bot import build_test_reply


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

    def test_empty_transcript_requests_repeat(self):
        self.assertIn("repetirlo", build_test_reply("   "))


if __name__ == "__main__":
    unittest.main()
