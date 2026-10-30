"""Tests for the deterministic ffmpeg review scripts shipped in the motion-review skill."""

import shutil
import subprocess
from pathlib import Path

import pytest

pytestmark = pytest.mark.ffmpeg

SCRIPTS = Path(__file__).resolve().parent.parent / ".agents/skills/motion-review/scripts"

if not (shutil.which("ffmpeg") and shutil.which("ffprobe")):
    pytest.skip("ffmpeg/ffprobe not on PATH", allow_module_level=True)


def make_video(path: Path, size: str, fps: int, seconds: int = 2) -> Path:
    subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-y",
            "-f",
            "lavfi",
            "-i",
            f"testsrc=size={size}:rate={fps}:duration={seconds}",
            "-pix_fmt",
            "yuv420p",
            str(path),
        ],
        check=True,
    )
    return path


def run(script: str, *args) -> subprocess.CompletedProcess:
    return subprocess.run(
        ["bash", str(SCRIPTS / script), *map(str, args)], capture_output=True, text=True
    )


@pytest.mark.parametrize(
    "size,fps,orientation",
    [
        ("320x180", 30, "horizontal"),
        ("180x320", 60, "vertical"),
        ("240x240", 120, "square"),
    ],
)
def test_probe_reports_format_and_fps(tmp_path, size, fps, orientation):
    video = make_video(tmp_path / "v.mp4", size, fps)
    res = run("probe.sh", video)
    assert res.returncode == 0, res.stderr
    assert f"resolution:  {size}" in res.stdout
    assert f"orientation: {orientation}" in res.stdout
    assert f"fps:         {fps}" in res.stdout
    assert f"frames:      {fps * 2}" in res.stdout


def test_probe_missing_file():
    res = run("probe.sh", "/nonexistent.mp4")
    assert res.returncode == 2


def test_probe_requires_argument():
    assert run("probe.sh").returncode != 0


def test_frame_extracts_png(tmp_path):
    video = make_video(tmp_path / "v.mp4", "320x180", 30)
    res = run("frame.sh", video, 1.0)
    assert res.returncode == 0, res.stderr
    out = Path(res.stdout.strip())
    assert out.exists() and out.suffix == ".png" and out.stat().st_size > 0


def test_contact_sheet_builds_single_png(tmp_path):
    video = make_video(tmp_path / "v.mp4", "320x180", 30, seconds=4)
    res = run("contact_sheet.sh", video, 0.5, 4)
    assert res.returncode == 0, res.stderr
    out = Path(res.stdout.strip())
    assert out.exists() and out.stat().st_size > 0


# --- audio ----------------------------------------------------------------------------------


def make_tone(path: Path, seconds: int = 2, freq: int = 440, volume: float = 0.5) -> Path:
    """Sine with peak amplitude `volume` (ffmpeg's sine source is 1/8 full scale, hence * 8)."""
    subprocess.run(
        [
            "ffmpeg", "-v", "error", "-y", "-f", "lavfi",
            "-i", f"sine=frequency={freq}:duration={seconds}:sample_rate=48000",
            "-af", f"volume={volume * 8}", str(path),
        ],
        check=True,
    )  # fmt: skip
    return path


def test_probe_reports_no_audio_for_silent_video(tmp_path):
    video = make_video(tmp_path / "v.mp4", "320x180", 30)
    assert "audio:       none" in run("probe.sh", video).stdout


def test_probe_reports_audio_stream(tmp_path):
    video = make_video(tmp_path / "v.mp4", "320x180", 30)
    tone = make_tone(tmp_path / "t.wav")
    with_audio = tmp_path / "va.mp4"
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", str(video), "-i", str(tone), "-c:v", "copy",
         "-c:a", "aac", "-shortest", str(with_audio)],
        check=True,
    )  # fmt: skip
    out = run("probe.sh", with_audio).stdout
    assert "audio:       aac 48000Hz 1ch" in out


def test_loudness_reports_lufs_and_true_peak(tmp_path):
    tone = make_tone(tmp_path / "t.wav", seconds=3, volume=0.5)
    res = run("loudness.sh", tone)
    assert res.returncode == 0, res.stderr
    lines = dict(line.split(":", 1) for line in res.stdout.strip().splitlines())
    integrated = float(lines["integrated"].split()[0])
    true_peak = float(lines["true_peak"].split()[0])
    assert -20 < integrated < -5
    assert true_peak == pytest.approx(-6.0, abs=0.5)  # 0.5 amplitude is about -6 dBFS


def test_loudness_orders_quiet_below_loud(tmp_path):
    quiet = float(run("loudness.sh", make_tone(tmp_path / "q.wav", volume=0.1)).stdout.split()[1])
    loud = float(run("loudness.sh", make_tone(tmp_path / "l.wav", volume=0.8)).stdout.split()[1])
    assert quiet < loud


def test_loudness_missing_file():
    assert run("loudness.sh", "/nonexistent.wav").returncode == 2


def test_spectrogram_writes_png(tmp_path):
    tone = make_tone(tmp_path / "t.wav")
    res = run("spectrogram.sh", tone)
    assert res.returncode == 0, res.stderr
    out = Path(res.stdout.strip())
    assert out.exists() and out.suffix == ".png" and out.stat().st_size > 0


def test_spectrogram_missing_file():
    assert run("spectrogram.sh", "/nonexistent.wav").returncode == 2
