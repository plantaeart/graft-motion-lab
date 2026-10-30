"""Pure maths for a first-person tunnel flight (no manim import, fully testable).

Rings sit at integer indices m along the tunnel. With progress p (in ring shifts), ring m is
at depth u = m - p, so advancing p by one shift moves every ring onto its neighbour's spot.
Colors repeat every `n_colors` rings and `shifts_per_loop` is a multiple of `n_colors`, and
all sway terms are periodic in theta = 2*pi*p/shifts_per_loop, so frame p and frame
p + shifts_per_loop are identical: the animation loops seamlessly.
"""

from __future__ import annotations

import math
import random
from dataclasses import dataclass

TAU = 2 * math.pi


def smoothstep(x: float) -> float:
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


def clamp(x: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, x))


@dataclass(frozen=True)
class TunnelTiming:
    """Single source of truth for the tunnel's pacing, shared by the scene and its sound."""

    loop_seconds: float = 4.0  # one seamless cycle
    loops: int = 2  # cycles in the video
    shifts_per_loop: int = 12  # rings passing the camera per cycle

    @property
    def total_seconds(self) -> float:
        return self.loop_seconds * self.loops

    @property
    def total_shifts(self) -> int:
        return self.shifts_per_loop * self.loops

    @property
    def seconds_per_shift(self) -> float:
        return self.loop_seconds / self.shifts_per_loop


DEFAULT_TIMING = TunnelTiming()


def ring_pass_times(timing: TunnelTiming = DEFAULT_TIMING) -> list[tuple[float, int]]:
    """(time in seconds, ring index) for every ring reaching the camera. Ring m is at depth 0
    when progress p == m, so it passes at t = m * seconds_per_shift."""
    return [(m * timing.seconds_per_shift, m) for m in range(timing.total_shifts)]


@dataclass(frozen=True)
class TunnelParams:
    shifts_per_loop: int = 8
    sides: int = 6
    ring_radius: float = 1.1
    ring_count: int = 26
    spacing: float = 0.3
    near: float = 0.3
    focal: float = 1.0
    min_z: float = 0.14
    sway: float = 0.28
    stroke: float = 4.0  # stroke width of a ring at scale 1, grows with perspective
    twist: float = 0.10
    sparks_per_ring: int = 3
    n_colors: int = 4
    seed: int = 7

    def __post_init__(self) -> None:
        if self.n_colors < 1 or self.shifts_per_loop % self.n_colors != 0:
            raise ValueError("shifts_per_loop must be a multiple of n_colors for a seamless loop")
        if self.sides < 3:
            raise ValueError("sides must be >= 3")
        if self.ring_count < 4 or self.spacing <= 0 or self.near <= 0:
            raise ValueError("invalid depth configuration")


@dataclass(frozen=True)
class Ring:
    u: float
    scale: float
    radius: float
    cx: float
    cy: float
    rotation: float
    alpha: float
    color_index: int
    width: float


@dataclass(frozen=True)
class Spark:
    u: float
    x: float
    y: float
    size: float
    alpha: float
    color_index: int


def _alpha(u: float, ring_count: int) -> float:
    near_fade = smoothstep((u + 0.5) / 1.2)
    far_fade = max(0.0, 1.0 - u / ring_count) ** 1.5
    return near_fade * far_fade


def _spark_table(params: TunnelParams) -> list[list[tuple[float, float, float]]]:
    rng = random.Random(params.seed)
    return [
        [
            (rng.uniform(0, TAU), rng.uniform(0.55, 0.95), rng.uniform(0.6, 1.4))
            for _ in range(params.sparks_per_ring)
        ]
        for _ in range(params.n_colors)
    ]


def _sway(theta: float, u: float, scale: float, params: TunnelParams) -> tuple[float, float]:
    cx = params.sway * math.sin(theta - 0.3 * u) * scale
    cy = params.sway * 0.6 * math.sin(2 * theta - 0.22 * u) * scale
    return cx, cy


def compute(p: float, params: TunnelParams) -> tuple[list[Ring], list[Spark]]:
    """Rings and sparks at progress p, each list ordered far to near."""
    theta = TAU * p / params.shifts_per_loop
    table = _spark_table(params)
    first = math.floor(p) - 1
    last = math.floor(p) + params.ring_count + 1

    def visible(u: float) -> float | None:
        z = params.near + u * params.spacing
        if z < params.min_z or u > params.ring_count:
            return None
        return params.focal / z

    rings: list[Ring] = []
    sparks: list[Spark] = []
    for m in range(first, last + 1):
        u = m - p
        scale = visible(u)
        if scale is not None:
            cx, cy = _sway(theta, u, scale, params)
            rings.append(
                Ring(
                    u=u,
                    scale=scale,
                    radius=params.ring_radius * scale,
                    cx=cx,
                    cy=cy,
                    rotation=params.twist * u + theta / params.sides,
                    alpha=_alpha(u, params.ring_count),
                    color_index=m % params.n_colors,
                    width=clamp(params.stroke * scale, 1.0, 28.0),
                )
            )
        for j in range(params.sparks_per_ring):
            su = m + (j + 0.5) / params.sparks_per_ring - p
            sscale = visible(su)
            if sscale is None:
                continue
            angle0, radius_factor, size_factor = table[m % params.n_colors][j]
            angle = angle0 + params.twist * su
            cx, cy = _sway(theta, su, sscale, params)
            radius = params.ring_radius * sscale * radius_factor
            sparks.append(
                Spark(
                    u=su,
                    x=cx + radius * math.cos(angle),
                    y=cy + radius * math.sin(angle),
                    size=clamp(0.045 * params.ring_radius * sscale * size_factor, 0.012, 0.4),
                    alpha=_alpha(su, params.ring_count),
                    color_index=(m + j + 1) % params.n_colors,
                )
            )
    rings.sort(key=lambda r: -r.u)
    sparks.sort(key=lambda s: -s.u)
    return rings, sparks
