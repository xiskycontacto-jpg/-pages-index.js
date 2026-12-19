"""Deterministic MIDI arrangement and sampled-instrument rendering for Nexora."""
from __future__ import annotations
import os, shutil, subprocess
from pathlib import Path
from typing import Iterable

try:
    import pretty_midi
except Exception:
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
    "nexora_song_test": ["Bm", "G", "D", "A"],
}

def _note(pitch: int, start: float, end: float, velocity: int):
    return pretty_midi.Note(velocity=max(1, min(127, velocity)),
                            pitch=max(0, min(127, pitch)),
                            start=max(0.0, start), end=max(start + 0.05, end))

def build_arrangement(output_dir: Path, bpm: int = 72,
                      progression: Iterable[str] | None = None,
                      bars: int = 16) -> dict:
    if pretty_midi is None:
        return {"status": "unavailable", "reason": "pretty_midi_not_installed"}
    bpm = max(50, min(140, int(bpm)))
    bars = max(4, min(128, int(bars)))
    chord_names = list(progression or PROGRESSIONS["nexora_song_test"])
    if not chord_names:
        chord_names = PROGRESSIONS["nexora_song_test"]
    normalized = [c if c in CHORDS else "C" for c in chord_names]
    midi = pretty_midi.PrettyMIDI(initial_tempo=bpm)
    piano = pretty_midi.Instrument(program=pretty_midi.instrument_name_to_program("Acoustic Grand Piano"), name="Piano")
    guitar = pretty_midi.Instrument(program=pretty_midi.instrument_name_to_program("Acoustic Guitar (steel)"), name="Acoustic Guitar")
    strings = pretty_midi.Instrument(program=pretty_midi.instrument_name_to_program("String Ensemble 1"), name="Strings")
    bass = pretty_midi.Instrument(program=pretty_midi.instrument_name_to_program("Electric Bass (finger)"), name="Warm Bass")
    drums = pretty_midi.Instrument(program=0, is_drum=True, name="Soft Drums")
    beat = 60.0 / bpm
    bar_seconds = beat * 4
    for bar in range(bars):
        start = bar * bar_seconds
        root, intervals = CHORDS[normalized[bar % len(normalized)]]
        triad = [root + x for x in intervals]
        for beat_index, chord_tone in enumerate([triad[0], triad[1], triad[2], triad[1]]):
            t = start + beat_index * beat
            piano.notes.append(_note(chord_tone + 12, t, t + beat * 0.82, 62 if bar < bars - 8 else 76))
        # Sampled steel-string acoustic guitar: gentle alternating chord strokes.
        for beat_index in (0, 2):
            t = start + beat_index * beat
            for tone in triad:
                guitar.notes.append(_note(tone + 12, t, t + beat * 0.72, 43 if bar < bars - 8 else 58))
        if bar % 2 == 0:
            for tone in triad:
                strings.notes.append(_note(tone + 12, start, start + bar_seconds * 0.96, 38 if bar < bars - 8 else 55))
        bass.notes.append(_note(root - 12, start, start + bar_seconds * 0.88, 58 if bar < bars - 8 else 70))
        for beat_index in (0, 2):
            t = start + beat_index * beat
            drums.notes.append(_note(36, t, t + 0.12, 42 if bar < bars - 8 else 58))
        for beat_index in (1, 3):
            t = start + beat_index * beat
            drums.notes.append(_note(38, t, t + 0.10, 30 if bar < bars - 8 else 43))
        for eighth in range(8):
            t = start + eighth * beat / 2
            drums.notes.append(_note(42, t, t + 0.045, 16 if bar < bars - 8 else 24))
    midi.instruments.extend([piano, guitar, strings, bass, drums])
    output_dir.mkdir(parents=True, exist_ok=True)
    midi_path = output_dir / "arrangement.mid"
    midi.write(str(midi_path))
    return {"status": "midi_ready", "midi_path": str(midi_path),
            "tracks": ["Piano", "Acoustic Guitar", "Strings", "Warm Bass", "Soft Drums"],
            "bpm": bpm, "bars": bars, "progression": normalized,
            "rendered_audio": False}

def find_soundfont() -> str:
    configured = os.getenv("NEXORA_SOUNDFONT_PATH", "").strip()
    candidates = [configured] if configured else []
    candidates += [
        "/usr/share/sounds/sf3/FluidR3Mono_GM.sf3",
        "/usr/share/sounds/sf2/FluidR3_GM.sf2",
        "/usr/share/sounds/sf2/FluidR3_GS.sf2",
        "/usr/share/soundfonts/default.sf2",
    ]
    for candidate in candidates:
        if candidate and Path(candidate).is_file():
            return candidate
    return ""

def render_midi(midi_path: Path, output_wav: Path) -> dict:
    soundfont = find_soundfont()
    binary = shutil.which("fluidsynth")
    if not soundfont or not binary:
        return {"status": "midi_only", "reason": "fluidsynth_or_mit_soundfont_not_configured"}
    result = subprocess.run(
        [binary, "-ni", soundfont, str(midi_path), "-F", str(output_wav), "-r", "44100"],
        capture_output=True, text=True, timeout=900
    )
    if result.returncode or not output_wav.is_file() or output_wav.stat().st_size < 4096:
        return {"status": "render_failed", "reason": (result.stderr or result.stdout or "FluidSynth failed")[-1200:]}
    return {"status": "rendered", "wav_path": str(output_wav),
            "soundfont": Path(soundfont).name, "soundfont_license": "MIT; preserve attribution notice"}
