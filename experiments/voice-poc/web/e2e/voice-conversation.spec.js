import { test, expect } from "@playwright/test";

// Uses a Kokoro-generated WAV as the fake microphone and checks the remote TTS signal.
test("local Spanish speech is transcribed and returned as spoken audio over WebRTC", async ({ page }) => {
  await page.goto("/");
  await page.locator("#connect").click();

  await expect(page.locator("#status")).toContainText(/connected|ready/i, { timeout: 45_000 });

  await expect.poll(
    () => page.locator("#bot-audio").evaluate((audio) => {
      const stream = audio.srcObject;
      return Boolean(stream && stream.getAudioTracks().some((track) => track.readyState === "live"));
    }),
    { timeout: 45_000 },
  ).toBe(true);

  await page.locator("#bot-audio").evaluate(async (audio) => {
    const context = new AudioContext();
    await context.resume();
    const source = context.createMediaStreamSource(audio.srcObject);
    const analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    source.connect(analyser);
    analyser.connect(context.destination);
    window.__nexoraVoiceProbe = { context, analyser };
  });

  await expect.poll(() => page.locator("#bot-audio").evaluate((audio) => !audio.paused), { timeout: 45_000 }).toBe(true);

  await expect.poll(
    () => page.evaluate(() => {
      const probe = window.__nexoraVoiceProbe;
      if (!probe) return 0;
      const samples = new Float32Array(probe.analyser.fftSize);
      probe.analyser.getFloatTimeDomainData(samples);
      let energy = 0;
      for (const sample of samples) energy += sample * sample;
      return Math.sqrt(energy / samples.length);
    }),
    { timeout: 120_000, intervals: [500, 1000, 2000] },
  ).toBeGreaterThan(0.002);

  await page.locator("#disconnect").click();
  await expect(page.locator("#status")).toHaveText("Desconectado");
});
