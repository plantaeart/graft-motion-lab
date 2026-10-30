import re

import pytest

from motionlab import theme, timing
from motionlab.formats import ENV_PALETTE

HEX = re.compile(r"^#[0-9A-Fa-f]{6}$")


@pytest.mark.parametrize("name", list(theme.PALETTES))
def test_palettes_are_valid(name):
    pal = theme.get_palette(name)
    assert pal.name == name
    assert len(pal.colors) >= 3
    for color in (pal.bg_top, pal.bg_bottom, pal.text, *pal.colors):
        assert HEX.match(color), color


def test_default_palette(monkeypatch):
    monkeypatch.delenv(ENV_PALETTE, raising=False)
    assert theme.get_palette().name == theme.DEFAULT_PALETTE


def test_palette_from_env(monkeypatch):
    monkeypatch.setenv(ENV_PALETTE, "sunset")
    assert theme.get_palette().name == "sunset"


def test_unknown_palette():
    with pytest.raises(ValueError):
        theme.get_palette("nope")


def test_beat_and_bar():
    assert timing.beat(120) == pytest.approx(0.5)
    assert timing.beat(120, 4) == pytest.approx(2.0)
    assert timing.bar(120) == pytest.approx(2.0)


def test_beat_rejects_bad_tempo():
    with pytest.raises(ValueError):
        timing.beat(0)


@pytest.mark.parametrize("fps,expected", [(30, 150), (60, 300), (120, 600)])
def test_frames_scale_with_fps(fps, expected):
    assert timing.estimate_frames(5.0, fps) == expected
