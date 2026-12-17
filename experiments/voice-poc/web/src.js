import { PipecatClient } from "@pipecat-ai/client-js";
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

connectButton.addEventListener("click", async () => {
  connectButton.disabled = true;
  setStatus("Solicitando micrófono…");

  try {
    client = new PipecatClient({
      transport: new SmallWebRTCTransport(),
      enableMic: true,
      enableCam: false,
      callbacks: {
        onConnected: () => {
          setStatus("Conectado — audio de prueba");
          setConnected(true);
        },
        onDisconnected: () => {
          setStatus("Desconectado");
          setConnected(false);
        },
        onTrackStarted: (track, participant) => {
          if (track.kind === "audio") {
            audioEl.srcObject = new MediaStream([track]);
            audioEl.play().catch(() => setStatus("Conectado — pulsa reproducir audio"));
          }
        },
        onTrackStopped: (track) => {
          if (track.kind === "audio") audioEl.srcObject = null;
        },
        onError: (error) => {
          console.error("Pipecat transport error", error);
          setStatus("Error de conexión");
          setConnected(false);
        },
      },
    });

    // Pipecat's development runner provides the local SmallWebRTC signaling endpoint.
    await client.startBotAndConnect({
      endpoint: "http://127.0.0.1:7860/start",
    });
  } catch (error) {
    console.error(error);
    setStatus(error?.message || "No se pudo iniciar la sesión");
    setConnected(false);
    client = null;
  }
});

disconnectButton.addEventListener("click", async () => {
  const activeClient = client;
  client = null;
  try {
    await activeClient?.disconnect();
  } finally {
    audioEl.srcObject = null;
    setConnected(false);
    setStatus("Desconectado");
  }
});
