# Changelog

All notable changes to this Graft. Versions are git tags (`v1.2.3`), newest section first.

## [Unreleased]

## [0.3.0] - 2026-12-21

### Added

- Brand media: `brands/<slug>/` holds the brand colours, logos, fonts, copy and audio; `--brand <slug>` renders any scene with them, and `just brand <slug> <file>` writes a kit of mp4, GIF, WebP and stills to `outputs/<slug>/`
- Render flags `--gif`, `--webp`, `--still --at <seconds>`, `--max-width`, `--max-bytes`
- Formats `feed45` (4:5), `link` (1.91:1) and `banner` (2560x1440, whose platform safe band is `this.safe`)
- `brand-media` agent skill, and `afe-logo-creator` for brands that have no logo yet

## [0.1.1] - 2026-12-20

- Add CI, MIT licence and community files before going public
- A version is now a git tag (`v0.1.1`): AFE installs and updates a Graft to a tag, and `afe graft publish` creates the next one.
