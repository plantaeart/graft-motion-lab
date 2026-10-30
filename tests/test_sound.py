"""Sound pipeline: track loading, loudness helpers, CLI commands and muxing."""

import json
import shutil
import subprocess
import textwrap
from pathlib import Path

import pytest

from motionlab import audio, cli, sound

ROOT = Path(__file__).resolve().parent.parent

SOUND_MODULE = textwrap.dedent(
    """
    from motionlab.audio import AudioTrack, Event

    def beep():
        return AudioTrack(duration=2.0, events=(Event("hit", 0.5), Event("pluck", 1.0)), sr=16000)

    TRACKS = {"Beep": beep, "Broken": lambda: "not a track"}
    """
)

LOUDNORM_OUTPUT = """
[Parsed_loudnorm_0 @ 0x1]
{
	"input_i" : "-20.50",
	"input_tp" : "-6.20",
	"input_lra" : "1.90",
	"input_thresh" : "-31.00",
	"output_i" : "-14.10",
	"output_tp" : "-1.50",
	"output_lra" : "1.00",
	"output_thresh" : "-24.40",
	"normalization_type" : "dynamic",
	"target_offset" : "0.10"
}
"""


@pytest.fixture
def sound_file(tmp_path):
    f = tmp_path / "demo.py"
    f.write_text(SOUND_MODULE)
    return f


# --- pure helpers ---------------------------------------------------------------------------


def test_find_sound_file(tmp_path):
    (tmp_path / "a.py").write_text("")
    assert sound.find_sound_file("scenes/a.py", tmp_path) == tmp_path / "a.py"
    assert sound.find_sound_file("scenes/b.py", tmp_path) is None


def test_load_track(sound_file):
    track = sound.load_track(sound_file, "Beep")
    assert track.duration == 2.0 and len(track.events) == 2


def test_load_track_errors(sound_file, tmp_path):
    with pytest.raises(ValueError, match="no track for"):
        sound.load_track(sound_file, "Missing")
    with pytest.raises(ValueError, match="must return an AudioTrack"):
        sound.load_track(sound_file, "Broken")
    no_tracks = tmp_path / "empty.py"
    no_tracks.write_text("x = 1")
    with pytest.raises(ValueError, match="TRACKS"):
        sound.load_track(no_tracks, "Beep")


def test_parse_loudnorm_json():
    data = sound.parse_loudnorm_json(LOUDNORM_OUTPUT)
    assert data["input_i"] == "-20.50" and data["target_offset"] == "0.10"
    with pytest.raises(ValueError):
        sound.parse_loudnorm_json("nothing here")


def test_loudnorm_filter_two_pass_is_linear():
    measured = sound.parse_loudnorm_json(LOUDNORM_OUTPUT)
    f = sound.loudnorm_filter(measured)
    assert "measured_I=-20.50" in f and "linear=true" in f and "I=-14.0" in f
    assert "measured_I" not in sound.loudnorm_filter(None)


def test_build_mux_command_copies_video_and_encodes_aac():
    cmd = sound.build_mux_command("v.mp4", "a.wav", "o.mp4", "loudnorm=I=-14")
    assert cmd[cmd.index("-c:v") + 1] == "copy"
    assert cmd[cmd.index("-c:a") + 1] == "aac"
    assert cmd[-1] == "o.mp4" and "-shortest" in cmd


# --- CLI ------------------------------------------------------------------------------------


def test_cli_audio_writes_wav_and_reports_stats(sound_file, tmp_path, capsys):
    rc = cli.main(["audio", str(sound_file), "Beep", "--out", str(tmp_path / "o")])
    assert rc == 0
    assert (tmp_path / "o" / "Beep.wav").exists()
    out = capsys.readouterr().out
    assert "duration 2.000s" in out and "peak -3.0 dBFS" in out


def test_cli_audio_unknown_scene(sound_file, tmp_path, capsys):
    assert cli.main(["audio", str(sound_file), "Nope", "--out", str(tmp_path)]) == 2
    assert "error" in capsys.readouterr().err


def test_cli_sfx_lists_every_effect(capsys):
    assert cli.main(["sfx"]) == 0
    out = capsys.readouterr().out
    for name in audio.SFX:
        assert name in out


def test_render_sound_flag_in_dry_run(capsys, tmp_path):
    scenes = tmp_path / "scenes"
    sounds = tmp_path / "sounds"
    scenes.mkdir()
    sounds.mkdir()
    scene_file = scenes / "tunnel_loop.py"
    scene_file.write_text("class TunnelLoop(Scene): pass\n")
    (sounds / "tunnel_loop.py").write_text("TRACKS = {}")
    original = sound.SOUNDS_DIR
    sound.SOUNDS_DIR = sounds
    try:
        # find_sound_file default argument is bound at import, so call the CLI path explicitly
        found = sound.find_sound_file(scene_file, sounds)
        assert found == sounds / "tunnel_loop.py"
    finally:
        sound.SOUNDS_DIR = original
    cli.main(["render", str(ROOT / "scenes" / "tunnel_loop.py"), "--dry-run", "--sound"])
    out = capsys.readouterr().out
    assert "+ sound:" in out and "TunnelLoop_horizontal_60fps_sound.mp4" in out


def test_render_without_sound_flag_has_no_sound_line(capsys):
    cli.main(["render", str(ROOT / "scenes" / "tunnel_loop.py"), "--dry-run"])
    assert "+ sound:" not in capsys.readouterr().out


def test_render_sound_flag_on_scene_without_sounds_file(capsys):
    cli.main(["render", str(ROOT / "scenes" / "hello_vibrant.py"), "--dry-run", "--sound"])
    assert "+ sound:" not in capsys.readouterr().out  # nothing to add, no crash


# --- real ffmpeg mux ------------------------------------------------------------------------

needs_ffmpeg = pytest.mark.skipif(
    not (shutil.which("ffmpeg") and shutil.which("ffprobe")), reason="ffmpeg not on PATH"
)


def make_video(path: Path, seconds: int = 2) -> Path:
    subprocess.run(
        [
            "ffmpeg", "-v", "error", "-y", "-f", "lavfi",
            "-i", f"testsrc=size=160x90:rate=30:duration={seconds}",
            "-pix_fmt", "yuv420p", str(path),
        ],
        check=True,
    )  # fmt: skip
    return path


def stream_info(path: Path, selector: str) -> list[dict]:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", selector, "-show_streams",
         "-of", "json", str(path)],
        capture_output=True, text=True, check=True,
    ).stdout  # fmt: skip
    return json.loads(out)["streams"]


@needs_ffmpeg
def test_measure_loudness_and_mux(sound_file, tmp_path):
    track = sound.load_track(sound_file, "Beep")
    wav = audio.write_wav(tmp_path / "a.wav", audio.render_track(track), track.sr)
    video = make_video(tmp_path / "v.mp4", seconds=2)

    measured = sound.measure_loudness(wav)
    assert float(measured["input_i"]) < 0

    final = sound.mux(video, wav, tmp_path / "final.mp4")
    assert final.exists()
    assert len(stream_info(final, "v")) == 1
    audio_streams = stream_info(final, "a")
    assert len(audio_streams) == 1
    assert audio_streams[0]["codec_name"] == "aac"
    assert audio_streams[0]["sample_rate"] == "48000"
    assert sound.probe_duration(final) == pytest.approx(2.0, abs=0.15)


@needs_ffmpeg
def test_cli_mux_default_output_name(sound_file, tmp_path, capsys):
    track = sound.load_track(sound_file, "Beep")
    wav = audio.write_wav(tmp_path / "a.wav", audio.render_track(track), track.sr)
    video = make_video(tmp_path / "clip.mp4")
    assert cli.main(["mux", str(video), str(wav)]) == 0
    assert (tmp_path / "clip_sound.mp4").exists()


@needs_ffmpeg
def test_mux_warns_on_duration_mismatch(sound_file, tmp_path, capsys):
    track = sound.load_track(sound_file, "Beep")  # 2s of audio
    wav = audio.write_wav(tmp_path / "a.wav", audio.render_track(track), track.sr)
    video = make_video(tmp_path / "long.mp4", seconds=4)
    sound.mux(video, wav, tmp_path / "o.mp4")
    assert "durations differ" in capsys.readouterr().out
