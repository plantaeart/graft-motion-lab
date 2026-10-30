import math
import re

import pytest

from motionlab import washes
from motionlab.theme import PALETTES
from motionlab.washes import DEFAULT_TIMING, WashTiming

HEX = re.compile(r"^#[0-9A-F]{6}$")
FRAMES = [(14.22, 8.0), (8.0, 14.22), (8.0, 8.0)]  # horizontal, vertical, square


# --- timing ----------------------------------------------------------------------------------


def test_cycle_and_total():
    t = WashTiming(count=6, hold=1.0, transition=1.6)
    assert t.cycle == pytest.approx(2.6)
    assert t.total_seconds == pytest.approx(15.6)
    assert DEFAULT_TIMING.cycle == pytest.approx(3.0)  # 0.8 s hold + 2.2 s layered transition
    assert DEFAULT_TIMING.total_seconds == pytest.approx(18.0)


def test_state_phases():
    t = WashTiming(count=3, hold=1.0, transition=2.0)
    assert t.state(0.0) == washes.WashState(0, 0.0, False)
    assert t.state(0.99) == washes.WashState(0, 0.0, False)
    s = t.state(2.0)  # halfway through the first transition (1.0 .. 3.0)
    assert (s.index, s.transitioning) == (0, True) and s.progress == pytest.approx(0.5)
    assert t.state(3.0) == washes.WashState(1, 0.0, False)  # next color fully visible


def test_state_unpacks_like_a_tuple():
    k, p, moving = WashTiming(count=3, hold=1.0, transition=2.0).state(2.0)
    assert (k, p, moving) == (0, 0.5, True)


def test_loop_is_seamless():
    t = DEFAULT_TIMING
    for time in (0.0, 0.4, 1.3, 2.5, 7.77, t.total_seconds - 0.01):
        a, b = t.state(time), t.state(time + t.total_seconds)
        assert (a.index, a.transitioning) == (b.index, b.transitioning)
        assert a.progress == pytest.approx(b.progress)


def test_last_transition_hands_over_to_the_first_color():
    t = DEFAULT_TIMING
    end = t.total_seconds - 1e-6
    s = t.state(end)
    assert s.index == t.count - 1 and s.transitioning and s.progress == pytest.approx(1.0, abs=1e-3)
    assert t.state(t.total_seconds).index == 0  # wrapped: color 0 showing again


def test_progress_is_monotonic_within_a_transition():
    t = DEFAULT_TIMING
    start = t.transition_start(1)
    values = [t.state(start + t.transition * i / 50).progress for i in range(50)]
    assert values == sorted(values) and values[0] == 0.0
    assert t.state(start + t.transition - 1e-6).progress == pytest.approx(1.0, abs=1e-3)
    assert not t.state(start + t.transition).transitioning  # the next color has landed


def test_landing_and_transition_start_times():
    t = WashTiming(count=4, hold=1.0, transition=1.0)
    assert t.landing_time(0) == 0.0
    assert t.landing_time(1) == pytest.approx(2.0)
    assert t.transition_start(0) == pytest.approx(1.0)
    assert t.transition_start(3) == pytest.approx(7.0)
    # the transition into color k ends exactly when color k lands
    for k in range(1, 4):
        assert t.transition_start(k - 1) + t.transition == pytest.approx(t.landing_time(k))
    assert t.transition_start(3) + t.transition == pytest.approx(t.total_seconds)


@pytest.mark.parametrize(
    "kwargs", [{"count": 1}, {"hold": -1}, {"transition": 0}, {"transition": -2}]
)
def test_invalid_timing(kwargs):
    with pytest.raises(ValueError):
        WashTiming(**kwargs)


def test_kind_cycles_through_all_styles():
    assert [washes.kind_for(k) for k in range(6)] == list(washes.KINDS)
    assert washes.kind_for(6) == washes.kind_for(0)
    assert len(set(washes.KINDS)) == len(washes.KINDS)


# --- easing ----------------------------------------------------------------------------------


def test_easing_endpoints_and_monotonic():
    xs = [i / 100 for i in range(101)]
    ys = [washes.ease_in_out_cubic(x) for x in xs]
    assert ys[0] == 0 and ys[-1] == 1 and ys == sorted(ys)
    assert washes.ease_in_out_cubic(0.5) == pytest.approx(0.5)
    assert washes.ease_in_out_cubic(-1) == 0 and washes.ease_in_out_cubic(2) == 1


# --- colors ----------------------------------------------------------------------------------


def test_mix_hex():
    assert washes.mix_hex("#000000", "#FFFFFF", 0.0) == "#000000"
    assert washes.mix_hex("#000000", "#FFFFFF", 1.0) == "#FFFFFF"
    assert washes.mix_hex("#000000", "#FFFFFF", 0.5) == "#808080"
    assert washes.mix_hex("#102030", "#102030", 0.7) == "#102030"
    assert washes.mix_hex("#000000", "#FFFFFF", 5) == "#FFFFFF"  # clamped


@pytest.mark.parametrize("bad", ["red", "#FFF", "#GGGGGG1"])
def test_hex_errors(bad):
    with pytest.raises(ValueError):
        washes.hex_to_rgb(bad)


def test_wash_palette_same_size_returns_the_palette():
    colors = list(PALETTES["calm"].colors)
    assert washes.wash_palette(colors, len(colors)) == [c.upper() for c in colors]


@pytest.mark.parametrize("name", list(PALETTES))
@pytest.mark.parametrize("count", [3, 6, 7])
def test_wash_palette_any_size_is_valid_and_loops(name, count):
    colors = PALETTES[name].colors
    out = washes.wash_palette(colors, count)
    assert len(out) == count and all(HEX.match(c) for c in out)
    assert out[0] == colors[0].upper()
    # consecutive colors differ, including the hand-over from the last back to the first
    for a, b in zip(out, out[1:] + out[:1], strict=True):
        assert a != b


def test_wash_palette_needs_two_colors():
    with pytest.raises(ValueError):
        washes.wash_palette(("#FFFFFF",), 4)


def test_calm_palette_has_clearly_different_neighbours():
    colors = PALETTES["calm"].colors
    for a, b in zip(colors, colors[1:] + colors[:1], strict=True):
        ra, rb = washes.hex_to_rgb(a), washes.hex_to_rgb(b)
        assert math.dist(ra, rb) > 55  # visible transition between neighbours


def test_dim_and_edge_shapes():
    assert washes.base_dim(0) == 0 and washes.base_dim(1) == pytest.approx(washes.DIM_AMOUNT)
    assert washes.edge_opacity(0) == pytest.approx(0, abs=1e-12)
    assert washes.edge_opacity(1) == pytest.approx(0, abs=1e-12)
    assert washes.edge_opacity(0.5) == pytest.approx(washes.EDGE_PEAK)


# --- geometry: every style starts empty and ends covering the whole frame ---------------------


@pytest.mark.parametrize("w,h", FRAMES)
@pytest.mark.parametrize("center", [(0.0, 0.0), (-1, -1), (3.0, -2.0)])
def test_iris_covers_frame_at_the_end(w, h, center):
    cx, cy = center[0] * w / 2 if abs(center[0]) == 1 else center[0], center[1]
    if abs(center[0]) == 1:
        cx, cy = center[0] * w / 2, center[1] * h / 2
    assert washes.iris_radius(0, cx, cy, w, h) == 0
    r = washes.iris_radius(1, cx, cy, w, h)
    for x in (-w / 2, w / 2):
        for y in (-h / 2, h / 2):
            assert math.hypot(x - cx, y - cy) <= r + 1e-9


@pytest.mark.parametrize("w,h", FRAMES)
def test_iris_grows_monotonically(w, h):
    radii = [washes.iris_radius(i / 40, 0, 0, w, h) for i in range(41)]
    assert radii == sorted(radii)


@pytest.mark.parametrize("w,h", FRAMES)
def test_diamond_covers_frame_at_the_end(w, h):
    assert washes.diamond_radius(0, w, h) == 0
    r = washes.diamond_radius(1, w, h)
    for x in (-w / 2, w / 2):
        for y in (-h / 2, h / 2):
            assert abs(x) + abs(y) <= r + 1e-9


@pytest.mark.parametrize("length,across", [(14.22, 8.0), (14.22, 8.0)[::-1], (8.0, 8.0)])
@pytest.mark.parametrize("shear", [0.0, 0.35, -0.5])
def test_wipe_starts_outside_and_ends_past_the_frame(length, across, shear):
    half_l, half_a = length / 2, across / 2
    for a in (-half_a, 0.0, half_a):  # sample the frame's cross extent
        assert washes.wipe_edge(0, length, across, shear, a) <= -half_l + 1e-9
        assert washes.wipe_edge(1, length, across, shear, a) >= half_l - 1e-9


def test_wipe_edge_moves_forward_only():
    edges = [washes.wipe_edge(i / 40, 14.22, 8.0, 0.35, 0.0) for i in range(41)]
    assert edges == sorted(edges)


def test_wipe_polygon_is_a_quad_covering_the_trailing_side():
    pts = washes.wipe_polygon(0.5, 14.22, 8.0)
    assert len(pts) == 4
    start = -14.22 / 2 - washes.WIPE_MARGIN
    assert pts[0][0] == pts[3][0] == start  # trailing side stays off-screen
    assert pts[0][1] == -pts[3][1] == -(8.0 / 2 + washes.WIPE_MARGIN)  # spans the whole frame
    assert pts[1][0] != pts[2][0]  # the leading edge is slanted


@pytest.mark.parametrize("n", [1, 3, 8])
def test_staggered_endpoints(n):
    for i in range(n):
        assert washes.staggered(i, n, 0.0) == 0
        assert washes.staggered(i, n, 1.0) == 1


def test_staggered_starts_in_order_and_is_monotonic():
    n = 8
    for p in (0.2, 0.5, 0.8):
        vals = [washes.staggered(i, n, p) for i in range(n)]
        assert vals == sorted(vals, reverse=True)  # element 0 leads
    for i in range(n):
        series = [washes.staggered(i, n, k / 40) for k in range(41)]
        assert series == sorted(series)


def test_ripple_rings_nest_and_cover():
    r_max = 12.0
    for p in (0.1, 0.4, 0.7):
        radii = [washes.ripple_radius(j, washes.RIPPLE_RINGS, p, r_max) for j in range(3)]
        assert radii == sorted(radii, reverse=True)  # outermost leads
    assert all(
        washes.ripple_radius(j, washes.RIPPLE_RINGS, 0, r_max) == 0
        for j in range(washes.RIPPLE_RINGS)
    )
    assert all(
        washes.ripple_radius(j, washes.RIPPLE_RINGS, 1, r_max) == r_max
        for j in range(washes.RIPPLE_RINGS)
    )


# --- layered transitions ---


def test_lagged_and_staggered_t_endpoints():
    for lag in (0.0, 0.25, 0.6):
        assert washes.lagged(0, lag) == 0
        assert washes.lagged(1, lag) == 1
    assert washes.lagged(0.2, 0.25) == 0
    for u in (0, 0.5, 1):
        assert washes.staggered_t(u, 0, 0.9) == 0
        assert washes.staggered_t(u, 1, 0.9) == 1


def test_accent_is_lighter_than_color():
    for c in ("#E8A0B0", "#80C0FF"):
        assert sum(washes.hex_to_rgb(washes.accent_color(c))) > sum(washes.hex_to_rgb(c))


@pytest.mark.parametrize("w,h", [(14.22, 8.0), (8.0, 14.22), (8.0, 8.0)])
def test_grid_tiles_the_frame(w, h):
    cols, rows, cell = washes.grid_dims(w, h)
    assert cols * cell >= w and rows * cell >= h
    assert cell == pytest.approx(min(w, h) / washes.GRID_CELLS)
    assert (
        washes.grid_centre(0, 0, cols, rows, cell)[0]
        < 0
        < washes.grid_centre(cols - 1, 0, cols, rows, cell)[0]
    )


def test_dots_and_squares_cover_their_cell_at_the_end():
    cell = 1.3
    assert washes.dot_radius(1, cell) >= cell * 2**0.5 / 2
    assert washes.dot_radius(0, cell) == 0
    assert washes.square_turn(1) == (1, 0)
    assert washes.square_turn(0)[0] == 0


def test_bloom_and_checker_waves_run_outwards():
    cols, rows = 7, 11
    assert washes.bloom_u(3, 5, cols, rows) < washes.bloom_u(0, 0, cols, rows) <= 1
    assert washes.checker_u(0, 0, cols, rows) == 0
    assert washes.checker_u(cols - 1, rows - 1, cols, rows) == 1


def test_cascade_layers_end_together_and_accent_leads():
    n = washes.BLIND_COUNT
    for i in range(n):
        assert washes.cascade_progress(i, n, 1, 0) == washes.cascade_progress(i, n, 1, 1) == 1
        assert washes.cascade_progress(i, n, 0, 1) == 0
        assert washes.cascade_progress(i, n, 0.5, 0) >= washes.cascade_progress(i, n, 0.5, 1)
    assert washes.cascade_from_top(1) != washes.cascade_from_top(0)


def test_sector_points_lie_on_the_circle():
    pts = washes.sector_points(1.0, 2.0, 3.0, 0.2, 1.1)
    assert pts[0] == (1.0, 2.0)
    for x, y in pts[1:]:
        assert math.hypot(x - 1.0, y - 2.0) == pytest.approx(3.0)


def test_pinwheel_wedges_tile_the_circle_at_the_end():
    n = washes.PINWHEEL_WEDGES
    sector = 2 * math.pi / n
    for i in range(n):
        a0, a1 = washes.pinwheel_wedge(i, n, 1.0)
        assert a0 == pytest.approx(i * sector)
        assert a1 - a0 >= sector  # slightly overlapping, no gaps
        assert washes.pinwheel_wedge(i, n, 0.0)[1] == pytest.approx(
            washes.pinwheel_wedge(i, n, 0.0)[0]
        )


def test_swipes_cross_and_end_together():
    assert washes.swipe_shear(0) == -washes.swipe_shear(1)
    for layer in range(washes.SWIPE_LAYERS):
        assert washes.swipe_layer_progress(layer, 0) == 0
        assert washes.swipe_layer_progress(layer, 1) == 1
    assert washes.swipe_layer_progress(0, 0.5) > washes.swipe_layer_progress(2, 0.5)


def test_orbit_spirals_into_the_centre_and_covers():
    n, r0, r_max = washes.ORBIT_CIRCLES, 3.0, 12.0
    for c in range(n):
        x0, y0 = washes.orbit_centre(c, n, 0, r0)
        assert math.hypot(x0, y0) == pytest.approx(r0)
        x1, y1 = washes.orbit_centre(c, n, 1, r0)
        assert math.hypot(x1, y1) == pytest.approx(0, abs=1e-9)
        assert washes.orbit_radius(c, n, 0, r_max) == 0
        assert washes.orbit_radius(c, n, 1, r_max) == r_max


def test_since_landing_wraps_each_cycle():
    tm = DEFAULT_TIMING
    assert tm.since_landing(0) == pytest.approx(0)
    assert tm.since_landing(tm.cycle * 2 + 0.3) == pytest.approx(0.3)
    assert tm.since_landing(tm.total_seconds - 0.01) == pytest.approx(tm.cycle - 0.01)
    assert tm.since_landing(tm.landing_time(3)) == pytest.approx(0)


def test_camera_is_still_at_both_ends_of_a_transition_and_loops():
    cyc = DEFAULT_TIMING.cycle
    z0, r0 = washes.camera(0.0, 0.0, True, cyc)
    z1, r1 = washes.camera(cyc, 1.0, True, cyc)
    assert (z0, r0) == pytest.approx((1.0, 0.0)) and (z1, r1) == pytest.approx((1.0, 0.0), abs=1e-9)
    zm, _ = washes.camera(0.5, 0.5, True, cyc)
    assert zm > 1 + washes.ZOOM_PEAK * 0.9
    for t in (0.1, 0.9, 1.7):  # periodic in one cycle
        assert washes.camera(t, 0, False, cyc) == pytest.approx(
            washes.camera(t + cyc, 0, False, cyc)
        )


def test_bokeh_is_deterministic_loops_and_stays_near_the_frame():
    total, w, h = DEFAULT_TIMING.total_seconds, 8.0, 14.22
    for i in range(washes.BOKEH_COUNT):
        a = washes.bokeh(i, 0.0, total, w, h)
        assert a == washes.bokeh(i, 0.0, total, w, h)
        assert a == pytest.approx(washes.bokeh(i, total, total, w, h))  # seamless loop
        x, y, r, op = washes.bokeh(i, 5.0, total, w, h)
        assert -h / 2 - 1.01 <= y <= h / 2 + 1.01 and r > 0 and 0 <= op <= 0.25


def test_landing_effects_start_strong_and_end_cleanly():
    ring0, ring_mid = washes.shock_ring(0.0), washes.shock_ring(washes.RING_SECONDS / 2)
    assert ring0[0] == 0 and ring0[1] > ring_mid[1] > 0 and ring_mid[0] > 0
    assert washes.shock_ring(washes.RING_SECONDS) is None and washes.shock_ring(-0.1) is None
    n = washes.SPARK_COUNT
    for i in range(n):
        start = washes.spark(i, n, 0.0)
        mid = washes.spark(i, n, washes.SPARK_SECONDS / 2)
        assert start[1] == 0 and mid[1] > 0 and start[2] > mid[2] > 0
        assert washes.spark(i, n, washes.SPARK_SECONDS) is None
