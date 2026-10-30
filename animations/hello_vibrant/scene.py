"""Demo scene: glowing pulsing rings, orbiting dots, gradient title. Works in any format."""

from manim import *

from motionlab import fx
from motionlab.base import MotionScene

# --- Easy-to-tweak parameters -------------------------------------------------
TITLE = "MOTION LAB"
RING_COUNT = 6
RING_START = 0.6
RING_STEP = 0.45
PULSE_AMPLITUDE = 0.12
ORBIT_SECONDS = 3.0
HOLD = 1.0


class HelloVibrant(MotionScene):
    def construct(self):
        pal = self.palette
        safe = self.safe

        # Layout adapts to orientation: side by side when wide, stacked when tall.
        ring_center = fx.orient(LEFT * 3.4, UP * 1.8)
        title_center = fx.orient(RIGHT * 3.8, DOWN * 2.6)

        title = fx.gradient_text(TITLE, pal.colors, font_size=96)
        # Horizontal: keep clear of the outer orbit (right edge ~ x=-0.1) and the frame edge.
        fx.fit(title, max_width=fx.orient(5.2, safe.width))
        title.move_to(title_center)

        t = ValueTracker(0)

        def make_ring(i):
            color = pal.colors[i % len(pal.colors)]

            def build():
                radius = (
                    RING_START
                    + RING_STEP * i
                    + PULSE_AMPLITUDE * np.sin(TAU * t.get_value() + i * 0.8)
                )
                halo = [
                    Circle(radius=radius, stroke_color=color, stroke_width=w, stroke_opacity=op)
                    for w, op in ((24, 0.10), (12, 0.25), (5, 1.0))
                ]
                return VGroup(*halo).move_to(ring_center)

            return build

        rings = [always_redraw(make_ring(i)) for i in range(RING_COUNT)]

        orbit_radius = RING_START + RING_STEP * (RING_COUNT - 1) + 0.5
        dots = VGroup()
        for i in range(3):
            dot = Dot(radius=0.12, color=pal.colors[(i + 1) % len(pal.colors)])
            phase = TAU * i / 3

            def orbit(m, phase=phase):
                a = phase + TAU * t.get_value()
                m.move_to(ring_center + orbit_radius * np.array([np.cos(a), np.sin(a), 0]))

            dot.add_updater(orbit)
            dots.add(fx.glow(dot, color=dot.get_fill_color(), layers=3))

        # Choreography: rings pop in, title writes, everything loops once, burst out.
        self.add(*rings)
        self.play(LaggedStart(*[FadeIn(r, scale=0.3) for r in rings], lag_ratio=0.12), run_time=1.5)
        self.play(Write(title), run_time=1.0)
        self.add(dots)
        self.play(t.animate.set_value(1), run_time=ORBIT_SECONDS, rate_func=linear)

        burst = fx.burst_lines(ring_center, pal.colors)
        self.play(Create(burst, lag_ratio=0), run_time=0.25)
        self.play(FadeOut(burst, scale=1.5), run_time=0.5)
        self.wait(HOLD)
