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

function getSignalingEndpoint() {
  const params = new URLSearchParams(window.location.search);
  const configuredServer = params.get("server");
  const isLocalDevelopment = ["localhost", "127.0.0.1", "[::1]"].includes(
    window.location.hostname,
  );

  if (!configuredServer && !isLocalDevelopment) {
    throw new Error(
      "Falta configurar el servidor de voz. La web y el servidor WebRTC son servicios separados.",
    );
  }

  let serverUrl;
  try {
    serverUrl = configuredServer
      ? new URL(configuredServer)
      : new URL(`${window.location.protocol}//${window.location.hostname}:7860`);
  } catch {
    throw new Error("La dirección del servidor de voz no es válida");
  }

  if (!["http:", "https:"].includes(serverUrl.protocol)) {
    throw new Error("El servidor de voz debe usar HTTP o HTTPS");
  }

  if (window.location.protocol === "https:" && serverUrl.protocol !== "https:") {
    throw new Error("La web usa HTTPS: el servidor de voz también debe usar HTTPS");
  }

  if (serverUrl.username || serverUrl.password) {
    throw new Error("No incluyas credenciales en la dirección del servidor de voz");
  }

  serverUrl.pathname = "/start";
  serverUrl.search = "";
  serverUrl.hash = "";
  return serverUrl.toString();
}

connectButton.addEventListener("click", async () => {
  connectButton.disabled = true;
  setStatus("Solicitando micrófono…");

  try {
    if (!window.isSecureContext) {
      throw new Error("El navegador exige HTTPS (o localhost) para acceder al micrófono");
    }

    const endpoint = getSignalingEndpoint();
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
      endpoint,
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
