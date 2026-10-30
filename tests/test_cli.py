import sys
import textwrap
from pathlib import Path

import pytest

from motionlab import cli
from motionlab.formats import RenderSpec

ROOT = Path(__file__).resolve().parent.parent


# --- list_scenes ---------------------------------------------------------------------------


def test_list_scenes_detects_scene_subclasses(tmp_path):
    f = tmp_path / "s.py"
    f.write_text(
        textwrap.dedent(
            """
            from manim import *
            class A(Scene): pass
            class B(MotionScene): pass
            class C(ThreeDScene): pass
            class D(manim.Scene): pass
            class Helper: pass
            class Other(VGroup): pass
            """
        )
    )
    assert cli.list_scenes(f) == ["A", "B", "C", "D"]


def test_demo_scene_is_discovered():
    assert cli.list_scenes(ROOT / "animations" / "hello_vibrant" / "scene.py") == ["HelloVibrant"]


# --- naming & scaffolding ------------------------------------------------------------------


@pytest.mark.parametrize(
    "raw,snake,camel",
    [
        ("my scene", "my_scene", "MyScene"),
        ("MyScene", "my_scene", "MyScene"),
        ("neon-rings_v2", "neon_rings_v2", "NeonRingsV2"),
        ("  intro  ", "intro", "Intro"),
    ],
)
def test_name_conversion(raw, snake, camel):
    assert cli.to_snake(raw) == snake
    assert cli.to_camel(raw) == camel


@pytest.mark.parametrize("bad", ["", "   ", "123abc", "---"])
def test_invalid_scene_names(bad):
    with pytest.raises(ValueError):
        cli.render_template(bad)


def test_template_is_valid_python_and_discoverable(tmp_path):
    path = cli.create_scene("Neon Intro", animations_dir=tmp_path)
    assert path == tmp_path / "neon_intro" / "scene.py"
    compile(path.read_text(), str(path), "exec")
    assert cli.list_scenes(path) == ["NeonIntro"]


def test_create_scene_refuses_to_overwrite(tmp_path):
    cli.create_scene("dup", animations_dir=tmp_path)
    with pytest.raises(FileExistsError):
        cli.create_scene("dup", animations_dir=tmp_path)


# --- render planning -----------------------------------------------------------------------


def test_effective_spec_draft():
    spec = RenderSpec("vertical", 120)
    draft = cli.effective_spec(spec, draft=True)
    assert draft.scale == 0.5 and draft.fps == 30 and draft.format == "vertical"
    assert cli.effective_spec(spec, draft=False) == spec


def test_draft_keeps_lower_fps():
    assert cli.effective_spec(RenderSpec(fps=24), draft=True).fps == 24


def test_output_name():
    spec = RenderSpec("vertical", 60)
    assert cli.output_name("Intro", spec, draft=False) == "Intro_vertical_60fps"
    assert cli.output_name("Intro", spec, draft=True) == "Intro_vertical_60fps_draft"


def test_build_command_video_and_still():
    video = cli.build_command(Path("animations/a/scene.py"), "A", "A_x", Path("media/h"))
    assert video[:4] == [sys.executable, "-m", "manim", "render"]
    assert "--format" in video and "mp4" in video and "-s" not in video
    assert video[video.index("-o") + 1] == "A_x"
    assert video[video.index("--media_dir") + 1] == "media/h"

    still = cli.build_command(
        Path("animations/a/scene.py"), "A", "A_x", Path("media/h"), still=True
    )
    assert "-s" in still and "--format" not in still


def test_find_output_prefers_final_file_over_partials(tmp_path):
    final = tmp_path / "videos" / "a" / "1080p60" / "X.mp4"
    partial = tmp_path / "videos" / "a" / "1080p60" / "partial_movie_files" / "X.mp4"
    for p in (final, partial):
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(b"x")
    assert cli.find_output(tmp_path, "X", still=False) == final
    assert cli.find_output(tmp_path, "missing", still=False) is None


def test_find_output_png(tmp_path):
    png = tmp_path / "images" / "a" / "X.png"
    png.parent.mkdir(parents=True)
    png.write_bytes(b"x")
    assert cli.find_output(tmp_path, "X", still=True) == png


# --- main() end to end (dry-run: no manim needed) ----------------------------------------


def test_dry_run_matrix(capsys):
    rc = cli.main(
        [
            "render",
            str(ROOT / "animations" / "hello_vibrant" / "scene.py"),
            "--format",
            "all",
            "--fps",
            "30,120",
            "--dry-run",
        ]
    )
    assert rc == 0
    lines = capsys.readouterr().out.strip().splitlines()
    assert len(lines) == 4  # 1 scene x 2 formats x 2 fps
    assert any("MOTIONLAB_FORMAT=vertical MOTIONLAB_FPS=120" in line for line in lines)
    assert any("MOTIONLAB_FORMAT=horizontal MOTIONLAB_FPS=30" in line for line in lines)
    assert all("HelloVibrant" in line for line in lines)


def test_dry_run_draft_and_palette(capsys):
    cli.main(
        [
            "render",
            str(ROOT / "animations" / "hello_vibrant" / "scene.py"),
            "--format",
            "vertical",
            "--fps",
            "60",
            "--draft",
            "--palette",
            "aurora",
            "--dry-run",
        ]
    )
    out = capsys.readouterr().out
    assert "MOTIONLAB_SCALE=0.5" in out
    assert "MOTIONLAB_FPS=30" in out
    assert "MOTIONLAB_PALETTE=aurora" in out
    assert "_draft" in out


def test_render_missing_file(capsys):
    assert cli.main(["render", "nope.py", "--dry-run"]) == 2
    assert "not found" in capsys.readouterr().err


@pytest.mark.parametrize("extra", [["--format", "cinema"], ["--fps", "abc"], ["--palette", "nope"]])
def test_render_rejects_bad_options(extra, capsys):
    rc = cli.main(
        ["render", str(ROOT / "animations" / "hello_vibrant" / "scene.py"), *extra, "--dry-run"]
    )
    assert rc == 2
    assert "error" in capsys.readouterr().err


def test_render_file_without_scenes(tmp_path, capsys):
    f = tmp_path / "empty.py"
    f.write_text("x = 1\n")
    assert cli.main(["render", str(f), "--dry-run"]) == 2


def test_list_command(capsys):
    assert cli.main(["list"]) == 0
    assert "HelloVibrant" in capsys.readouterr().out


def test_formats_command(capsys):
    assert cli.main(["formats"]) == 0
    out = capsys.readouterr().out
    assert "1080x1920" in out and "120" in out and "neon" in out


def test_new_command_creates_file(tmp_path, monkeypatch, capsys):
    real = cli.create_scene
    monkeypatch.setattr(cli, "create_scene", lambda name: real(name, animations_dir=tmp_path))
    assert cli.main(["new", "fresh scene"]) == 0
    assert (tmp_path / "fresh_scene" / "scene.py").exists()
    # second call hits the overwrite guard and reports an error instead of raising
    assert cli.main(["new", "fresh scene"]) == 2
    assert "already exists" in capsys.readouterr().err
