import pytest

from motionlab import formats
from motionlab.formats import RenderSpec


def test_horizontal_defaults():
    spec = RenderSpec()
    assert (spec.width, spec.height) == (1920, 1080)
    assert spec.fps == 60
    assert not spec.is_vertical
    assert spec.frame_height == 8.0
    assert spec.frame_width == pytest.approx(8 * 16 / 9)


def test_vertical_keeps_short_side_at_8_units():
    spec = RenderSpec("vertical")
    assert (spec.width, spec.height) == (1080, 1920)
    assert spec.is_vertical
    assert spec.frame_width == 8.0
    assert spec.frame_height == pytest.approx(8 * 16 / 9)


def test_square():
    spec = RenderSpec("square")
    assert (spec.frame_width, spec.frame_height) == (8.0, 8.0)


@pytest.mark.parametrize("fmt", list(formats.BASE_SIZES))
@pytest.mark.parametrize("scale", [0.25, 0.33, 0.5, 0.75, 1.0, 2.0])
def test_pixel_dimensions_are_always_even(fmt, scale):
    spec = RenderSpec(fmt, scale=scale)
    assert spec.width % 2 == 0 and spec.height % 2 == 0


def test_draft_scale_halves_resolution():
    spec = RenderSpec("vertical", scale=0.5)
    assert (spec.width, spec.height) == (540, 960)


@pytest.mark.parametrize("fps", [30, 60, 120])
def test_label(fps):
    assert RenderSpec("vertical", fps).label == f"vertical_{fps}fps"


@pytest.mark.parametrize(
    "kwargs",
    [{"format": "cinema"}, {"fps": 0}, {"fps": 1000}, {"scale": 0}, {"scale": -1}],
)
def test_invalid_spec_rejected(kwargs):
    with pytest.raises(ValueError):
        RenderSpec(**kwargs)


def test_parse_format_list():
    assert formats.parse_format_list("vertical") == ["vertical"]
    assert formats.parse_format_list("horizontal, vertical") == ["horizontal", "vertical"]
    assert formats.parse_format_list("all") == ["horizontal", "vertical"]
    assert formats.parse_format_list("all,vertical,square") == ["horizontal", "vertical", "square"]


@pytest.mark.parametrize("bad", ["", "  ,", "tv"])
def test_parse_format_list_errors(bad):
    with pytest.raises(ValueError):
        formats.parse_format_list(bad)


def test_parse_fps_list():
    assert formats.parse_fps_list("30,60,120") == [30, 60, 120]
    assert formats.parse_fps_list("60,60") == [60]


@pytest.mark.parametrize("bad", ["", "abc", "0", "999"])
def test_parse_fps_list_errors(bad):
    with pytest.raises(ValueError):
        formats.parse_fps_list(bad)


def test_env_roundtrip():
    spec = RenderSpec("vertical", 120, 0.5)
    env = formats.env_for(spec, palette="aurora")
    assert env[formats.ENV_PALETTE] == "aurora"
    assert formats.from_env(env) == spec


def test_from_env_defaults():
    assert formats.from_env({}) == RenderSpec()
