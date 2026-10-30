"""Vibrant palettes. Scenes take colors from here, never hardcode hex values."""

from __future__ import annotations

import os
from dataclasses import dataclass

from .formats import ENV_PALETTE

FONT = "Inter"
DEFAULT_PALETTE = "neon"


@dataclass(frozen=True)
class Palette:
    name: str
    bg_top: str
    bg_bottom: str
    colors: tuple[str, ...]
    text: str = "#FFFFFF"


PALETTES: dict[str, Palette] = {
    "neon": Palette("neon", "#1A0B3B", "#07031A", ("#FF2E88", "#7C4DFF", "#00E5FF", "#FFE066")),
    "sunset": Palette("sunset", "#2B0A3D", "#10041A", ("#FF512F", "#F09819", "#FF2E88", "#FFD166")),
    "aurora": Palette("aurora", "#062B3A", "#02101A", ("#00F5A0", "#00D9F5", "#7B5CFF", "#F5FF6B")),
    "electric": Palette(
        "electric", "#0B0B24", "#03030D", ("#39FF14", "#FF00E5", "#00F0FF", "#FFFB00")
    ),
    # Soft pastels, ordered so neighbours differ clearly in hue (good for full-screen washes).
    "calm": Palette(
        "calm",
        "#2A2640",
        "#14122A",
        ("#F0A8B4", "#F0E4A8", "#B4F0A8", "#A8F0E4", "#A8B4F0", "#E4A8F0"),
    ),
}


def get_palette(name: str | None = None) -> Palette:
    name = name or os.environ.get(ENV_PALETTE) or DEFAULT_PALETTE
    try:
        return PALETTES[name]
    except KeyError as exc:
        raise ValueError(f"unknown palette {name!r}; choose from {sorted(PALETTES)}") from exc
