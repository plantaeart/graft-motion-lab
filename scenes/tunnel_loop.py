"""First-person flight through a colorful hexagonal tunnel. Seamless loop."""

from dataclasses import replace

from manim import *

from motionlab.base import MotionScene
from motionlab.tunnel import DEFAULT_TIMING as TIMING
from motionlab.tunnel import TunnelParams, compute

# --- Easy-to-tweak parameters -------------------------------------------------
# Pacing (loop length, loops, rings per loop) lives in motionlab/tunnel.py as DEFAULT_TIMING,
# shared with sounds/tunnel_loop.py so picture and sound can never drift apart.
PARAMS = TunnelParams(
    shifts_per_loop=TIMING.shifts_per_loop,  # must be a multiple of the palette size (4)
    sides=6,  # 3 = triangle tunnel, 4 = square, 6 = hexagon, 40 = round
    ring_count=28,  # visible depth
    spacing=0.28,
    stroke=4.5,  # neon line thickness
    twist=0.10,  # spiral twist along depth
    sparks_per_ring=3,
)
RADIUS_FRACTION = 0.30  # ring radius as a share of the longest frame side (fills any format)
SWAY_FRACTION = 0.18  # how much the tunnel snakes, relative to the ring radius
# (stroke width multiplier, opacity): a wide faint layer and a bright core fake a neon glow
GLOW_LAYERS = ((3.4, 0.12), (1.9, 0.28), (1.0, 1.0))
CENTER_GLOW = ((1.7, 0.05), (1.0, 0.10), (0.5, 0.22), (0.18, 0.6))


class TunnelLoop(MotionScene):
    gradient_bg = False  # flat dark background makes the vanishing point read as depth

    def construct(self):
        pal = self.palette
        radius = RADIUS_FRACTION * max(config.frame_width, config.frame_height)
        params = replace(
            PARAMS, n_colors=len(pal.colors), ring_radius=radius, sway=radius * SWAY_FRACTION
        )
        progress = ValueTracker(0)

        def build():
            p = progress.get_value()
            rings, sparks = compute(p, params)
            items = []

            for ring in rings:
                if ring.alpha < 0.01:
                    continue
                color = pal.colors[ring.color_index]
                layers = VGroup(
                    *[
                        RegularPolygon(
                            n=params.sides,
                            radius=ring.radius,
                            start_angle=ring.rotation,
                            fill_opacity=0,
                            stroke_color=color,
                            stroke_width=ring.width * width_mult,
                            stroke_opacity=opacity * ring.alpha,
                        ).move_to([ring.cx, ring.cy, 0])
                        for width_mult, opacity in GLOW_LAYERS
                    ]
                )
                items.append((ring.u, layers))

            for spark in sparks:
                if spark.alpha < 0.01:
                    continue
                color = pal.colors[spark.color_index]
                point = [spark.x, spark.y, 0]
                dot = VGroup(
                    Dot(point, radius=spark.size * 2.6, color=color).set_opacity(
                        spark.alpha * 0.25
                    ),
                    Dot(point, radius=spark.size, color=color).set_opacity(spark.alpha),
                )
                items.append((spark.u, dot))

            items.sort(key=lambda item: -item[0])  # far to near

            pulse = 1 + 0.15 * np.sin(TAU * p)  # period of one shift, so it loops too
            glow = VGroup(
                *[
                    Circle(
                        radius=radius * pulse,
                        stroke_width=0,
                        fill_color=pal.text,
                        fill_opacity=opacity,
                    )
                    for radius, opacity in CENTER_GLOW
                ]
            )
            return VGroup(glow, *[obj for _, obj in items])

        self.add(always_redraw(build))
        self.play(
            progress.animate.set_value(TIMING.total_shifts),
            run_time=TIMING.total_seconds,
            rate_func=linear,
        )
