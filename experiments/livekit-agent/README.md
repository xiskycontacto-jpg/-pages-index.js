# Nexora hosted voice pilot — LiveKit Cloud

This is a separate hosted-agent implementation. It does not replace or alter the
validated Pipecat/WebRTC experiment or Nexora production.

## Why this path

Pipecat's SmallWebRTC server needs a publicly reachable media host. Vercel
Functions are not that host. LiveKit Cloud Build supplies the WebRTC media
plane and the hosted agent runtime in one service. The published Build plan
includes 1,000 agent-session minutes/month and hard caps; when included
allowances are exhausted, new work is rejected instead of becoming overage
billing. Check the current dashboard before use.

## Voice pipeline

- STT: `google/gemini-3.5-transcribe-live`, Spanish
- LLM: `google/gemma-4-31b-it`
- TTS: `inworld/inworld-tts-2`, default Spanish voice `Diego`
- Turn detection: LiveKit turn detector (barge-in / interruptions)
- TTS voice can be changed with `NEXORA_TTS_VOICE` after confirming the voice
  exists in LiveKit Inference. No provider API keys are embedded.

The current documented Inworld voice choice is Diego (Spanish, male). The preferred
Castilian female voices (for example, Marta or Inmaculada) are not assumed to be
available through LiveKit Inference until tested. Do not claim a female voice in
this build.

## Data and safety

This is a fictional clinic demo, not a production clinical receptionist.
Never enter real patient data. No agenda, WhatsApp, phone system or clinical
record is connected. The agent must not diagnose, triage, recommend treatment,
or confirm appointments.

## Local validation

```bash
python -m pip install -r requirements.txt
python -m compileall -q agent.py tests
python -m unittest discover -s tests -v
```

These checks do not contact LiveKit Inference and do not consume hosted quota.

## Deployment prerequisites

A LiveKit Cloud Build project is required. LiveKit advertises signup with no
credit card. The account owner must create a project in eu-central and authenticate
the LiveKit CLI once, then deploy this folder with:

```bash
lk cloud auth
lk project list
lk agent create
lk agent status
```

LiveKit Cloud requires an authenticated project before the CLI can create and
deploy an agent. The project is isolated from Nexora's Vercel production.
The Build plan is advertised as $0/month with hard usage caps. Do not upgrade
to Ship/Scale and do not add external model providers or API keys.

## Nexora private web test

The isolated branch now includes a private browser client at
`/livekit-demo.html`. It uses the pinned LiveKit browser SDK and requests a
short-lived participant token through the existing `/api/session` function.
The token route requires a valid Nexora session, applies the existing Neon
per-IP rate limiter, creates a random room and identity, and expires the token
after ten minutes. It does not expose the LiveKit API secret to the browser.

The token action is deliberately routed through the existing session function
rather than a new serverless file: the linked Vercel Hobby project has a
12-function deployment limit.

For the isolated Vercel Preview branch only, configure these environment
variables after the LiveKit project is authenticated:

- `NEXORA_LIVEKIT_ENABLED=true`
- `LIVEKIT_URL` (the project's secure WebSocket URL)
- `LIVEKIT_API_KEY`
- `LIVEKIT_API_SECRET`

The Preview also needs its isolated `NEXORA_NONPROD_DATABASE_URL`,
`NEXORA_SESSION_SECRET`, and the existing Nexora access password. Do not copy
LiveKit credentials into Production. The feature remains closed until the
LiveKit variables are present and explicitly enabled.

The project ID supplied by the owner is `p_3wtlfyf98yd`. The repository does
not have an authenticated LiveKit CLI session, so agent deployment and real
audio tests are not yet certified. The owner must complete LiveKit's account
device authorization once; no API keys or secrets should be pasted into chat.
