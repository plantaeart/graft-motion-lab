"""Time helpers. Always think in seconds, never in frames, so fps stays a render option."""

from __future__ import annotations


def beat(bpm: float, n: float = 1.0) -> float:
    """Duration in seconds of n beats at the given tempo."""
    if bpm <= 0:
        raise ValueError("bpm must be positive")
    return 60.0 / bpm * n


def bar(bpm: float, beats_per_bar: int = 4, n: float = 1.0) -> float:
    return beat(bpm, beats_per_bar * n)


def to_frames(seconds: float, fps: int) -> int:
    return int(round(seconds * fps))


def estimate_frames(duration: float, fps: int) -> int:
    """Frames a render will produce, useful to judge cost before launching 120fps."""
    return to_frames(duration, fps)
