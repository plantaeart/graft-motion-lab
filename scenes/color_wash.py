"""Calm full-screen color washes: each color is replaced by the next with a different, layered,
satisfying transition (bloom, pinwheel, cascade, swipes, orbit, checker). Seamless loop."""

import os

from manim import *

from motionlab import fx, washes
from motionlab.base import MotionScene
from motionlab.formats import ENV_PALETTE
from motionlab.theme import get_palette
from motionlab.washes import DEFAULT_TIMING as TIMING

# --- Easy-to-tweak parameters -------------------------------------------------
# Pacing (hold, transition length, number of colors) lives in motionlab/washes.py as
# DEFAULT_TIMING, shared with sounds/color_wash.py so picture and sound stay in sync.
# Transition styles and their order: washes.KINDS. Palette: --palette, default below.
DEFAULT_PALETTE = "calm"
EDGE_COLOR = "#FFFFFF"  # soft light rim on the incoming color
EDGE_WIDTH = 7
RING_WIDTH = 9  # landing shockwave ring
GRADIENT_LIGHT = 0.16  # each shape fades from a lighter tint (top-left) to its color
DARK = "#000000"  # the outgoing color dims slightly towards this while it is covered


class ColorWash(MotionScene):
    gradient_bg = False  # the washes cover the whole frame

    def construct(self):
        pal = get_palette(os.environ.get(ENV_PALETTE) or DEFAULT_PALETTE)
        colors = washes.wash_palette(pal.colors, TIMING.count)
        w, h = config.frame_width, config.frame_height
        vertical = fx.is_vertical()

        def style(shape, fill, p, rim=True, flat=False):
            if flat:  # tiles must not show their own gradients as a visible grid
                shape.set_fill(ManimColor(fill), opacity=1)
            else:
                tint = washes.mix_hex(fill, "#FFFFFF", GRADIENT_LIGHT)
                shape.set_fill([ManimColor(tint), ManimColor(fill)], opacity=1)
            if rim:
                shape.set_stroke(EDGE_COLOR, width=EDGE_WIDTH, opacity=washes.edge_opacity(p))
            else:
                shape.set_stroke(width=0)
            return shape

        def circle(radius, center, fill, p, flat=False):
            return style(Circle(radius=radius).move_to([*center, 0]), fill, p, flat=flat)

        def compose(t):
            k, p, moving = TIMING.state(t)
            old = colors[k]
            new = colors[(k + 1) % TIMING.count]
            shown = washes.mix_hex(old, DARK, washes.base_dim(p)) if moving else old
            layers = VGroup(
                Rectangle(width=w * 1.5, height=h * 1.5, stroke_width=0).set_fill(
                    [
                        ManimColor(washes.mix_hex(shown, "#FFFFFF", GRADIENT_LIGHT)),
                        ManimColor(shown),
                    ],
                    opacity=1,
                )
            )
            if not moving:
                return layers

            kind = washes.kind_for(k)
            light = washes.accent_color(new)
            r_max = washes.max_distance(0, 0, w, h)
            if kind == "bloom":
                cols, rows, cell = washes.grid_dims(w, h)
                # light backdrop opening from the centre, then a grid of dots that settle to color
                r = washes.iris_radius(p, 0, 0, w, h) * 0.8
                if r > 1e-3:
                    layers.add(circle(r, (0.0, 0.0), washes.mix_hex(old, light, 0.6), p))
                for row in range(rows):
                    for col in range(cols):
                        u = washes.bloom_u(col, row, cols, rows)
                        prog = washes.staggered_t(u, p, 0.9)
                        radius = washes.dot_radius(prog, cell)
                        if radius > 1e-3:
                            cx, cy = washes.grid_centre(col, row, cols, rows, cell)
                            dot = circle(
                                radius, (cx, cy), washes.mix_hex(light, new, prog), p, flat=True
                            )
                            dot.set_stroke(width=0)
                            layers.add(dot)
            elif kind == "pinwheel":
                n = washes.PINWHEEL_WEDGES
                for i in range(n):
                    a0, a1 = washes.pinwheel_wedge(i, n, p)
                    if a1 - a0 > 1e-3:
                        pts = washes.sector_points(0, 0, r_max * 1.05, a0, a1)
                        mid = washes.mix_hex(light, new, (i % 2) * 0.5 + 0.25)
                        wedge = Polygon(*[[x, y, 0] for x, y in pts])
                        layers.add(style(wedge, mid if p < 0.999 else new, p, rim=False))
                # the real color grows from the hub and swallows the wedges at the end
                hub = washes.iris_radius(washes.lagged(p, 0.4), 0, 0, w, h)
                if hub > 1e-3:
                    layers.add(circle(hub, (0.0, 0.0), new, p))
            elif kind == "cascade":
                n = washes.BLIND_COUNT
                col_w = w / n
                for layer, fill in enumerate((light, new)):
                    for i in range(n):
                        prog = washes.cascade_progress(i, n, p, layer)
                        if prog <= 1e-3:
                            continue
                        height = (h + 0.1) * prog
                        strip = Rectangle(width=col_w + 0.03, height=height, stroke_width=0)
                        x = -w / 2 + (i + 0.5) * col_w
                        if washes.cascade_from_top(i):
                            y = h / 2 + 0.05 - height / 2
                        else:
                            y = -h / 2 - 0.05 + height / 2
                        layers.add(style(strip.move_to([x, y, 0]), fill, p, rim=False))
            elif kind == "swipes":
                length, across = (h, w) if vertical else (w, h)
                tones = (light, washes.mix_hex(old, new, 0.6), new)
                for layer in range(washes.SWIPE_LAYERS):
                    lp = washes.swipe_layer_progress(layer, p)
                    if lp <= 0:
                        continue
                    pts = washes.wipe_polygon(lp, length, across, washes.swipe_shear(layer))
                    xy = [(c, a) if vertical else (a, c) for a, c in pts]
                    poly = Polygon(*[[x, y, 0] for x, y in xy])
                    layers.add(style(poly, tones[layer], lp))
            elif kind == "orbit":
                n = washes.ORBIT_CIRCLES
                tones = (light, washes.mix_hex(light, new, 0.5), new)
                for c in range(n):
                    radius = washes.orbit_radius(c, n, p, r_max)
                    if radius > 1e-3:
                        centre = washes.orbit_centre(c, n, p, min(w, h) * 0.45)
                        layers.add(circle(radius, centre, tones[c % len(tones)], p))
            elif kind == "checker":
                cols, rows, cell = washes.grid_dims(w, h)
                for row in range(rows):
                    for col in range(cols):
                        u = washes.checker_u(col, row, cols, rows)
                        prog = washes.staggered_t(u, p, 1.0)
                        side, angle = washes.square_turn(prog)
                        if side <= 1e-3:
                            continue
                        cx, cy = washes.grid_centre(col, row, cols, rows, cell)
                        sq = Square(side_length=cell * side * 1.02, stroke_width=0)
                        sq.rotate(angle).move_to([cx, cy, 0])
                        tone = washes.mix_hex(light, new, prog)
                        layers.add(style(sq, tone, p, rim=False, flat=True))
            return layers

        def build(t):
            k, p, moving = TIMING.state(t)
            scene = compose(t)
            zoom, roll = washes.camera(t, p, moving, TIMING.cycle)
            scene.scale(zoom).rotate(roll)
            light = washes.accent_color(colors[k])
            out = VGroup(scene)

            # drifting soft light dots, parallax over the picture
            for i in range(washes.BOKEH_COUNT):
                x, y, r, op = washes.bokeh(i, t, TIMING.total_seconds, w, h)
                out.add(
                    Circle(radius=r, stroke_width=0).set_fill(WHITE, opacity=op).move_to([x, y, 0])
                )

            # on landing: a shockwave ring and a burst of sparks from the centre
            age = TIMING.since_landing(t)
            ring = washes.shock_ring(age)
            if ring:
                frac, op = ring
                reach = washes.max_distance(0, 0, w, h) * 0.9
                out.add(
                    Circle(radius=max(frac * reach, 1e-3))
                    .set_fill(opacity=0)
                    .set_stroke(WHITE, width=RING_WIDTH * (1 - frac * 0.7), opacity=op)
                )
            short = min(w, h)
            for i in range(washes.SPARK_COUNT):
                sp = washes.spark(i, washes.SPARK_COUNT, age)
                if sp is None:
                    continue
                angle, dist, op, size = sp
                dot = Circle(radius=size * short, stroke_width=0)
                dot.set_fill(ManimColor(light), opacity=op * 0.9)
                out.add(
                    dot.move_to([np.cos(angle) * dist * short, np.sin(angle) * dist * short, 0])
                )
            return out

        self.run_timeline(TIMING.total_seconds, build)
