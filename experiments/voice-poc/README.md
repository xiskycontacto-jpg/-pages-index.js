# Nexora voice POC — Pipecat + SmallWebRTC (audio loopback)

**Status: automated CI validated.** Pipecat dependencies install, the runner starts, the web client builds, and Chromium completes a WebRTC audio-return-track test using a simulated microphone. A physical Android test and real-device acoustic check remain outstanding. This experiment is isolated from production code. It contains no LLM, STT, TTS, API keys, patient data, or paid-service integration.

## Purpose

Verify the WebRTC media path independently from AI: browser microphone → Pipecat SmallWebRTC input → pipeline pass-through → browser audio output. This is an audio loopback test, not a conversational agent and not a Nexora integration.

## Requirements

- Python 3.10+ (use a version supported by the selected Pipecat release).
- Node.js 22.14+ (matches the web package engine requirement).
- npm.
- Microphone-enabled browser on localhost or HTTPS.
- No GPU and no AI-provider account required.

## Run locally

### Server

From this directory:

```bash
python -m venv .venv
# Windows: .venv\\Scripts\\activate
# macOS/Linux: source .venv/bin/activate
pip install -e .
python bot.py -t webrtc
```

The Pipecat development runner starts the WebRTC signaling endpoint on port 7860. Keep this process running.

### Browser client

In a second terminal:

```bash
cd web
npm install
npm run dev
```

Open the local URL printed by Vite on the same computer. Grant microphone permission, press **Connect**, then **Disconnect** to end the session. Use headphones to avoid acoustic feedback.

On localhost, the client uses the local Pipecat server on port 7860 automatically.

## Android / other-device test

The browser must be able to reach both the web page and the Pipecat signaling/media server. The page and signaling endpoint must use HTTPS on a real phone because browsers restrict microphone access to secure contexts (localhost is the desktop-development exception).

**Important:** Vercel hosts the web page; it does not automatically host the Pipecat process on port 7860. A deployed page therefore requires an explicit server URL:

```text
https://your-nexora-demo.example/?server=https%3A%2F%2Fyour-voice-server.example
```

The `server` value is the base URL of the separately running Pipecat server. The client appends `/start`. The client now refuses to guess a remote server address or use plain HTTP from an HTTPS page, preventing a misleading connection attempt to the Vercel domain.

SmallWebRTC carries the media peer-to-peer after signaling. Network/firewall/NAT conditions can still block the media path; STUN/TURN may be needed in some networks. Do not expose the development runner publicly without authentication and network controls.

## Expected behavior

- Connect establishes a peer-to-peer WebRTC session to the Pipecat runner.
- The server passes received audio frames to its output unchanged; the browser should hear microphone loopback.
- Disconnect stops the session and releases media resources.
- No AI inference is invoked.

## Important limits

- This scaffold is not deployed and cannot be tested from the repository alone.
- The Vite development server and Pipecat runner are separate processes; both must be reachable by the test device.
- SmallWebRTC avoids a third-party room provider; it does not eliminate the need for a running server or guarantee connectivity through every NAT/firewall. Production may require STUN/TURN configuration.
- This is not a permanent hosting solution. Do not deploy it to Vercel Functions.
- The browser client SDK APIs can evolve. Validate against the installed package version before integrating it into Nexora.
- Do not use real patient information or connect this experiment to production missions.

## Acceptance checklist

- [x] Python dependencies install cleanly in GitHub Actions.
- [x] Pipecat runner starts and exposes its HTTP signaling endpoint in CI.
- [x] Browser client dependencies install and Vite production build succeeds in CI.
- [x] Chromium establishes WebRTC and receives the audio return track using a simulated microphone.
- [x] Chromium receives simulated microphone permission.
- [x] WebRTC reaches connected/ready state in automated Chromium.
- [x] Browser receives the loopback audio track without an AI service.
- [x] Disconnect releases media and closes the session in the browser test.
- [x] Chromium reconnects successfully after disconnecting the first session.
- [ ] Physical Android Chrome test on a reachable HTTPS page and signaling endpoint.
- [ ] Real-device acoustic loopback and network recovery test.

## Source references

- https://docs.pipecat.ai/api-reference/server/services/transport/small-webrtc
- https://docs.pipecat.ai/client/concepts/choosing-a-transport
- https://github.com/pipecat-ai/pipecat-client-web-transports


## Hosting decision — research update (2026-12-17)

The current SmallWebRTC prototype is validated in GitHub Actions, but it is **not deployed**. Do not treat a green CI run as proof of Android or public-network connectivity.

Hosting candidates checked:

- **Northflank Sandbox:** always-on services and up to USD 20/month of included resources are advertised. However, normal public service ingress exposes HTTP/HTTP2 only; public UDP/TCP needs a separate Layer 4 load balancer. The public documentation does not establish that this Layer 4 load balancer is included in Sandbox. Therefore it is not yet approved as a zero-cost SmallWebRTC host.
- **Oracle Always Free:** offers up to 2 OCPUs and 12 GB RAM on Ampere A1, but Oracle may reclaim an Always Free compute instance after a seven-day period when CPU, network and (for A1) memory utilization all remain below its idle thresholds. This is not a dependable unattended voice host for an early-stage demo with low traffic.
- **Koyeb Free:** scales the free service to zero after one hour without traffic; unsuitable for an always-available voice endpoint.
- **Daily WebRTC:** Pipecat supports DailyTransport and Daily advertises 10,000 free participant minutes/month. Usage beyond that is billed automatically and the published pricing FAQ says there is no hard cap. It is not adopted under the zero-spend constraint unless a reliable hard stop is implemented and explicitly approved.

**Decision:** keep Pipecat + SmallWebRTC as the approved no-provider prototype. Do not deploy to Northflank, Oracle, Koyeb or Daily yet. A host must provide both secure signaling and a reachable media path (including UDP/TURN where required), fit the free allowance, and have a credible spend lockout. Do not add a card, activate a paid trial, create a billable resource or enable paid overages.

### Latest automated validation

Commit `ad98077727742a0fa856ec9c64aa230e4db12045` passed GitHub Actions run [50080076686](https://github.com/xiskycontacto-jpg/-pages-index.js/actions/runs/50080076686). The workflow passed dependency installation, Python import/compile, runner startup, npm install/build, Chromium WebRTC loopback with a simulated microphone, audio return-track receipt, disconnect and reconnect. This is CI evidence only; physical Android and real-network tests remain unchecked.


## Next milestone — local Spanish conversation pipeline (design selected, not implemented)

The next isolated implementation will add a laboratory conversation path without paid inference:

- Local Whisper STT on CPU, configured for multilingual Spanish rather than its English-only default.
- Local Silero VAD for speech boundaries and interruption tests.
- Local Kokoro TTS in Spanish, with `ef_dora` as the first female voice candidate.
- A deterministic scripted response stage first, so audio capture → transcription → response → speech can be tested without LLM calls.
- Only after this route is measured will a free LLM be considered, and only after checking actual quota and zero-cost availability.

This is a technical selection based on current Pipecat documentation, not a working feature. No STT/TTS models have yet been installed or run in this repository. No patient data, production APIs, paid providers, cloud resources, or production deployments are involved.

Official references:
- https://docs.pipecat.ai/api-reference/server/services/stt/whisper
- https://docs.pipecat.ai/api-reference/server/services/tts/kokoro
- https://docs.pipecat.ai/learn/speech-to-text
