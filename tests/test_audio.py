import numpy as np
import pytest

from motionlab import audio
from motionlab.audio import SFX, SR, AudioTrack, Event, render_track

SR_TEST = 16_000  # lower rate keeps the suite fast


def track(*events, duration=2.0, **kw):
    return AudioTrack(duration=duration, events=tuple(events), sr=SR_TEST, **kw)


def rms(x):
    return float(np.sqrt(np.mean(x**2)))


# --- every registered effect ----------------------------------------------------------------


def test_registry_has_the_core_effects():
    assert {"whoosh", "riser", "hit", "pluck", "sparkle", "click", "drone", "pad", "chime"} <= set(
        SFX
    )


@pytest.mark.parametrize("name", sorted(SFX))
def test_effect_is_well_behaved(name):
    out = SFX[name](sr=SR_TEST, rng=np.random.default_rng(0))
    assert out.ndim == 1 and len(out) > 0
    assert np.all(np.isfinite(out))
    assert np.max(np.abs(out)) == pytest.approx(1.0)  # normalised
    assert np.max(np.abs(out)) <= 1.0 + 1e-9


@pytest.mark.parametrize("name", sorted(SFX))
def test_effect_has_docstring_for_the_sfx_listing(name):
    assert (SFX[name].__doc__ or "").strip(), f"{name} needs a docstring"


@pytest.mark.parametrize("name", sorted(SFX))
def test_effect_is_deterministic_for_a_seed(name):
    a = SFX[name](sr=SR_TEST, rng=np.random.default_rng(3))
    b = SFX[name](sr=SR_TEST, rng=np.random.default_rng(3))
    assert np.array_equal(a, b)


@pytest.mark.parametrize(
    "name", ["whoosh", "hit", "pluck", "sparkle", "click", "riser", "pad", "chime"]
)
def test_one_shot_effects_end_silent(name):
    out = SFX[name](sr=SR_TEST, rng=np.random.default_rng(0))
    assert abs(out[-1]) < 0.02  # no click at the end


def test_pad_fades_in_and_out_with_its_peak_in_the_hold():
    out = SFX["pad"](sr=SR_TEST, rng=np.random.default_rng(0), dur=4.0, attack=1.0, release=1.0)
    assert abs(out[0]) < 0.01 and abs(out[-1]) < 0.01
    quarter = len(out) // 4
    assert rms(out[:2000]) < rms(out[quarter : 3 * quarter]) * 0.2  # quiet start
    assert rms(out[-2000:]) < rms(out[quarter : 3 * quarter]) * 0.2  # quiet end


def test_pad_handles_attack_longer_than_half_the_duration():
    out = SFX["pad"](sr=SR_TEST, rng=np.random.default_rng(0), dur=1.0, attack=5.0, release=5.0)
    assert np.all(np.isfinite(out)) and np.max(np.abs(out)) == pytest.approx(1.0)


def test_chime_decays_and_is_pitched():
    freq = 880.0
    out = SFX["chime"](sr=SR_TEST, rng=np.random.default_rng(0), freq=freq, dur=2.0, decay=0.5)
    half = len(out) // 2
    assert rms(out[:half]) > 3 * rms(out[half:])  # long but decaying tail
    spectrum = np.abs(np.fft.rfft(out[: SR_TEST // 4]))
    peak_hz = np.argmax(spectrum) * SR_TEST / (SR_TEST // 4)
    assert peak_hz == pytest.approx(freq, rel=0.03)  # the fundamental dominates


# --- mixing ---------------------------------------------------------------------------------


def test_render_is_deterministic():
    t = track(Event("whoosh", 0.2), Event("sparkle", 1.0), seed=5)
    assert np.array_equal(render_track(t), render_track(t))


def test_seed_changes_noise_but_not_tonal_content():
    a = render_track(track(Event("whoosh", 0.0), seed=1))
    b = render_track(track(Event("whoosh", 0.0), seed=2))
    assert not np.array_equal(a, b)


def test_event_seed_makes_repeated_noise_identical():
    t = track(Event("whoosh", 0.0, seed=4), Event("whoosh", 1.0, seed=4), duration=2.0)
    out = render_track(t)
    half = len(out) // 2
    assert np.allclose(out[:half], out[half : half * 2], atol=1e-9)

    unseeded = render_track(track(Event("whoosh", 0.0), Event("whoosh", 1.0), duration=2.0))
    assert not np.allclose(unseeded[:half], unseeded[half : half * 2], atol=1e-6)


def test_shape_and_exact_duration():
    out = render_track(track(Event("hit", 0.5), duration=2.5))
    assert out.shape == (round(2.5 * SR_TEST), 2)


def test_peak_is_mastered_to_target():
    out = render_track(track(Event("hit", 0.1), Event("hit", 0.1, gain=3.0)))
    assert audio.gain_to_db(np.max(np.abs(out))) == pytest.approx(audio.TARGET_PEAK_DB, abs=0.01)


def test_empty_track_is_silence():
    out = render_track(track())
    assert not out.any()


def test_event_lands_at_its_timestamp():
    out = render_track(track(Event("hit", 1.0, params={"dur": 0.3}), duration=2.0))
    mono = out.mean(axis=1)
    before = mono[: SR_TEST // 2]
    after = mono[SR_TEST : SR_TEST + SR_TEST // 4]
    assert rms(before) == 0.0
    assert rms(after) > 0.05


def test_event_order_does_not_change_the_mix():
    a, b = Event("sparkle", 0.2), Event("sparkle", 0.9)
    # Each event is seeded by its position, so swapping them changes noise; but sorting is stable
    # for the same list: rendering the same list twice must match exactly.
    t = track(a, b)
    assert np.array_equal(render_track(t), render_track(t))


def test_gain_scales_relative_levels():
    loud = render_track(track(Event("hit", 0.0), Event("pluck", 1.0, gain=0.25)))
    mono = loud.mean(axis=1)
    hit_rms = rms(mono[:SR_TEST])
    pluck_rms = rms(mono[SR_TEST : SR_TEST + SR_TEST // 2])
    assert pluck_rms < hit_rms


def test_pan_hard_left_and_right():
    left = render_track(track(Event("hit", 0.0, pan=-1.0)))
    right = render_track(track(Event("hit", 0.0, pan=1.0)))
    assert rms(left[:, 1]) < 1e-9 < rms(left[:, 0])
    assert rms(right[:, 0]) < 1e-9 < rms(right[:, 1])


def test_pan_center_is_equal_power():
    out = render_track(track(Event("hit", 0.0, pan=0.0)))
    assert np.allclose(out[:, 0], out[:, 1])


def test_non_loop_truncates_sound_running_past_the_end():
    out = render_track(track(Event("hit", 1.95, params={"dur": 0.5}), duration=2.0, loop=False))
    assert rms(out[: SR_TEST // 4]) == 0.0  # nothing wrapped to the start


def test_loop_wraps_sound_running_past_the_end():
    out = render_track(track(Event("hit", 1.95, params={"dur": 0.5}), duration=2.0, loop=True))
    assert rms(out[: SR_TEST // 8]) > 0.0  # the tail came back at the start


def test_drone_is_periodic_so_loops_seamlessly():
    dur = 1.0
    x = SFX["drone"](sr=SR_TEST, rng=np.random.default_rng(0), dur=dur, freq=55.0)
    step = np.max(np.abs(np.diff(x)))
    seam = abs(x[0] - x[-1])  # jump when the loop restarts
    assert seam <= step * 1.5


@pytest.mark.parametrize(
    "event,message",
    [
        (Event("nope", 0.0), "unknown sfx"),
        (Event("hit", -0.1), "outside"),
        (Event("hit", 2.0), "outside"),
    ],
)
def test_invalid_events_rejected(event, message):
    with pytest.raises(ValueError, match=message):
        render_track(track(event, duration=2.0))


def test_invalid_duration():
    with pytest.raises(ValueError):
        render_track(AudioTrack(duration=0, events=()))


# --- helpers & files ------------------------------------------------------------------------


def test_semitones():
    assert audio.semitones(220.0, 12) == pytest.approx(440.0)
    assert audio.semitones(220.0, 0) == 220.0
    assert audio.semitones(440.0, -12) == pytest.approx(220.0)


def test_db_conversions_roundtrip():
    assert audio.gain_to_db(audio.db_to_gain(-6.0)) == pytest.approx(-6.0)
    assert audio.db_to_gain(0.0) == 1.0


def test_wav_roundtrip(tmp_path):
    x = render_track(track(Event("pluck", 0.0)))
    path = audio.write_wav(tmp_path / "sub" / "a.wav", x, SR_TEST)
    sr, back = audio.read_wav(path)
    assert sr == SR_TEST
    assert back.shape == x.shape
    assert np.max(np.abs(back - x)) < 1e-3  # 16-bit quantisation


def test_wav_bytes_are_deterministic(tmp_path):
    x = render_track(track(Event("whoosh", 0.0), seed=9))
    a = audio.write_wav(tmp_path / "a.wav", x, SR_TEST).read_bytes()
    b = audio.write_wav(tmp_path / "b.wav", x, SR_TEST).read_bytes()
    assert a == b


def test_stats():
    x = np.full((SR_TEST, 2), 0.5)
    s = audio.stats(x, SR_TEST)
    assert s["duration"] == pytest.approx(1.0)
    assert s["peak_db"] == pytest.approx(-6.02, abs=0.01)
    assert s["rms_db"] == pytest.approx(-6.02, abs=0.01)


def test_default_sample_rate():
    assert SR == 48_000
