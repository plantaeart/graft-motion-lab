"""Every project soundtrack in sounds/ must be valid and consistent with its scene."""

from pathlib import Path

import numpy as np
import pytest

from motionlab import audio, sound
from motionlab.cli import list_scenes
from motionlab.tunnel import DEFAULT_TIMING, ring_pass_times

ROOT = Path(__file__).resolve().parent.parent
SOUND_FILES = sorted((ROOT / "sounds").glob("*.py"))


@pytest.mark.parametrize("path", SOUND_FILES, ids=lambda p: p.name)
def test_sounds_file_matches_a_scene_file(path):
    scene_file = ROOT / "scenes" / path.name
    assert scene_file.exists(), f"sounds/{path.name} has no scenes/{path.name}"
    scenes = set(list_scenes(scene_file))
    module_tracks = _tracks(path)
    assert module_tracks <= scenes, f"tracks for unknown scenes: {module_tracks - scenes}"


def _tracks(path: Path) -> set[str]:
    import importlib.util

    spec = importlib.util.spec_from_file_location("_t", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return set(module.TRACKS)


def _all_tracks():
    for path in SOUND_FILES:
        for scene in _tracks(path):
            yield pytest.param(path, scene, id=f"{path.stem}:{scene}")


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


# --- tunnel specifics: picture and sound share DEFAULT_TIMING ----------------------------------


def test_tunnel_track_duration_matches_video():
    track = sound.load_track(ROOT / "sounds" / "tunnel_loop.py", "TunnelLoop")
    assert track.duration == pytest.approx(DEFAULT_TIMING.total_seconds)
    assert track.loop is True


def test_tunnel_has_a_pluck_for_every_ring_at_its_pass_time():
    track = sound.load_track(ROOT / "sounds" / "tunnel_loop.py", "TunnelLoop")
    plucks = sorted(e.t for e in track.events if e.sfx == "pluck")
    expected = sorted(t for t, _ in ring_pass_times(DEFAULT_TIMING))
    assert plucks == pytest.approx(expected)


def test_tunnel_pitch_follows_ring_color():
    track = sound.load_track(ROOT / "sounds" / "tunnel_loop.py", "TunnelLoop")
    by_time = {round(e.t, 6): e.params["freq"] for e in track.events if e.sfx == "pluck"}
    n = DEFAULT_TIMING.total_shifts
    ring_freqs = [by_time[round(t, 6)] for t, _ in ring_pass_times(DEFAULT_TIMING)]
    colors = 4
    for m in range(n - colors):
        assert ring_freqs[m] == pytest.approx(ring_freqs[m + colors])  # same color, same note


def test_tunnel_audio_loop_halves_are_identical():
    """The video is two identical cycles, so the audio must be too (seamless loop)."""
    track = sound.load_track(ROOT / "sounds" / "tunnel_loop.py", "TunnelLoop")
    out = audio.render_track(track)
    half = len(out) // 2
    first, second = out[:half], out[half : half * 2]
    assert np.allclose(first, second, atol=1e-3)


def test_ring_pass_times_are_evenly_spaced_and_start_at_zero():
    times = [t for t, _ in ring_pass_times(DEFAULT_TIMING)]
    assert times[0] == 0.0
    gaps = np.diff(times)
    assert np.allclose(gaps, DEFAULT_TIMING.seconds_per_shift)
    assert times[-1] < DEFAULT_TIMING.total_seconds
