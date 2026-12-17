import { test, expect } from "@playwright/test";

test("browser connects over SmallWebRTC and receives the audio return track", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#status")).toHaveText("Desconectado");

  await page.getByRole("button", { name: "Conectar micrófono" }).click();

  await expect
    .poll(async () => page.locator("#bot-audio").evaluate((audio) => {
      const stream = audio.srcObject;
      return stream instanceof MediaStream && stream.getAudioTracks().length > 0;
    }), { timeout: 30_000 })
    .toBe(true);

  await expect(page.locator("#status")).toContainText(/connected|ready/i);

  await page.getByRole("button", { name: "Desconectar" }).click();
  await expect(page.locator("#status")).toHaveText("Desconectado");

  await page.getByRole("button", { name: "Conectar micrófono" }).click();
  await expect
    .poll(async () => page.locator("#bot-audio").evaluate((audio) => {
      const stream = audio.srcObject;
      return stream instanceof MediaStream && stream.getAudioTracks().some((track) => track.readyState === "live");
    }), { timeout: 30_000 })
    .toBe(true);

  await page.getByRole("button", { name: "Desconectar" }).click();
  await expect(page.locator("#status")).toHaveText("Desconectado");
});
