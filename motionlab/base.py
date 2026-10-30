"""MotionScene: base class for every scene.

Importing this module applies the render spec (format, fps, scale) from the environment to
manim's global config, which must happen before any Scene is instantiated. Scenes therefore
always start with `from motionlab.base import MotionScene`.
"""

from __future__ import annotations

from manim import ManimColor, Mobject, Scene, ValueTracker, config

from . import fx
from .formats import apply_to_manim, from_env
from .theme import get_palette

SPEC = from_env()
apply_to_manim(SPEC)
config.background_color = ManimColor(get_palette().bg_bottom)


class MotionScene(Scene):
    gradient_bg = True

    def setup(self):
        super().setup()
        self.spec = SPEC
        self.palette = get_palette()
        if self.gradient_bg:
            self.add(fx.gradient_background(self.palette.bg_top, self.palette.bg_bottom))

    @property
    def safe(self) -> fx.SafeFrame:
        return fx.safe_frame()

    def run_timeline(self, seconds: float, build) -> None:
        """Show `build(t)` (returns a VGroup) for exactly `seconds` of video.

        The scene is a pure function of time: frame i gets t = i / fps, and the video has exactly
        round(seconds * fps) frames (manim's own run_time can add a frame through float
        rounding). Use it for loops: with t in [0, seconds) and build(0) == build(seconds), the
        last frame is one step before the first, so the loop has no hitch.
        """
        fps = config.frame_rate
        frames = round(seconds * fps)
        clock = ValueTracker(0)
        clock.add_updater(lambda m, dt: m.increment_value(dt))
        live = fx.live(lambda: build(clock.get_value()))

        def draw_only_live(_, dt):
            # Manim's renderer redraws the "moving mobjects" it captured when the animation
            # began. Our children are replaced every frame, so those captured objects would
            # stay on screen, drawn over the new ones. Point the renderer at the live group.
            self.moving_mobjects = [live]

        syncer = Mobject()
        syncer.add_updater(draw_only_live)
        self.add(clock, live, syncer)  # order matters: tick, rebuild, then sync
        self.wait((frames - 0.5) / fps)  # half a frame of slack makes the frame count exact
