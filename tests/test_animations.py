"""Every animation folder (animations/<name>/) must be valid and self-consistent."""

import ast
import importlib.util
from pathlib import Path

import numpy as np
import pytest

from motionlab import audio, sound
from motionlab.cli import list_scenes

ANIMATIONS = Path(__file__).resolve().parent.parent / "animations"
SCENE_FILES = sorted(ANIMATIONS.glob("*/scene.py"))
SOUND_FILES = sorted(ANIMATIONS.glob("*/sound.py"))


@pytest.mark.parametrize("path", SCENE_FILES, ids=lambda p: p.parent.name)
def test_scene_file_is_valid(path):
    ast.parse(path.read_text())
    assert list_scenes(path), f"{path.parent.name} defines no Scene subclass"


@pytest.mark.parametrize("path", SCENE_FILES, ids=lambda p: p.parent.name)
def test_scene_uses_motion_base(path):
    # importing motionlab.base applies format/fps from the environment before Scene creation
    assert "from motionlab.base import MotionScene" in path.read_text()


def _tracks(path: Path) -> set[str]:
    spec = importlib.util.spec_from_file_location("_t", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return set(module.TRACKS)


@pytest.mark.parametrize("path", SOUND_FILES, ids=lambda p: p.parent.name)
def test_sound_file_sits_next_to_a_scene_file(path):
    scene_file = path.with_name("scene.py")
    assert scene_file.exists(), f"{path.parent.name} has sound.py but no scene.py"
    assert _tracks(path) <= set(list_scenes(scene_file))


def _all_tracks():
    for path in SOUND_FILES:
        for scene in _tracks(path):
            yield pytest.param(path, scene, id=f"{path.parent.name}:{scene}")


@pytest.mark.parametrize("path,scene", list(_all_tracks()))
def test_track_renders_clean(path, scene):
    track = sound.load_track(path, scene)
    out = audio.render_track(track)
    assert out.shape == (track.n_samples, 2)
    assert np.all(np.isfinite(out))
    assert audio.stats(out, track.sr)["peak_db"] == pytest.approx(audio.TARGET_PEAK_DB, abs=0.01)
    assert audio.stats(out, track.sr)["rms_db"] > -40  # not near-silent


@pytest.mark.parametrize("path,scene", list(_all_tracks()))
def test_track_is_deterministic(path, scene):
    track = sound.load_track(path, scene)
    assert np.array_equal(audio.render_track(track), audio.render_track(track))
