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

A production web link still needs a backend token endpoint and a LiveKit web
client. This repository folder is the hosted agent only; it is not yet a
public customer-facing Nexora page.
