"""Deterministic sound design with numpy + scipy.

An `AudioTrack` is a list of timed `Event`s (seconds, like everything else in this project).
`render_track` mixes them into a stereo array; the same track always yields the same samples
(noise is seeded per event), so sounds can be tested and reviewed without listening.

Add a new effect with the `@sfx("name")` decorator. Every effect takes `sr`, `rng` and its own
keyword parameters and returns a mono float array with peak <= 1.
"""

from __future__ import annotations

import math
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
from scipy import signal
from scipy.io import wavfile

SR = 48_000
TARGET_PEAK_DB = -3.0  # headroom before the loudness pass
TAU = 2 * math.pi

SFX: dict[str, Callable[..., np.ndarray]] = {}


def sfx(name: str):
    """Register a sound effect generator under `name`."""

    def register(fn: Callable[..., np.ndarray]):
        SFX[name] = fn
        return fn

    return register


def db_to_gain(db: float) -> float:
    return 10 ** (db / 20)


def gain_to_db(gain: float) -> float:
    return 20 * math.log10(max(gain, 1e-12))


def semitones(root_hz: float, steps: float) -> float:
    """Frequency `steps` semitones above `root_hz`."""
    return root_hz * 2 ** (steps / 12)


# --- helpers ---------------------------------------------------------------------------------


def _n(dur: float, sr: int) -> int:
    return max(1, round(dur * sr))


def _normalize(x: np.ndarray, peak: float = 1.0) -> np.ndarray:
    m = float(np.max(np.abs(x)))
    return x if m == 0 else x * (peak / m)


def _tail_fade(x: np.ndarray, sr: int, seconds: float = 0.005) -> np.ndarray:
    k = min(len(x), max(1, round(seconds * sr)))
    x[-k:] *= np.linspace(1.0, 0.0, k)
    return x


def _swept_noise(n: int, sr: int, rng, f0: float, f1: float, bw: float, chunks: int = 48):
    """White noise through a band-pass whose centre sweeps exponentially f0 -> f1."""
    noise = rng.standard_normal(n)
    out = np.empty(n)
    bounds = np.linspace(0, n, chunks + 1).astype(int)
    zi = np.zeros((2, 2))  # a band-pass of order 2 has two second-order sections
    nyq = sr / 2
    for k in range(chunks):
        centre = f0 * (f1 / f0) ** ((k + 0.5) / chunks)
        lo = max(20.0, centre * 2 ** (-bw / 2))
        hi = min(nyq * 0.95, centre * 2 ** (bw / 2))
        sos = signal.butter(2, [lo, hi], btype="band", fs=sr, output="sos")
        a, b = bounds[k], bounds[k + 1]
        out[a:b], zi = signal.sosfilt(sos, noise[a:b], zi=zi)
    return out


# --- effects ---------------------------------------------------------------------------------


@sfx("whoosh")
def whoosh(*, sr, rng, dur=1.0, f0=300.0, f1=3000.0, bw=1.5):
    """Swept noise with a bell envelope (silent at both ends, so it loops cleanly)."""
    n = _n(dur, sr)
    env = np.sin(np.pi * np.arange(n) / n) ** 2
    return _normalize(_swept_noise(n, sr, rng, f0, f1, bw) * env)


@sfx("riser")
def riser(*, sr, rng, dur=2.0, f0=200.0, f1=4000.0):
    """Tension build: rising noise and an exponential chirp, growing in level."""
    n = _n(dur, sr)
    t = np.arange(n) / sr
    ratio = f1 / f0
    phase = TAU * f0 * (ratio ** (t / dur) - 1) * dur / math.log(ratio)
    body = 0.6 * _normalize(_swept_noise(n, sr, rng, f0, f1, 2.0)) + 0.4 * np.sin(phase)
    return _tail_fade(_normalize(body * (t / dur) ** 2), sr)


@sfx("hit")
def hit(*, sr, rng, dur=0.5, f0=140.0, f1=45.0, decay=0.12, click=0.25):
    """Impact: pitch-dropping sine plus a short noise click."""
    n = _n(dur, sr)
    t = np.arange(n) / sr
    freq = f1 + (f0 - f1) * np.exp(-t / 0.04)
    body = np.sin(TAU * np.cumsum(freq) / sr) * np.exp(-t / decay)
    tick = rng.standard_normal(n) * np.exp(-t / 0.004) * click
    return _tail_fade(_normalize(body + tick), sr)


@sfx("pluck")
def pluck(*, sr, rng, freq=220.0, dur=0.5, brightness=0.6, decay=0.25):
    """Plucked tone: decaying harmonics, higher ones fade faster."""
    n = _n(dur, sr)
    t = np.arange(n) / sr
    out = np.zeros(n)
    h = 1
    while h * freq < sr / 2 * 0.9 and h <= 8:
        out += brightness ** (h - 1) * np.sin(TAU * h * freq * t) * np.exp(-t * h**0.7 / decay)
        h += 1
    out *= np.minimum(t / 0.003, 1.0)
    return _tail_fade(_normalize(out), sr)


@sfx("sparkle")
def sparkle(*, sr, rng, dur=0.8, count=14, fmin=2500.0, fmax=9000.0):
    """Cluster of short high blips at random pitches and times."""
    n = _n(dur, sr)
    out = np.zeros(n)
    blip = _n(0.08, sr)
    bt = np.arange(blip) / sr
    for _ in range(count):
        start = int(rng.uniform(0, max(1, n - blip) * 0.9))
        freq = math.exp(rng.uniform(math.log(fmin), math.log(fmax)))
        amp = rng.uniform(0.3, 1.0)
        end = min(n, start + blip)
        out[start:end] += (amp * np.sin(TAU * freq * bt) * np.exp(-bt / 0.02))[: end - start]
    return _tail_fade(_normalize(out), sr)


@sfx("click")
def click(*, sr, rng, dur=0.02):
    """Very short noise tick, for UI-style accents."""
    n = _n(dur, sr)
    t = np.arange(n) / sr
    return _tail_fade(_normalize(rng.standard_normal(n) * np.exp(-t / 0.004)), sr, 0.002)


@sfx("pad")
def pad(*, sr, rng, freq=220.0, dur=4.0, attack=1.5, release=1.5, detune=0.002, warmth=0.3):
    """Soft sustained tone that fades in and out slowly; layer several notes for a chord."""
    n = _n(dur, sr)
    t = np.arange(n) / sr
    out = np.zeros(n)
    for spread in (-detune, 0.0, detune):  # three slightly detuned copies: gentle chorus
        f = freq * (1 + spread)
        out += np.sin(TAU * f * t) + warmth * np.sin(TAU * 2 * f * t)
        out += warmth * 0.4 * np.sin(TAU * 3 * f * t)
    na = _n(min(attack, dur / 2), sr)
    nr = _n(min(release, dur / 2), sr)
    env = np.ones(n)
    env[:na] = 0.5 - 0.5 * np.cos(np.pi * np.arange(na) / na)
    env[n - nr :] = np.minimum(env[n - nr :], 0.5 + 0.5 * np.cos(np.pi * np.arange(nr) / nr))
    return _normalize(out * env)


@sfx("chime")
def chime(*, sr, rng, freq=880.0, dur=2.0, decay=0.6, brightness=0.5):
    """Soft bell: inharmonic partials with a long exponential decay, for calm accents."""
    n = _n(dur, sr)
    t = np.arange(n) / sr
    # (frequency ratio, amplitude, decay factor): upper partials are quieter and die sooner
    partials = ((1.0, 1.0, 1.0), (2.76, 0.5, 0.6), (5.4, 0.25, 0.35), (8.93, 0.12, 0.2))
    out = np.zeros(n)
    for idx, (ratio, amp, shorter) in enumerate(partials):
        f = freq * ratio
        if f >= sr / 2 * 0.9:
            continue
        out += amp * brightness**idx * np.sin(TAU * f * t) * np.exp(-t / (decay * shorter))
    out *= np.minimum(t / 0.004, 1.0)  # 4 ms attack: no click
    return _tail_fade(_normalize(out), sr)


@sfx("drone")
def drone(*, sr, rng, dur=4.0, freq=55.0, harmonics=3, swell=2, repeat=1, fade=0.0):
    """Sustained pad that loops seamlessly when played for the full track duration.

    All frequencies are whole numbers of cycles over `dur`, so the sound is periodic. Set
    `repeat` to the number of identical cycles in the track (e.g. a video made of 2 loops)
    and the drone itself repeats exactly that many times."""
    n = _n(dur, sr)
    k = np.arange(n) / n  # 0..1 across the whole event
    cycles = max(repeat, round(freq * dur / repeat) * repeat)
    out = np.zeros(n)
    for h in range(1, harmonics + 1):
        out += np.sin(TAU * cycles * h * k) / h
    out += 0.8 * np.sin(TAU * (cycles + repeat) * k)  # slow beating against the root
    out *= 1 + 0.25 * np.sin(TAU * swell * repeat * k)  # slow swell, whole cycles
    if fade > 0:
        f = min(n // 2, round(fade * sr))
        out[:f] *= np.linspace(0, 1, f)
        out[-f:] *= np.linspace(1, 0, f)
    return _normalize(out)


# --- tracks ----------------------------------------------------------------------------------


@dataclass(frozen=True)
class Event:
    sfx: str
    t: float  # seconds from the start
    gain: float = 1.0  # linear
    pan: float = 0.0  # -1 left .. +1 right
    params: Mapping[str, float] = field(default_factory=dict)
    seed: int | None = None  # same seed = identical noise, e.g. for repeated loop cycles


@dataclass(frozen=True)
class AudioTrack:
    duration: float
    events: tuple[Event, ...]
    loop: bool = False  # wrap sounds that run past the end back to the start
    seed: int = 0
    sr: int = SR

    @property
    def n_samples(self) -> int:
        return _n(self.duration, self.sr)


def _pan(x: np.ndarray, pan: float) -> np.ndarray:
    angle = (max(-1.0, min(1.0, pan)) + 1) * math.pi / 4  # equal power
    return np.stack([x * math.cos(angle), x * math.sin(angle)], axis=1)


def master(x: np.ndarray, peak_db: float = TARGET_PEAK_DB) -> np.ndarray:
    """Scale to a fixed peak. Silence stays silence."""
    return _normalize(x, db_to_gain(peak_db))


def render_track(track: AudioTrack) -> np.ndarray:
    """Mix a track to a (samples, 2) float array, mastered to the target peak."""
    if track.duration <= 0:
        raise ValueError("duration must be positive")
    n = track.n_samples
    out = np.zeros((n, 2))
    for i, ev in enumerate(track.events):
        if ev.sfx not in SFX:
            raise ValueError(f"unknown sfx {ev.sfx!r}; choose from {sorted(SFX)}")
        if not 0 <= ev.t < track.duration:
            raise ValueError(f"event {ev.sfx!r} at t={ev.t} is outside 0..{track.duration}")
        # Seeded per event (by position unless Event.seed is set), never by global state.
        rng = np.random.default_rng([track.seed, i if ev.seed is None else ev.seed])
        mono = SFX[ev.sfx](sr=track.sr, rng=rng, **dict(ev.params)) * ev.gain
        stereo = _pan(mono, ev.pan)
        start = round(ev.t * track.sr)
        if track.loop:
            idx = (start + np.arange(len(stereo))) % n
            np.add.at(out, idx, stereo)
        else:
            end = min(n, start + len(stereo))
            out[start:end] += stereo[: end - start]
    return master(out)


# --- files & stats ---------------------------------------------------------------------------


def write_wav(path: str | Path, x: np.ndarray, sr: int = SR) -> Path:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    wavfile.write(path, sr, (np.clip(x, -1, 1) * 32767).astype("<i2"))
    return path


def read_wav(path: str | Path) -> tuple[int, np.ndarray]:
    sr, data = wavfile.read(path)
    return sr, data.astype(np.float64) / 32768


def stats(x: np.ndarray, sr: int = SR) -> dict[str, float]:
    peak = float(np.max(np.abs(x))) if x.size else 0.0
    rms = float(np.sqrt(np.mean(x**2))) if x.size else 0.0
    return {
        "duration": len(x) / sr,
        "peak_db": gain_to_db(peak),
        "rms_db": gain_to_db(rms),
    }
