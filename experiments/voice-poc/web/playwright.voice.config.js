import { defineConfig, devices } from "@playwright/test";

const fixture = process.env.NEXORA_TEST_AUDIO_FILE;
if (!fixture) {
  throw new Error("NEXORA_TEST_AUDIO_FILE must point to a generated Spanish WAV fixture");
}

export default defineConfig({
  testDir: "./e2e",
  testMatch: "voice-conversation.spec.js",
  timeout: 150_000,
  expect: { timeout: 120_000 },
  fullyParallel: false,
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://127.0.0.1:5173",
    permissions: ["microphone"],
    launchOptions: {
      args: [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
        "--autoplay-policy=no-user-gesture-required",
        `--use-file-for-fake-audio-capture=${fixture}`,
      ],
    },
  },
  webServer: [
    {
      command: "python bot.py -t webrtc > /tmp/nexora-voice-e2e.log 2>&1",
      url: "http://127.0.0.1:7860/docs",
      cwd: "../",
      reuseExistingServer: false,
      timeout: 60_000,
      env: { NEXORA_VOICE_MODE: "conversation" },
    },
    {
      command: "npm run dev -- --host 127.0.0.1",
      url: "http://127.0.0.1:5173",
      reuseExistingServer: false,
      timeout: 30_000,
    },
  ],
});
