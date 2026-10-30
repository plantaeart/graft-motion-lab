"""Sound for scenes/tunnel_loop.py: a drone, a pentatonic pluck for every ring that passes the
camera (pitch follows the ring's color), a whoosh breathing once per loop and a sparkle on
every palette cycle. All timing comes from DEFAULT_TIMING, shared with the scene."""

from motionlab.audio import AudioTrack, Event, semitones
from motionlab.tunnel import DEFAULT_TIMING as TIMING
from motionlab.tunnel import ring_pass_times

# --- Easy-to-tweak parameters -------------------------------------------------
ROOT_HZ = 220.0  # A3
NOTES = (0, 3, 7, 10)  # semitones above the root, one per ring color (minor 7th arpeggio)
N_COLORS = len(NOTES)  # keep equal to the palette size
DRONE_HZ = 55.0
PLUCK_GAIN = 0.5
DRONE_GAIN = 0.45
WHOOSH_GAIN = 0.35


def tunnel_loop() -> AudioTrack:
    events = [
        Event(
            "drone",
            0.0,
            gain=DRONE_GAIN,
            params={"dur": TIMING.total_seconds, "freq": DRONE_HZ, "repeat": TIMING.loops},
        )
    ]

    for t, ring in ring_pass_times(TIMING):
        color = ring % N_COLORS  # same rule as the scene: ring index modulo palette size
        pan = (-0.4, 0.2, -0.2, 0.4)[color]
        events.append(
            Event(
                "pluck",
                t,
                gain=PLUCK_GAIN,
                pan=pan,
                params={"freq": semitones(ROOT_HZ, NOTES[color]), "dur": 0.45, "decay": 0.22},
            )
        )
        if color == 0:
            events.append(Event("sparkle", t, gain=0.2, params={"dur": 0.7, "count": 10}, seed=2))

    for k in range(TIMING.loops):
        events.append(
            Event(
                "whoosh",
                k * TIMING.loop_seconds,
                gain=WHOOSH_GAIN,
                params={"dur": TIMING.loop_seconds, "f0": 250, "f1": 2500},
                seed=1,  # identical noise every cycle, so the two cycles match exactly
            )
        )

    return AudioTrack(duration=TIMING.total_seconds, events=tuple(events), loop=True, seed=7)


TRACKS = {"TunnelLoop": tunnel_loop}
