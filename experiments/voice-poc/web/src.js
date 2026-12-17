import { PipecatClient, RTVIEvent } from "@pipecat-ai/client-js";
import { SmallWebRTCTransport } from "@pipecat-ai/small-webrtc-transport";

const statusEl = document.querySelector("#status");
const connectButton = document.querySelector("#connect");
const disconnectButton = document.querySelector("#disconnect");
const audioEl = document.querySelector("#bot-audio");
let client = null;

function setStatus(value) {
  statusEl.textContent = value;
}

function setConnected(connected) {
  connectButton.disabled = connected;
  disconnectButton.disabled = !connected;
}

function clearAudio() {
  audioEl.pause();
  audioEl.srcObject = null;
}

connectButton.addEventListener("click", async () => {
  connectButton.disabled = true;
  setStatus("Solicitando micrófono…");

  try {
    const transport = new SmallWebRTCTransport();
    client = new PipecatClient({ transport, enableMic: true, enableCam: false });
    client.on(RTVIEvent.TransportStateChanged, (state) => {
      setStatus(String(state));
      if (state === "connected" || state === "ready") setConnected(true);
      if (state === "disconnected" || state === "error") setConnected(false);
    });
    client.on(RTVIEvent.TrackStarted, (track, participant) => {
      if (track.kind === "audio" && !participant?.local) {
        audioEl.srcObject = new MediaStream([track]);
        audioEl.play().catch(() => setStatus("Conectado; pulsa reproducir para oír el retorno"));
      }
    });
    client.on(RTVIEvent.TrackStopped, (track, participant) => {
      if (track.kind === "audio" && !participant?.local) clearAudio();
    });
    client.on(RTVIEvent.Disconnected, () => {
      clearAudio();
      setStatus("Desconectado");
      setConnected(false);
      client = null;
    });
    client.on(RTVIEvent.Error, (error) => {
      console.error("Pipecat error", error);
      setStatus("Error de transporte");
      setConnected(false);
    });

    await client.startBotAndConnect({
      endpoint: "http://127.0.0.1:7860/start",
      requestData: { transport: "webrtc" },
    });
  } catch (error) {
    console.error(error);
    setStatus(error?.message || "No se pudo iniciar la sesión");
    setConnected(false);
    client = null;
    clearAudio();
  }
});

disconnectButton.addEventListener("click", async () => {
  const activeClient = client;
  client = null;
  try {
    await activeClient?.disconnect();
  } catch (error) {
    console.error(error);
  } finally {
    clearAudio();
    setConnected(false);
    setStatus("Desconectado");
  }
});
