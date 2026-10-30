"""Renders a tiny real video through manim to check what unit tests cannot: that shapes added
mid-animation are actually drawn (fx.live) and that run_timeline gives an exact frame count."""

import json
import os
import shutil
import subprocess
import sys
import textwrap
from pathlib import Path

import pytest

pytest.importorskip("manim")
if not (shutil.which("ffmpeg") and shutil.which("ffprobe")):
    pytest.skip("ffmpeg/ffprobe not on PATH", allow_module_level=True)

ROOT = Path(__file__).resolve().parent.parent
FPS = 30
SECONDS = 2.6  # 2.6 * 30 = 78 frames, but 2.6 is not float-exact: manim alone yields 79

SCENE = textwrap.dedent(
    """
    from manim import *
    from motionlab.base import MotionScene

    SECONDS = 2.6

    class Probe(MotionScene):
        gradient_bg = False

        def construct(self):
            def build(t):
                layers = VGroup(Rectangle(width=20, height=12, stroke_width=0)
                                .set_fill(ManimColor("#FF0000"), opacity=1))
                if t >= 1.0:  # a shape that only appears later, covering the centre
                    layers.add(Circle(radius=3, stroke_width=0)
                               .set_fill(ManimColor("#0000FF"), opacity=1))
                return layers

            self.run_timeline(SECONDS, build)
    """
)


@pytest.fixture(scope="module")
def video(tmp_path_factory):
    work = tmp_path_factory.mktemp("render")
    scene = work / "probe_scene.py"
    scene.write_text(SCENE)
    env = {
        **os.environ,
        "PYTHONPATH": f"{ROOT}{os.pathsep}{os.environ.get('PYTHONPATH', '')}",
        "MOTIONLAB_FORMAT": "horizontal",
        "MOTIONLAB_FPS": str(FPS),
        "MOTIONLAB_SCALE": "0.1",
    }
    cmd = [
        sys.executable, "-m", "manim", "render", str(scene), "Probe",
        "--media_dir", str(work / "media"), "-o", "probe", "-v", "WARNING",
        "--progress_bar", "none", "--format", "mp4",
    ]  # fmt: skip
    subprocess.run(cmd, env=env, check=True, capture_output=True, cwd=work)
    return next((work / "media").rglob("probe.mp4"))


def center_pixel(video: Path, at: float) -> tuple[int, int, int]:
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-ss", str(at), "-i", str(video), "-frames:v", "1",
         "-vf", "format=rgb24,crop=1:1:iw/2:ih/2", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
        capture_output=True, check=True,
    ).stdout  # fmt: skip
    return raw[0], raw[1], raw[2]


def test_frame_count_is_exact(video):
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-count_frames",
         "-show_entries", "stream=nb_read_frames", "-of", "json", str(video)],
        capture_output=True, text=True, check=True,
    ).stdout  # fmt: skip
    assert int(json.loads(out)["streams"][0]["nb_read_frames"]) == round(SECONDS * FPS)


def test_shape_added_mid_animation_is_drawn(video):
    r, g, b = center_pixel(video, 0.5)
    assert r > 200 and b < 60  # before: only the red background
    r, g, b = center_pixel(video, 2.0)
    assert b > 200 and r < 60  # after: the blue circle is really on screen
