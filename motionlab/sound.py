"""Sound pipeline around audio.py: load tracks, measure loudness, mux onto a video.

Audio is rendered and muxed AFTER the video, so changing a sound never re-renders frames.
"""

from __future__ import annotations

import importlib.util
import json
import re
import subprocess
from pathlib import Path

from .audio import AudioTrack

ROOT = Path(__file__).resolve().parent.parent
SOUNDS_DIR = ROOT / "sounds"

TARGET_LUFS = -14.0  # common loudness target for social platforms
TARGET_TP = -1.5
TARGET_LRA = 11.0
DURATION_TOLERANCE = 0.1  # seconds


def find_sound_file(scene_file: str | Path, sounds_dir: Path = SOUNDS_DIR) -> Path | None:
    """sounds/<scene file stem>.py, if it exists."""
    candidate = sounds_dir / f"{Path(scene_file).stem}.py"
    return candidate if candidate.exists() else None


def load_track(sound_file: str | Path, scene: str) -> AudioTrack:
    """Import a sounds module and build the track registered for `scene` in its TRACKS dict."""
    path = Path(sound_file)
    spec = importlib.util.spec_from_file_location(f"_sounds_{path.stem}", path)
    if spec is None or spec.loader is None:
        raise ValueError(f"cannot import {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    tracks = getattr(module, "TRACKS", None)
    if not isinstance(tracks, dict):
        raise ValueError(
            f"{path} must define a TRACKS dict: {{scene name: function -> AudioTrack}}"
        )
    if scene not in tracks:
        raise ValueError(f"{path} has no track for {scene!r}; available: {sorted(tracks)}")
    track = tracks[scene]()
    if not isinstance(track, AudioTrack):
        raise ValueError(f"track for {scene!r} must return an AudioTrack")
    return track


def probe_duration(path: str | Path) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        capture_output=True,
        text=True,
        check=True,
    ).stdout
    return float(out.strip())


def parse_loudnorm_json(text: str) -> dict[str, str]:
    """Extract the JSON block that ffmpeg's loudnorm prints to stderr."""
    blocks = re.findall(r"\{[^{}]*\}", text, re.S)
    if not blocks:
        raise ValueError("no loudnorm measurement found in ffmpeg output")
    return json.loads(blocks[-1])


def measure_loudness(audio: str | Path) -> dict[str, str]:
    res = subprocess.run(
        [
            "ffmpeg",
            "-hide_banner",
            "-nostats",
            "-i",
            str(audio),
            "-af",
            f"loudnorm=I={TARGET_LUFS}:TP={TARGET_TP}:LRA={TARGET_LRA}:print_format=json",
            "-f",
            "null",
            "-",
        ],  # fmt: skip
        capture_output=True,
        text=True,
        check=True,
    )
    return parse_loudnorm_json(res.stderr)


def loudnorm_filter(measured: dict[str, str] | None = None, lufs: float = TARGET_LUFS) -> str:
    """Two-pass linear loudnorm when measurements are given (constant gain, loop-safe)."""
    base = f"loudnorm=I={lufs}:TP={TARGET_TP}:LRA={TARGET_LRA}"
    if not measured:
        return base
    return (
        f"{base}:measured_I={measured['input_i']}:measured_TP={measured['input_tp']}"
        f":measured_LRA={measured['input_lra']}:measured_thresh={measured['input_thresh']}"
        f":offset={measured['target_offset']}:linear=true"
    )


def build_mux_command(
    video: str | Path, audio: str | Path, out: str | Path, audio_filter: str
) -> list[str]:
    return [
        "ffmpeg", "-v", "error", "-y",
        "-i", str(video), "-i", str(audio),
        "-map", "0:v:0", "-map", "1:a:0",
        "-c:v", "copy",
        "-af", audio_filter,
        "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
        "-shortest", str(out),
    ]  # fmt: skip


def mux(video: str | Path, audio: str | Path, out: str | Path, lufs: float = TARGET_LUFS) -> Path:
    """Copy the video stream, add the loudness-normalised audio, write `out`."""
    gap = abs(probe_duration(video) - probe_duration(audio))
    if gap > DURATION_TOLERANCE:
        print(f"warning: video and audio durations differ by {gap:.2f}s; output is trimmed")
    measured = measure_loudness(audio)
    cmd = build_mux_command(video, audio, out, loudnorm_filter(measured, lufs))
    subprocess.run(cmd, check=True)
    return Path(out)
