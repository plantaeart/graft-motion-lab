"""Pure maths for full-screen color washes (no manim import, fully testable).

A loop is `count` colors. Color k is fully visible for `hold` seconds, then the next color takes
over the whole frame during `transition` seconds, with a transition style that changes every
time (bloom, pinwheel, cascade, swipes, orbit, checker: each built from several layers). The
last color hands over to the first, so the loop is seamless: state(t) == state(t + total_seconds).

Geometry functions work in scene units and describe what to draw; the scene turns them into
manim shapes. All of them reach full coverage at p == 1 and no coverage at p == 0.
"""

from __future__ import annotations

import math
import random
from dataclasses import dataclass
from typing import NamedTuple

# Every style is layered: a light accent layer leads, then (sometimes) a middle tone, then the
# real color settles on top, with eased, staggered motion inside each layer.
KINDS = ("bloom", "pinwheel", "cascade", "swipes", "orbit", "checker")
BLIND_COUNT = 10
GRID_CELLS = 6  # grid cells along the short side (bloom, checker)
PINWHEEL_WEDGES = 8
ORBIT_CIRCLES = 3
ACCENT_LIGHTEN = 0.45  # how far the leading accent layer is lightened towards white
SWIPE_LAYERS = 3
BLIND_STAGGER = 0.6
RIPPLE_RINGS = 3
RIPPLE_LAG = 0.5
WIPE_SHEAR = 0.35  # slant of the wipe's leading edge (tan of the angle)
WIPE_MARGIN = 1.0  # shapes extend this far past the frame so no edge shows
EDGE_PEAK = 0.45  # peak opacity of the soft light edge on the incoming color
DIM_AMOUNT = 0.10  # how much the outgoing color darkens as it gets covered (depth cue)


def clamp01(x: float) -> float:
    return max(0.0, min(1.0, x))


def ease_in_out_cubic(p: float) -> float:
    p = clamp01(p)
    return 4 * p**3 if p < 0.5 else 1 - (-2 * p + 2) ** 3 / 2


# --- timing ----------------------------------------------------------------------------------


class WashState(NamedTuple):
    index: int  # color currently showing (the outgoing one during a transition)
    progress: float  # 0..1 through the transition into color index + 1
    transitioning: bool


@dataclass(frozen=True)
class WashTiming:
    """Single source of truth for pacing, shared by the scene and its sound."""

    count: int = 6
    hold: float = 0.8
    transition: float = 2.2

    def __post_init__(self) -> None:
        if self.count < 2:
            raise ValueError("count must be at least 2")
        if self.hold < 0 or self.transition <= 0:
            raise ValueError("hold must be >= 0 and transition > 0")

    @property
    def cycle(self) -> float:
        return self.hold + self.transition

    @property
    def total_seconds(self) -> float:
        return self.count * self.cycle

    def transition_start(self, k: int) -> float:
        """When the transition out of color k begins (into color k + 1)."""
        return (k * self.cycle + self.hold) % self.total_seconds

    def landing_time(self, k: int) -> float:
        """When color k becomes fully visible (end of the transition into it)."""
        return (k * self.cycle) % self.total_seconds

    def since_landing(self, t: float) -> float:
        """Seconds since the most recent color landed (0 at the landing, grows until the next)."""
        t = t % self.total_seconds
        k = min(int(t // self.cycle), self.count - 1)
        return t - k * self.cycle

    def state(self, t: float) -> WashState:
        t = t % self.total_seconds
        k = min(int(t // self.cycle), self.count - 1)
        local = t - k * self.cycle
        if local < self.hold:
            return WashState(k, 0.0, False)
        return WashState(k, clamp01((local - self.hold) / self.transition), True)


DEFAULT_TIMING = WashTiming()


def kind_for(k: int) -> str:
    """Transition style used when leaving color k."""
    return KINDS[k % len(KINDS)]


# --- colors ----------------------------------------------------------------------------------


def hex_to_rgb(color: str) -> tuple[int, int, int]:
    c = color.lstrip("#")
    if len(c) != 6:
        raise ValueError(f"expected #RRGGBB, got {color!r}")
    return int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16)


def rgb_to_hex(rgb: tuple[float, float, float]) -> str:
    r, g, b = (max(0, min(255, round(v))) for v in rgb)
    return f"#{r:02X}{g:02X}{b:02X}"


def mix_hex(a: str, b: str, f: float) -> str:
    """Linear blend: f = 0 gives a, f = 1 gives b."""
    f = clamp01(f)
    ca, cb = hex_to_rgb(a), hex_to_rgb(b)
    return rgb_to_hex(tuple(x + (y - x) * f for x, y in zip(ca, cb, strict=True)))


def wash_palette(colors: tuple[str, ...] | list[str], count: int) -> list[str]:
    """`count` colors sampled evenly around the palette as a cycle, so any palette size works
    and the last color blends back towards the first (the loop stays seamless)."""
    m = len(colors)
    if m < 2:
        raise ValueError("need at least 2 palette colors")
    out = []
    for k in range(count):
        pos = k * m / count
        i0 = int(pos) % m
        out.append(mix_hex(colors[i0], colors[(i0 + 1) % m], pos - int(pos)))
    return out


def base_dim(p: float) -> float:
    """Darkening of the outgoing color at transition progress p."""
    return DIM_AMOUNT * ease_in_out_cubic(p)


def edge_opacity(p: float) -> float:
    """Opacity of the light rim on the incoming shape: 0 at both ends, peak in the middle."""
    return EDGE_PEAK * math.sin(math.pi * clamp01(p))


# --- transition geometry ---------------------------------------------------------------------


def max_distance(cx: float, cy: float, w: float, h: float) -> float:
    """Distance from (cx, cy) to the farthest frame corner."""
    return max(math.hypot(x - cx, y - cy) for x in (-w / 2, w / 2) for y in (-h / 2, h / 2))


def iris_radius(p: float, cx: float, cy: float, w: float, h: float) -> float:
    """Growing circle centred on (cx, cy) that ends up covering the whole frame."""
    return ease_in_out_cubic(p) * max_distance(cx, cy, w, h)


def diamond_radius(p: float, w: float, h: float) -> float:
    """Half-diagonal of a 45-degree square centred in the frame."""
    return ease_in_out_cubic(p) * (w / 2 + h / 2)


def wipe_edge(p: float, length: float, across: float, shear: float, a: float) -> float:
    """Position along the travel axis of the slanted leading edge, at cross position a.
    Coordinates are (along, across); the wipe travels from -length/2 to +length/2."""
    half_a = across / 2 + WIPE_MARGIN
    slant = abs(shear) * half_a  # the edge deviates this far from its centre line either way
    centre = -length / 2 - slant + ease_in_out_cubic(p) * (length + 2 * slant)
    return centre + shear * a


def wipe_polygon(p: float, length: float, across: float, shear: float = WIPE_SHEAR):
    """Four (along, across) points of the covered region."""
    half_a = across / 2 + WIPE_MARGIN
    start = -length / 2 - WIPE_MARGIN
    return [
        (start, -half_a),
        (wipe_edge(p, length, across, shear, -half_a), -half_a),
        (wipe_edge(p, length, across, shear, half_a), half_a),
        (start, half_a),
    ]


def staggered(i: int, n: int, p: float, stagger: float = BLIND_STAGGER) -> float:
    """Eased progress of element i of n when they start one after another."""
    if n <= 1:
        return ease_in_out_cubic(p)
    return ease_in_out_cubic(p * (1 + stagger) - stagger * i / (n - 1))


def ripple_radius(j: int, rings: int, p: float, max_radius: float) -> float:
    """Ring 0 is the outermost and leads; later rings follow inside it."""
    return staggered(j, rings, p, RIPPLE_LAG) * max_radius


# --- layered transitions ---------------------------------------------------------------------


def lagged(p: float, lag: float) -> float:
    """Progress of a layer that starts `lag` (0..1) of the transition late and still ends at 1."""
    return clamp01((p - lag) / (1 - lag)) if lag < 1 else 0.0


def staggered_t(u: float, p: float, stagger: float) -> float:
    """Eased progress of an element at position u (0 = leads, 1 = lags) of a stagger wave."""
    return ease_in_out_cubic(p * (1 + stagger) - stagger * clamp01(u))


def accent_color(new: str) -> str:
    """Light leading tone for the incoming color."""
    return mix_hex(new, "#FFFFFF", ACCENT_LIGHTEN)


def grid_dims(w: float, h: float, cells_short: int = GRID_CELLS) -> tuple[int, int, float]:
    """(cols, rows, cell size): square cells tiling at least the whole frame, centred."""
    cell = min(w, h) / cells_short
    return math.ceil(w / cell), math.ceil(h / cell), cell


def grid_centre(col: int, row: int, cols: int, rows: int, cell: float) -> tuple[float, float]:
    return (col + 0.5 - cols / 2) * cell, (row + 0.5 - rows / 2) * cell


def bloom_u(col: int, row: int, cols: int, rows: int) -> float:
    """0 at the grid centre, 1 at the corners: dots open from the middle outwards."""
    d = math.hypot((col + 0.5 - cols / 2) / (cols / 2), (row + 0.5 - rows / 2) / (rows / 2))
    return clamp01(d / math.sqrt(2))


def checker_u(col: int, row: int, cols: int, rows: int) -> float:
    """0 at the bottom-left cell, 1 at the top-right: squares turn over in a diagonal wave."""
    return (col + row) / max(1, cols + rows - 2)


def dot_radius(prog: float, cell: float) -> float:
    """Radius of a dot that tiles its cell fully (touching corners) at prog == 1."""
    return prog * cell * math.sqrt(2) / 2 * 1.04


def square_turn(prog: float) -> tuple[float, float]:
    """(side factor, rotation in radians) of a checker square: grows while turning flat."""
    return prog, (1 - prog) * math.pi / 2


def cascade_progress(i: int, n: int, p: float, layer: int) -> float:
    """Blind i of n, for layer 0 (accent, leads) or 1 (real color, follows a little later)."""
    return staggered(i, n, lagged(p, 0.25 * layer), 0.7)


def cascade_from_top(i: int) -> bool:
    """Alternate blinds grow from the top and from the bottom."""
    return i % 2 == 1


def sector_points(cx: float, cy: float, r: float, a0: float, a1: float, steps: int = 14):
    """Pie slice polygon from angle a0 to a1 (radians), apex at (cx, cy)."""
    pts = [(cx, cy)]
    for s in range(steps + 1):
        a = a0 + (a1 - a0) * s / steps
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def pinwheel_wedge(i: int, n: int, p: float, stagger: float = 0.7) -> tuple[float, float]:
    """(start angle, end angle) of wedge i: each wedge opens clockwise from its own start while
    the whole wheel unwinds the last quarter turn, so everything ends up axis-aligned."""
    sector = 2 * math.pi / n
    prog = staggered(i, n, p, stagger)
    unwind = (1 - ease_in_out_cubic(p)) * math.pi / 2
    a0 = i * sector + unwind
    return a0, a0 + sector * prog * 1.02


def swipe_layer_progress(layer: int, p: float) -> float:
    """Layer 0 leads; later layers start 15% of the transition later each."""
    return lagged(p, 0.15 * layer)


def swipe_shear(layer: int) -> float:
    """Leading edges alternate in slant, so they cross each other."""
    return WIPE_SHEAR if layer % 2 == 0 else -WIPE_SHEAR


def orbit_centre(c: int, n: int, p: float, r0: float) -> tuple[float, float]:
    """Circle c of n starts on a ring of radius r0 and spirals into the frame centre."""
    e = ease_in_out_cubic(p)
    angle = 2 * math.pi * c / n + 2 * math.pi * e * 0.75
    r = r0 * (1 - e)
    return r * math.cos(angle), r * math.sin(angle)


def orbit_radius(c: int, n: int, p: float, max_radius: float) -> float:
    """Circles grow with a stagger; at p == 1 each one covers the whole frame alone."""
    return staggered(c, n, p, 0.5) * max_radius


# --- motion and effects around the transitions -----------------------------------------------

ZOOM_PEAK = 0.06  # camera push-in at the middle of a transition
TILT_PEAK = 0.04  # radians of camera roll, swinging one way then the other
BREATH = 0.012  # slow zoom breathing while a color is held
BOKEH_COUNT = 28
RING_SECONDS = 1.2
SPARK_COUNT = 28
SPARK_SECONDS = 1.1


def ease_out_cubic(x: float) -> float:
    x = clamp01(x)
    return 1 - (1 - x) ** 3


def camera(t: float, p: float, moving: bool, cycle: float) -> tuple[float, float]:
    """(zoom, roll) of the whole picture: a push-in and roll that peak mid-transition, plus a
    slow breath while holding. Both are periodic in `cycle`, so loops stay seamless."""
    breath = 1 + BREATH * math.sin(2 * math.pi * t / cycle)
    if not moving:
        return breath, 0.0
    return breath + ZOOM_PEAK * math.sin(math.pi * p), TILT_PEAK * math.sin(2 * math.pi * p)


def bokeh(i: int, t: float, total: float, w: float, h: float) -> tuple[float, float, float, float]:
    """Soft light dot i: (x, y, radius, opacity). Drifts upward and sways; every motion is a
    whole number of laps over `total`, so the loop is seamless. Deterministic per index."""
    rng = random.Random(7919 * i + 13)
    scale = min(w, h) / 8
    x0, y0 = rng.uniform(-0.55, 0.55) * w, rng.random()
    radius = rng.uniform(0.12, 0.65) * scale
    laps = 1 + i % 3
    sway = rng.uniform(0.2, 0.6) * scale
    phase = rng.uniform(0, 2 * math.pi)
    u = t / total
    margin = 1.0
    y = -h / 2 - margin + ((y0 + laps * u) % 1.0) * (h + 2 * margin)
    x = x0 + sway * math.sin(2 * math.pi * u * (1 + i % 2) + phase)
    base = rng.uniform(0.08, 0.22)
    opacity = base * (0.65 + 0.35 * math.sin(2 * math.pi * u * 2 * laps + phase))
    return x, y, radius, opacity


def shock_ring(age: float) -> tuple[float, float] | None:
    """Landing shockwave: (radius as a fraction of the frame diagonal reach, opacity), or None
    when there is none to draw."""
    if not 0 <= age < RING_SECONDS:
        return None
    f = age / RING_SECONDS
    return ease_out_cubic(f), 0.55 * (1 - f) ** 1.5


def spark(i: int, n: int, age: float) -> tuple[float, float, float, float] | None:
    """Landing spark i of n: (angle, distance as a fraction of the short side, opacity, size
    in short-side units), or None when it is gone."""
    if not 0 <= age < SPARK_SECONDS:
        return None
    f = age / SPARK_SECONDS
    angle = 2 * math.pi * i / n + 0.35 * (i % 2)
    reach = 0.35 + 0.35 * ((i * 37) % 5) / 4
    return angle, ease_out_cubic(f) * reach, (1 - f) ** 1.2, 0.012 * (1 - 0.6 * f) * (1 + i % 3)
