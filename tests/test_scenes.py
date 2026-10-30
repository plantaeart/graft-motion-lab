"""Every scene file must be valid Python and declare at least one Scene."""

import ast
from pathlib import Path

import pytest

from motionlab.cli import list_scenes

SCENE_FILES = sorted((Path(__file__).resolve().parent.parent / "scenes").glob("*.py"))


@pytest.mark.parametrize("path", SCENE_FILES, ids=lambda p: p.name)
def test_scene_file_is_valid(path):
    ast.parse(path.read_text())
    assert list_scenes(path), f"{path.name} defines no Scene subclass"


@pytest.mark.parametrize("path", SCENE_FILES, ids=lambda p: p.name)
def test_scene_uses_motion_base(path):
    # importing motionlab.base applies format/fps from the environment before Scene creation
    assert "from motionlab.base import MotionScene" in path.read_text()
