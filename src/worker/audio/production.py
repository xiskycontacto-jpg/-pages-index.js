"""Deterministic MIDI arrangement builder for Nexora.

This is an arrangement engine, not a generative-audio model. It creates editable
MIDI tracks from an explicit chord progression and renders audio only when a
user-supplied/licensed SoundFont is configured.
"""
from __future__ import annotations
import os, shutil, subprocess
from pathlib import Path
from typing import Iterable

try:
    import pretty_midi
except Exception:  # Keep the worker bootable if the optional arrangement extra is absent.
    pretty_midi = None

CHORDS = {
    "C": (60, [0, 4, 7]), "Cm": (60, [0, 3, 7]),
    "D": (62, [0, 4, 7]), "Dm": (62, [0, 3, 7]),
    "E": (64, [0, 4, 7]), "Em": (64, [0, 3, 7]),
    "F": (65, [0, 4, 7]), "Fm": (65, [0, 3, 7]),
    "G": (67, [0, 4, 7]), "Gm": (67, [0, 3, 7]),
    "A": (69, [0, 4, 7]), "Am": (69, [0, 3, 7]),
    "Bb": (70, [0, 4, 7]), "Bbm": (70, [0, 3, 7]),
    "B": (71, [0, 4, 7]), "Bm": (71, [0, 3, 7]),
}
PROGRESSIONS = {
    "emotional_ballad": ["C", "G", "Am", "F"],
    "pop_ballad": ["G", "D", "Em", "C"],
    "minor_cinematic": ["Am", "F", "C", "G"],
}

def _note(pitch: int, start: float, end: float, velocity: int):
    return pretty_midi.Note(velocity=max(1, min(127, velocity)),
                            pitch=max(0, min(127, pitch)),
                            start=max(0.0, start), end=max(start + 0.05, end))

def build_arrangement(output_dir: Path, bpm: int = 76,
                      progression: Iterable[str] | None = None,
                      bars: int = 16) -> dict:
    if pretty_midi is None:
        return {"status": "unavailable", "reason": "pretty_midi_not_installed"}
    bpm = max(50, min(140, int(bpm)))
    bars = max(4, min(128, int(bars)))
    chord_names = list(progression or PROGRESSIONS["emotional_ballad"])
    if not chord_names:
        chord_names = PROGRESSIONS["emotional_ballad"]
    normalized = [c if c in CHORDS else "C" for c in chord_names]
    midi = pretty_midi.PrettyMIDI(initial_tempo=bpm)
    piano = pretty_midi.Instrument(program=pretty_midi.instrument_name_to_program("Acoustic Grand Piano"), name="Piano")
    strings = pretty_midi.Instrument(program=pretty_midi.instrument_name_to_program("String Ensemble 1"), name="Strings")
    bass = pretty_midi.Instrument(program=pretty_midi.instrument_name_to_program("Electric Bass (finger)"), name="Warm Bass")
    drums = pretty_midi.Instrument(program=0, is_drum=True, name="Soft Drums")
    beat = 60.0 / bpm
    bar_seconds = beat * 4
    for bar in range(bars):
        start = bar * bar_seconds
        root, intervals = CHORDS[normalized[bar % len(normalized)]]
        triad = [root + x for x in intervals]
        # Gentle piano arpeggio in the verse; fuller chord voicing every fourth bar.
        for beat_index, chord_tone in enumerate([triad[0], triad[1], triad[2], triad[1]]):
            t = start + beat_index * beat
            piano.notes.append(_note(chord_tone + 12, t, t + beat * 0.82, 64 if bar < bars - 4 else 78))
        if bar % 2 == 0:
            for tone in triad:
                strings.notes.append(_note(tone + 12, start, start + bar_seconds * 0.96, 42 if bar < bars - 4 else 58))
        bass.notes.append(_note(root - 12, start, start + bar_seconds * 0.88, 62 if bar < bars - 4 else 74))
        # Restrained pop pulse: kick on 1/3, soft snare on 2/4, hats on eighths.
        for beat_index in (0, 2):
            t = start + beat_index * beat
            drums.notes.append(_note(36, t, t + 0.12, 48 if bar < bars - 4 else 66))
        for beat_index in (1, 3):
            t = start + beat_index * beat
            drums.notes.append(_note(38, t, t + 0.10, 34 if bar < bars - 4 else 48))
        for eighth in range(8):
            t = start + eighth * beat / 2
            drums.notes.append(_note(42, t, t + 0.045, 18 if bar < bars - 4 else 28))
    midi.instruments.extend([piano, strings, bass, drums])
    output_dir.mkdir(parents=True, exist_ok=True)
    midi_path = output_dir / "arrangement.mid"
    midi.write(str(midi_path))
    return {"status": "midi_ready", "midi_path": str(midi_path),
            "tracks": ["Piano", "Strings", "Warm Bass", "Soft Drums"],
            "bpm": bpm, "bars": bars, "progression": normalized,
            "rendered_audio": False}

def render_midi(midi_path: Path, output_wav: Path) -> dict:
    soundfont = os.getenv("NEXORA_SOUNDFONT_PATH", "").strip()
    binary = shutil.which("fluidsynth")
    if not soundfont or not Path(soundfont).is_file() or not binary:
        return {"status": "midi_only", "reason": "licensed_soundfont_or_fluidsynth_not_configured"}
    result = subprocess.run(
        [binary, "-ni", soundfont, str(midi_path), "-F", str(output_wav), "-r", "44100"],
        capture_output=True, text=True, timeout=600
    )
    if result.returncode or not output_wav.is_file():
        return {"status": "render_failed", "reason": (result.stderr or "FluidSynth failed")[-1000:]}
    return {"status": "rendered", "wav_path": str(output_wav)}
