"""Output formats and frame rates.

Convention: the SHORT side of the frame is always 8 manim units, so a scene keeps the
same visual scale in horizontal, vertical and square. Horizontal is 14.22 x 8 units,
vertical is 8 x 14.22 units.
"""

from __future__ import annotations

import os
from collections.abc import Mapping
from dataclasses import dataclass

SHORT_SIDE_UNITS = 8.0
DEFAULT_FORMAT = "horizontal"
DEFAULT_FPS = 60
FPS_CHOICES = (24, 30, 60, 120)
MAX_FPS = 240

BASE_SIZES: dict[str, tuple[int, int]] = {
    "horizontal": (1920, 1080),
    "vertical": (1080, 1920),
    "square": (1080, 1080),
}

ENV_FORMAT = "MOTIONLAB_FORMAT"
ENV_FPS = "MOTIONLAB_FPS"
ENV_SCALE = "MOTIONLAB_SCALE"
ENV_PALETTE = "MOTIONLAB_PALETTE"


def _even(value: float) -> int:
    """H.264 needs even pixel dimensions."""
    n = int(round(value))
    return n if n % 2 == 0 else n + 1


@dataclass(frozen=True)
class RenderSpec:
    format: str = DEFAULT_FORMAT
    fps: int = DEFAULT_FPS
    scale: float = 1.0

    def __post_init__(self) -> None:
        if self.format not in BASE_SIZES:
            raise ValueError(f"unknown format {self.format!r}; choose from {sorted(BASE_SIZES)}")
        if not 1 <= self.fps <= MAX_FPS:
            raise ValueError(f"fps must be between 1 and {MAX_FPS}, got {self.fps}")
        if not 0 < self.scale <= 4:
            raise ValueError(f"scale must be in (0, 4], got {self.scale}")

    @property
    def base(self) -> tuple[int, int]:
        return BASE_SIZES[self.format]

    @property
    def width(self) -> int:
        return _even(self.base[0] * self.scale)

    @property
    def height(self) -> int:
        return _even(self.base[1] * self.scale)

    @property
    def is_vertical(self) -> bool:
        return self.base[1] > self.base[0]

    @property
    def frame_width(self) -> float:
        bw, bh = self.base
        return SHORT_SIDE_UNITS if bw <= bh else SHORT_SIDE_UNITS * bw / bh

    @property
    def frame_height(self) -> float:
        bw, bh = self.base
        return SHORT_SIDE_UNITS if bh <= bw else SHORT_SIDE_UNITS * bh / bw

    @property
    def label(self) -> str:
        return f"{self.format}_{self.fps}fps"


def parse_format_list(value: str) -> list[str]:
    """'horizontal,vertical' -> list; 'all' -> horizontal + vertical."""
    items = [v.strip() for v in value.split(",") if v.strip()]
    if not items:
        raise ValueError("empty format list")
    out: list[str] = []
    for item in items:
        for fmt in ("horizontal", "vertical") if item == "all" else (item,):
            if fmt not in BASE_SIZES:
                raise ValueError(f"unknown format {fmt!r}; choose from {sorted(BASE_SIZES)}")
            if fmt not in out:
                out.append(fmt)
    return out


def parse_fps_list(value: str) -> list[int]:
    items = [v.strip() for v in value.split(",") if v.strip()]
    if not items:
        raise ValueError("empty fps list")
    out: list[int] = []
    for item in items:
        try:
            fps = int(item)
        except ValueError as exc:
            raise ValueError(f"invalid fps {item!r}") from exc
        RenderSpec(fps=fps)  # validates range
        if fps not in out:
            out.append(fps)
    return out


def from_env(env: Mapping[str, str] | None = None) -> RenderSpec:
    env = os.environ if env is None else env
    return RenderSpec(
        format=env.get(ENV_FORMAT, DEFAULT_FORMAT),
        fps=int(env.get(ENV_FPS, DEFAULT_FPS)),
        scale=float(env.get(ENV_SCALE, 1.0)),
    )


def env_for(spec: RenderSpec, palette: str | None = None) -> dict[str, str]:
    env = {
        ENV_FORMAT: spec.format,
        ENV_FPS: str(spec.fps),
        ENV_SCALE: str(spec.scale),
    }
    if palette:
        env[ENV_PALETTE] = palette
    return env


def apply_to_manim(spec: RenderSpec) -> None:
    """Push the spec into manim's global config. Must run before a Scene is created."""
    from manim import config

    config.pixel_width = spec.width
    config.pixel_height = spec.height
    config.frame_rate = spec.fps
    config.frame_width = spec.frame_width
    config.frame_height = spec.frame_height
