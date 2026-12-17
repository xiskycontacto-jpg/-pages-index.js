import unittest

from agent import AGENT_NAME, DEFAULT_VOICE, LLM_MODEL, STT_MODEL, TTS_MODEL


class HostedAgentConfigTests(unittest.TestCase):
    def test_agent_is_named_for_isolated_demo(self):
        self.assertEqual(AGENT_NAME, "nexora-clinica-demo")

    def test_models_are_pinned_to_livekit_inference(self):
        self.assertEqual(STT_MODEL, "google/gemini-3.5-transcribe-live")
        self.assertEqual(LLM_MODEL, "google/gemma-4-31b-it")
        self.assertEqual(TTS_MODEL, "inworld/inworld-tts-2")

    def test_default_voice_is_documented_spanish_voice(self):
        self.assertEqual(DEFAULT_VOICE, "Diego")


if __name__ == "__main__":
    unittest.main()
