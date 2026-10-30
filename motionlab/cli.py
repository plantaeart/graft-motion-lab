"""motionlab CLI: render scenes across format/fps matrices, list scenes, scaffold new ones."""

from __future__ import annotations

import argparse
import ast
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

from . import audio, formats, sound
from .theme import PALETTES

ROOT = Path(__file__).resolve().parent.parent
ANIMATIONS_DIR = ROOT / "animations"

DRAFT_SCALE = 0.5
DRAFT_MAX_FPS = 30

SCENE_TEMPLATE = '''"""{title}"""

from manim import *

from motionlab import fx
from motionlab.base import MotionScene

# --- Easy-to-tweak parameters -------------------------------------------------
TITLE = "{title}"
HOLD = 1.0  # seconds to hold the final frame


class {cls}(MotionScene):
    def construct(self):
        pal = self.palette
        safe = fx.safe_frame()

        title = fx.gradient_text(TITLE, pal.colors, font_size=96)
        fx.fit(title, max_width=safe.width)

        self.play(Write(title), run_time=1.2)
        self.wait(HOLD)
'''


# --- scene discovery ----------------------------------------------------------------------


def list_scenes(path: Path) -> list[str]:
    """Scene class names in a file (classes with a base whose name ends in 'Scene')."""
    tree = ast.parse(Path(path).read_text())
    names: list[str] = []
    for node in tree.body:
        if not isinstance(node, ast.ClassDef):
            continue
        for base in node.bases:
            base_name = base.id if isinstance(base, ast.Name) else getattr(base, "attr", "")
            if base_name.endswith("Scene"):
                names.append(node.name)
                break
    return names


# --- scaffolding --------------------------------------------------------------------------


def to_snake(name: str) -> str:
    s = re.sub(r"[^0-9a-zA-Z]+", "_", name.strip())
    s = re.sub(r"(?<=[a-z0-9])(?=[A-Z])", "_", s)
    return s.strip("_").lower()


def to_camel(name: str) -> str:
    return "".join(part.capitalize() for part in to_snake(name).split("_"))


def render_template(name: str) -> tuple[str, str]:
    """Return (file_stem, source) for a new scene called `name`."""
    snake = to_snake(name)
    if not snake or snake[0].isdigit():
        raise ValueError(f"invalid scene name {name!r}")
    cls = to_camel(name)
    title = snake.replace("_", " ").title()
    return snake, SCENE_TEMPLATE.format(cls=cls, title=title)


def create_scene(name: str, animations_dir: Path = ANIMATIONS_DIR) -> Path:
    """Create animations/<name>/scene.py from the template."""
    stem, source = render_template(name)
    target = animations_dir / stem / "scene.py"
    if target.exists():
        raise FileExistsError(f"{target} already exists")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(source)
    return target


# --- rendering ----------------------------------------------------------------------------


def effective_spec(spec: formats.RenderSpec, draft: bool) -> formats.RenderSpec:
    if not draft:
        return spec
    return formats.RenderSpec(
        format=spec.format, fps=min(spec.fps, DRAFT_MAX_FPS), scale=DRAFT_SCALE
    )


def output_name(scene: str, spec: formats.RenderSpec, draft: bool) -> str:
    return f"{scene}_{spec.label}" + ("_draft" if draft else "")


def build_command(
    file: Path, scene: str, name: str, media_dir: Path, still: bool = False
) -> list[str]:
    cmd = [
        sys.executable,
        "-m",
        "manim",
        "render",
        str(file),
        scene,
        "--media_dir",
        str(media_dir),
        "-o",
        name,
        "-v",
        "WARNING",
        "--progress_bar",
        "none",
    ]
    cmd += ["-s"] if still else ["--format", "mp4"]
    return cmd


def find_output(media_dir: Path, name: str, still: bool) -> Path | None:
    ext = "png" if still else "mp4"
    hits = [
        p for p in Path(media_dir).rglob(f"{name}.{ext}") if "partial_movie_files" not in p.parts
    ]
    return max(hits, key=lambda p: p.stat().st_mtime) if hits else None


def render_one(
    file: Path,
    scene: str,
    spec: formats.RenderSpec,
    *,
    draft: bool,
    still: bool,
    palette: str | None,
    out_dir: Path,
    media_root: Path,
    dry_run: bool = False,
    with_sound: bool = False,
) -> int:
    run_spec = effective_spec(spec, draft)
    name = output_name(scene, run_spec, draft)
    media_dir = media_root / run_spec.format  # separate cache per aspect ratio
    cmd = build_command(file, scene, name, media_dir, still)
    env_extra = formats.env_for(run_spec, palette)
    sound_file = sound.find_sound_file(file) if with_sound and not still else None

    if dry_run:
        env_str = " ".join(f"{k}={v}" for k, v in env_extra.items())
        print(f"{env_str} {' '.join(cmd)}")
        if sound_file:
            print(f"+ sound: {sound_file} [{scene}] -> {name}_sound.mp4")
        return 0

    print(f"▶ {scene}  {run_spec.format} {run_spec.width}x{run_spec.height} @ {run_spec.fps}fps")
    result = subprocess.run(cmd, env={**os.environ, **env_extra}, cwd=ROOT)
    if result.returncode != 0:
        return result.returncode

    produced = find_output(media_dir, name, still)
    if produced is None:
        print(f"error: manim finished but {name} was not found under {media_dir}", file=sys.stderr)
        return 1
    out_dir.mkdir(parents=True, exist_ok=True)
    dest = out_dir / produced.name
    shutil.copy2(produced, dest)
    print(f"✔ {dest}")

    if with_sound and not still:
        if sound_file is None:
            print(f"warning: no sound.py next to {file}; {dest.name} stays silent")
        else:
            try:
                track = sound.load_track(sound_file, scene)
            except ValueError as exc:
                print(f"warning: {exc}; {dest.name} stays silent")
                return 0
            wav = audio.write_wav(out_dir / f"{name}.wav", audio.render_track(track), track.sr)
            final = sound.mux(dest, wav, out_dir / f"{name}_sound.mp4")
            print(f"✔ {final}")
    return 0


def cmd_render(args: argparse.Namespace) -> int:
    file = Path(args.file)
    if not file.exists():
        print(f"error: {file} not found", file=sys.stderr)
        return 2
    scenes = args.scenes or list_scenes(file)
    if not scenes:
        print(f"error: no Scene classes found in {file}", file=sys.stderr)
        return 2
    try:
        fmts = formats.parse_format_list(args.format)
        fps_list = formats.parse_fps_list(args.fps)
        if args.palette and args.palette not in PALETTES:
            raise ValueError(f"unknown palette {args.palette!r}; choose from {sorted(PALETTES)}")
    except ValueError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2

    code = 0
    for scene in scenes:
        for fmt in fmts:
            for fps in fps_list:
                rc = render_one(
                    file,
                    scene,
                    formats.RenderSpec(fmt, fps),
                    draft=args.draft,
                    still=args.still,
                    palette=args.palette,
                    out_dir=Path(args.out),
                    media_root=Path(args.media),
                    dry_run=args.dry_run,
                    with_sound=args.sound,
                )
                code = code or rc
    return code


def cmd_sfx(_: argparse.Namespace) -> int:
    for name, fn in sorted(audio.SFX.items()):
        print(f"{name:<9}{(fn.__doc__ or '').strip().splitlines()[0]}")
    return 0


def cmd_audio(args: argparse.Namespace) -> int:
    """Render a track from a sounds module to a wav and print its stats."""
    try:
        track = sound.load_track(args.file, args.scene)
        samples = audio.render_track(track)
    except (ValueError, OSError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2
    wav = audio.write_wav(Path(args.out) / f"{args.scene}.wav", samples, track.sr)
    s = audio.stats(samples, track.sr)
    print(f"✔ {wav}")
    print(
        f"duration {s['duration']:.3f}s  peak {s['peak_db']:.1f} dBFS  rms {s['rms_db']:.1f} dBFS"
    )
    return 0


def cmd_mux(args: argparse.Namespace) -> int:
    out = args.output or str(Path(args.video).with_name(Path(args.video).stem + "_sound.mp4"))
    try:
        final = sound.mux(args.video, args.audio, out, lufs=args.lufs)
    except (subprocess.CalledProcessError, ValueError, FileNotFoundError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    print(f"✔ {final}")
    return 0


def cmd_list(args: argparse.Namespace) -> int:
    files = [Path(args.file)] if args.file else sorted(ANIMATIONS_DIR.glob("*/scene.py"))
    for f in files:
        for scene in list_scenes(f):
            print(f"{f}  {scene}")
    return 0


def cmd_new(args: argparse.Namespace) -> int:
    try:
        target = create_scene(args.name)
    except (ValueError, FileExistsError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2
    print(f"created {target}")
    return 0


def cmd_formats(_: argparse.Namespace) -> int:
    for name in formats.BASE_SIZES:
        spec = formats.RenderSpec(name)
        frame = f"{spec.frame_width:.2f}x{spec.frame_height:.2f}"
        print(f"{name:<11}{spec.width}x{spec.height}  frame {frame} units")
    print(f"fps choices: {', '.join(map(str, formats.FPS_CHOICES))}")
    print(f"palettes: {', '.join(PALETTES)}")
    return 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="motionlab", description=__doc__)
    sub = p.add_subparsers(dest="command", required=True)

    r = sub.add_parser("render", help="render scene(s) to mp4 or png")
    r.add_argument("file")
    r.add_argument("scenes", nargs="*", help="scene names (default: every scene in the file)")
    r.add_argument(
        "--format",
        default=formats.DEFAULT_FORMAT,
        help="horizontal|vertical|square|all, comma list",
    )
    r.add_argument("--fps", default=str(formats.DEFAULT_FPS), help="e.g. 30,60,120")
    r.add_argument("--draft", action="store_true", help="half resolution, max 30fps")
    r.add_argument("--still", action="store_true", help="save the last frame as png")
    r.add_argument("--palette", default=None, help=f"one of {', '.join(PALETTES)}")
    r.add_argument("--out", default="out")
    r.add_argument("--media", default="media")
    r.add_argument("--dry-run", action="store_true", help="print the commands only")
    r.add_argument(
        "--sound",
        action="store_true",
        help="also render the sound.py next to the scene and mux <name>_sound.mp4",
    )
    r.set_defaults(func=cmd_render)

    sx = sub.add_parser("sfx", help="list sound effects")
    sx.set_defaults(func=cmd_sfx)

    a = sub.add_parser("audio", help="render a sounds track to wav and print loudness stats")
    a.add_argument("file", help="animations/<name>/sound.py")
    a.add_argument("scene", help="scene name (key in the file's TRACKS dict)")
    a.add_argument("--out", default="out")
    a.set_defaults(func=cmd_audio)

    m = sub.add_parser("mux", help="add an audio file to a video (loudness-normalised)")
    m.add_argument("video")
    m.add_argument("audio")
    m.add_argument("-o", "--output", default=None)
    m.add_argument("--lufs", type=float, default=sound.TARGET_LUFS)
    m.set_defaults(func=cmd_mux)

    ls = sub.add_parser("list", help="list scenes")
    ls.add_argument("file", nargs="?")
    ls.set_defaults(func=cmd_list)

    n = sub.add_parser("new", help="scaffold animations/<name>/scene.py")
    n.add_argument("name")
    n.set_defaults(func=cmd_new)

    f = sub.add_parser("formats", help="show formats, fps and palettes")
    f.set_defaults(func=cmd_formats)
    return p


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    return args.func(args)
