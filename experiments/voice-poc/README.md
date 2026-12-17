# Nexora voice POC — Pipecat + SmallWebRTC (audio loopback)

**Status: scaffold only; not yet executed or browser-validated.** This experiment is isolated from production code. It contains no LLM, STT, TTS, API keys, patient data, or paid-service integration.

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

The Pipecat development runner starts the WebRTC signaling endpoint. Keep this process running while testing.

### Browser client

In a second terminal:

```bash
cd web
npm install
npm run dev
```

Open the local URL printed by Vite on the same computer. Grant microphone permission, press **Connect**, then **Disconnect** to end the session. Use headphones to avoid acoustic feedback.

## Expected behavior

- Connect establishes a peer-to-peer WebRTC session to the local Pipecat runner.
- The server passes received audio frames to its output unchanged; the browser should hear microphone loopback.
- Disconnect stops the session and releases media resources.
- No AI inference is invoked.

## Important limits

- This scaffold is not deployed and cannot be tested from the repository alone.
- The current Vite configuration binds to loopback; the browser client is intended to run on the same computer as the local server.
- SmallWebRTC avoids a third-party room provider; it does not eliminate the need for a running server or guarantee connectivity through every NAT/firewall. Production may require STUN/TURN configuration.
- This is not a permanent hosting solution. Do not deploy it to Vercel Functions.
- The browser client SDK APIs can evolve. Validate against the installed package version before integrating it into Nexora.
- Do not use real patient information or connect this experiment to production missions.

## Acceptance checklist

- [x] Python dependencies install cleanly in GitHub Actions.
- [x] Pipecat runner starts and exposes its HTTP signaling endpoint in CI.
- [x] Browser client dependencies install and Vite production build succeeds in CI.
- [ ] Chromium browser establishes WebRTC and receives the audio return track.
- [ ] Browser receives microphone permission.
- [ ] WebRTC reaches connected/ready state.
- [ ] Audio is heard as loopback without an AI service.
- [ ] Disconnect releases mic and closes peer connection.
- [ ] Reconnect works after disconnect.
- [ ] Android Chrome is tested on a reachable HTTPS deployment or local network.

## Source references

- https://docs.pipecat.ai/api-reference/server/services/transport/small-webrtc
- https://docs.pipecat.ai/client/concepts/choosing-a-transport
- https://github.com/pipecat-ai/pipecat-client-web-transports
