import math

import pytest

from motionlab.tunnel import TunnelParams, compute, smoothstep

PARAMS = TunnelParams()
SYMMETRY = 2 * math.pi / PARAMS.sides


@pytest.mark.parametrize("p", [0.0, 0.37, 1.5, 3.99, 7.25])
def test_loop_is_seamless(p):
    """Frame p and frame p + shifts_per_loop must be visually identical."""
    rings_a, sparks_a = compute(p, PARAMS)
    rings_b, sparks_b = compute(p + PARAMS.shifts_per_loop, PARAMS)

    assert len(rings_a) == len(rings_b)
    for a, b in zip(rings_a, rings_b, strict=True):
        assert a.u == pytest.approx(b.u)
        assert a.color_index == b.color_index
        assert a.radius == pytest.approx(b.radius)
        assert a.alpha == pytest.approx(b.alpha)
        assert a.cx == pytest.approx(b.cx, abs=1e-9)
        assert a.cy == pytest.approx(b.cy, abs=1e-9)
        # polygon rotation only needs to match modulo its own symmetry
        delta = (a.rotation - b.rotation) % SYMMETRY
        assert min(delta, SYMMETRY - delta) == pytest.approx(0, abs=1e-9)

    assert len(sparks_a) == len(sparks_b)
    for a, b in zip(sparks_a, sparks_b, strict=True):
        assert (a.x, a.y) == pytest.approx((b.x, b.y), abs=1e-9)
        assert a.color_index == b.color_index
        assert a.size == pytest.approx(b.size)


def test_advancing_one_shift_moves_rings_onto_neighbours():
    rings_a, _ = compute(2.0, PARAMS)
    rings_b, _ = compute(3.0, PARAMS)
    # ring depths are identical; only the colors rotate by one step
    for a, b in zip(rings_a, rings_b, strict=True):
        assert a.u == pytest.approx(b.u)
        assert b.color_index == (a.color_index + 1) % PARAMS.n_colors


def test_ordered_far_to_near_and_alpha_bounded():
    rings, sparks = compute(0.6, PARAMS)
    for items in (rings, sparks):
        us = [i.u for i in items]
        assert us == sorted(us, reverse=True)
        assert all(0.0 <= i.alpha <= 1.0 for i in items)


def test_perspective_scale_grows_toward_camera():
    rings, _ = compute(0.0, PARAMS)
    scales = [r.scale for r in rings]
    assert scales == sorted(scales)  # far to near = increasing scale


def test_fade_at_both_ends():
    rings, _ = compute(0.5, PARAMS)  # a ring is half a step from passing the camera
    assert rings[0].alpha < 0.05  # farthest ring almost invisible
    assert rings[-1].alpha < 0.05  # ring passing the camera has faded out
    assert max(r.alpha for r in rings) > 0.5  # but the tunnel itself is clearly visible


def test_nothing_behind_the_camera():
    rings, sparks = compute(5.5, PARAMS)
    for item in (*rings, *sparks):
        assert PARAMS.near + item.u * PARAMS.spacing >= PARAMS.min_z


def test_deterministic():
    assert compute(1.234, PARAMS) == compute(1.234, PARAMS)


def test_sparks_per_ring_respected():
    _, sparks = compute(0.0, TunnelParams(sparks_per_ring=0))
    assert sparks == []


@pytest.mark.parametrize(
    "kwargs",
    [
        {"shifts_per_loop": 6, "n_colors": 4},  # not a multiple: color jump at the loop point
        {"sides": 2},
        {"spacing": 0},
        {"ring_count": 2},
    ],
)
def test_invalid_params(kwargs):
    with pytest.raises(ValueError):
        TunnelParams(**kwargs)


def test_smoothstep_edges():
    assert smoothstep(-1) == 0 and smoothstep(2) == 1
    assert smoothstep(0.5) == pytest.approx(0.5)
