"""Every agent skill must be loadable by Oh My Pi: <dir>/SKILL.md with name + description."""

import re
from pathlib import Path

import pytest

SKILLS_DIR = Path(__file__).resolve().parent.parent / ".agents" / "skills"
SKILL_DIRS = sorted(p for p in SKILLS_DIR.iterdir() if p.is_dir())

CUSTOM = {
    "motion-brief",
    "motion-scene-authoring",
    "motion-design",
    "motion-render",
    "motion-review",
    "motion-sound",
    "motion-verify",
    "app-context",
}
FETCHED = {"grill-me", "grilling"}


def frontmatter(path: Path) -> dict[str, str]:
    text = path.read_text()
    match = re.match(r"^---\n(.*?)\n---\n", text, re.S)
    assert match, f"{path} has no frontmatter"
    fields = {}
    for line in match.group(1).splitlines():
        if ":" in line:
            key, value = line.split(":", 1)
            fields[key.strip()] = value.strip()
    return fields


def test_expected_skills_present():
    names = {p.name for p in SKILL_DIRS}
    assert CUSTOM | FETCHED <= names


@pytest.mark.parametrize("skill_dir", SKILL_DIRS, ids=lambda p: p.name)
def test_skill_is_valid(skill_dir):
    skill_md = skill_dir / "SKILL.md"
    assert skill_md.is_file()
    fields = frontmatter(skill_md)
    assert fields.get("name") == skill_dir.name
    assert len(fields.get("description", "")) >= 20


@pytest.mark.parametrize("name", sorted(CUSTOM))
def test_custom_skill_description_says_when_to_use(name):
    description = frontmatter(SKILLS_DIR / name / "SKILL.md")["description"]
    assert "use" in description.lower()


@pytest.mark.parametrize("skill_dir", SKILL_DIRS, ids=lambda p: p.name)
def test_scripts_are_executable_and_have_shebang(skill_dir):
    for script in (skill_dir / "scripts").glob("*.sh") if (skill_dir / "scripts").exists() else []:
        assert script.read_text().startswith("#!/usr/bin/env bash"), script
        assert script.stat().st_mode & 0o111, f"{script} is not executable"


@pytest.mark.parametrize("name", sorted(CUSTOM))
def test_referenced_recipes_exist_in_justfile(name):
    justfile = (SKILLS_DIR.parent.parent / "justfile").read_text()
    recipes = set(re.findall(r"^([a-z][\w-]*)\b.*:", justfile, re.M))
    body = (SKILLS_DIR / name / "SKILL.md").read_text()
    for ref in re.findall(r"`just ([a-z][\w-]*)", body):
        assert ref in recipes, f"{name} references missing recipe `just {ref}`"
