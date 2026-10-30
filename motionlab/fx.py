"""Reusable visual helpers: responsive layout, glow, gradients."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from manim import ManimColor, Rectangle, Text, VGroup, config, interpolate_color

from .theme import FONT

# Share of the vertical frame covered by platform UI (captions, buttons) in 9:16 videos.
VERTICAL_TOP_UI = 0.12
VERTICAL_BOTTOM_UI = 0.18


def live(builder):
    """A group whose children are rebuilt from `builder()` (returns a VGroup) every frame.

    Prefer this to manim's always_redraw whenever the number of children, or their opacity,
    changes between frames: always_redraw reuses old children through become(), pads with
    faded copies and does not restore their fill opacity, so new shapes can stay invisible.
    """
    group = VGroup()

    def refresh(g):
        g.submobjects = [builder()]

    group.add_updater(refresh, call_updater=True)
    return group


def is_vertical() -> bool:
    return config.frame_height > config.frame_width


def orient(horizontal, vertical):
    """Pick a value by orientation: layout = fx.orient(RIGHT * 3, DOWN * 3)."""
    return vertical if is_vertical() else horizontal


@dataclass(frozen=True)
class SafeFrame:
    left: float
    right: float
    bottom: float
    top: float

    @property
    def width(self) -> float:
        return self.right - self.left

    @property
    def height(self) -> float:
        return self.top - self.bottom


def safe_frame(margin: float = 0.6, platform_ui: bool = True) -> SafeFrame:
    """Usable area in scene units. In vertical, also keeps clear of top/bottom UI zones."""
    half_w = config.frame_width / 2
    half_h = config.frame_height / 2
    top = half_h - margin
    bottom = -half_h + margin
    if platform_ui and is_vertical():
        top -= config.frame_height * VERTICAL_TOP_UI
        bottom += config.frame_height * VERTICAL_BOTTOM_UI
    return SafeFrame(-half_w + margin, half_w - margin, bottom, top)


def fit(mobject, max_width: float | None = None, max_height: float | None = None):
    """Scale a mobject down (never up) so it fits within the given size."""
    factor = 1.0
    if max_width and mobject.width > max_width:
        factor = min(factor, max_width / mobject.width)
    if max_height and mobject.height > max_height:
        factor = min(factor, max_height / mobject.height)
    if factor < 1.0:
        mobject.scale(factor)
    return mobject


def gradient_text(text: str, colors, font_size: float = 72, weight: str = "BOLD", **kwargs):
    t = Text(text, font=FONT, font_size=font_size, weight=weight, **kwargs)
    t.set_color_by_gradient(*colors)
    return t


def glow(mobject, color=None, layers: int = 4, spread: float = 3.0, opacity: float = 0.35):
    """VGroup(halo layers..., mobject): translucent wider strokes behind a stroked shape."""
    base_width = mobject.get_stroke_width() or 4
    halo_color = color or (
        mobject.get_stroke_color() if mobject.get_stroke_width() else mobject.get_fill_color()
    )
    halos = []
    for i in range(layers, 0, -1):
        halo = mobject.copy()
        halo.set_fill(opacity=0)
        halo.set_stroke(halo_color, width=base_width + spread * i, opacity=opacity / i)
        halos.append(halo)
    return VGroup(*halos, mobject)


def burst_lines(
    center, colors, n: int = 16, inner: float = 0.4, outer: float = 1.6, width: float = 5
):
    """Radial rays, handy for hits and reveals. Animate with Create then FadeOut(scale=1.4)."""
    from manim import Line

    rays = VGroup()
    for i in range(n):
        angle = 2 * np.pi * i / n
        direction = np.array([np.cos(angle), np.sin(angle), 0.0])
        ray = Line(center + direction * inner, center + direction * outer, stroke_width=width)
        ray.set_color(colors[i % len(colors)])
        rays.add(ray)
    return rays


def gradient_background(top: str, bottom: str, strips: int = 48) -> VGroup:
    """Vertical gradient built from thin rectangles (renderer-agnostic, cheap, static)."""
    h, w = config.frame_height, config.frame_width
    strip_h = h / strips
    rects = VGroup()
    for i in range(strips):
        t = i / max(strips - 1, 1)
        color = interpolate_color(ManimColor(top), ManimColor(bottom), t)
        rect = Rectangle(
            width=w + 0.1, height=strip_h + 0.02, stroke_width=0, fill_color=color, fill_opacity=1
        )
        rect.move_to([0, h / 2 - strip_h * (i + 0.5), 0])
        rects.add(rect)
    rects.set_z_index(-100)
    return rects
