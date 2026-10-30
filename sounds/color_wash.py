"""Sound for scenes/color_wash.py, calm and soft: a pad chord per color that crossfades through
each transition, a gentle breath of air while the color changes and a bell chime when the new
color lands. All timing comes from DEFAULT_TIMING, shared with the scene."""

from motionlab.audio import AudioTrack, Event, semitones
from motionlab.washes import DEFAULT_TIMING as TIMING

# --- Easy-to-tweak parameters -------------------------------------------------
ROOT_HZ = 130.81  # C3
# One chord per color, as semitones above the root: Cmaj7, Am7, Fmaj7, G add9, Em7, Dm9
CHORDS = (
    (0, 7, 11, 16),
    (-3, 4, 7, 12),
    (-7, 0, 4, 9),
    (-5, 2, 7, 11),
    (-8, -1, 2, 7),
    (2, 9, 12, 16),
)
MELODY = (0, 4, 7, 9, 7, 4)  # chime notes (major pentatonic) above CHIME_HZ, one per color
CHIME_HZ = 523.25  # C5
PAD_PAN = (-0.3, -0.1, 0.1, 0.3)
PAD_GAIN = 0.22
AIR_GAIN = 0.16
CHIME_GAIN = 0.35
ARP_GAIN = 0.13  # soft rising arpeggio of the chord's notes while the picture transforms
ARP_OCTAVE = 24  # semitones above the pad
THUMP_GAIN = 0.16  # soft low thump with the shockwave when a color lands
SPARKLE_GAIN = 0.07  # a faint shimmer as the new color settles


def color_wash() -> AudioTrack:
    cycle, trans, hold = TIMING.cycle, TIMING.transition, TIMING.hold
    events = []

    for k in range(TIMING.count):
        # Color k lands at landing_time(k). Its chord fades in during the transition into it,
        # holds while the color is visible and fades out during the next transition. For
        # k = 0 this wraps around the end of the track (loop=True).
        start = (TIMING.landing_time(k) - trans) % TIMING.total_seconds
        for j, step in enumerate(CHORDS[k % len(CHORDS)]):
            events.append(
                Event(
                    "pad",
                    start,
                    gain=PAD_GAIN,
                    pan=PAD_PAN[j % len(PAD_PAN)],
                    params={
                        "freq": semitones(ROOT_HZ, step),
                        "dur": 2 * trans + hold,
                        "attack": trans,
                        "release": trans,
                    },
                )
            )

        events.append(
            Event(
                "chime",
                TIMING.landing_time(k),
                gain=CHIME_GAIN,
                pan=(-0.2, 0.2)[k % 2],
                params={
                    "freq": semitones(CHIME_HZ, MELODY[k % len(MELODY)]),
                    "dur": min(2.2, cycle * 0.9),
                    "decay": 0.7,
                    "brightness": 0.4,
                },
            )
        )

        # arpeggio: the chord's notes ring one after another across the transition
        notes = CHORDS[k % len(CHORDS)]
        for j, step in enumerate(notes):
            events.append(
                Event(
                    "chime",
                    (start + trans * (0.15 + 0.2 * j)) % TIMING.total_seconds,
                    gain=ARP_GAIN,
                    pan=PAD_PAN[(j + 1) % len(PAD_PAN)],
                    params={
                        "freq": semitones(ROOT_HZ, step + ARP_OCTAVE),
                        "dur": 1.2,
                        "decay": 0.35,
                        "brightness": 0.2,
                    },
                )
            )

        events.append(
            Event(
                "hit",
                TIMING.landing_time(k),
                gain=THUMP_GAIN,
                params={"dur": 0.9, "f0": 110.0, "f1": 52.0, "decay": 0.3, "click": 0.02},
            )
        )
        events.append(
            Event(
                "sparkle",
                TIMING.landing_time(k),
                gain=SPARKLE_GAIN,
                params={"dur": 1.4, "count": 9, "fmin": 3000.0, "fmax": 7000.0},
                seed=100 + k,
            )
        )

        # the breath of air accompanies the transition into color k
        events.append(
            Event(
                "whoosh",
                start,
                gain=AIR_GAIN,
                params={"dur": trans, "f0": 160, "f1": 1100, "bw": 1.2},
            )
        )

    return AudioTrack(duration=TIMING.total_seconds, events=tuple(events), loop=True, seed=11)


TRACKS = {"ColorWash": color_wash}
