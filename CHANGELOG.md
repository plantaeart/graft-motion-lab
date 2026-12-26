# Changelog

All notable changes to this Graft. Versions are git tags (`v1.2.3`), newest section first.

## [Unreleased]

## [0.4.2] - 2026-12-26

### Security

- Adding, updating, restoring and listing third-party skills runs one fixed version of the `skills` CLI instead of the newest one
- New `afe-graft-security` agent skill: how to keep this Graft passing AFE's safety check

## [0.4.1] - 2026-12-25

### Fixed

- The Creations page and tool show your files as soon as you open them, also while a reply is running, instead of staying on "Loading"

## [0.4.0] - 2026-12-23

### Added

- **Creations**, a page in the sidebar and a tool in every chat: your videos, GIFs, pictures and sounds by folder and by brand, with each brand's logos, colours, texts and sound, and a switch for drafts
- Each creation can be rendered again, changed, made in other formats or deleted, and says when its animation or its brand changed since it was made
- Finished renders show in the assistant's reply, with the same actions
- Your work now lives in a folder of yours (`just home="<folder>" ...`, `--home` or `MOTION_HOME`), so an update of this Graft never touches it; scenes there import the library and the packages with nothing to install
- `just move <from> <to> [brand]` moves one brand or everything to another folder: it checks every file before removing the original and never overwrites

### Changed

- Creations made in a chat without a folder are private to that chat and deleted with it; the page says so and offers to move them
- Without a folder only the examples of this Graft can be rendered

### Removed

- The old render form and its home screen cards

## [0.3.0] - 2026-12-21

### Added

- Brand media: `brands/<slug>/` holds the brand colours, logos, fonts, copy and audio; `--brand <slug>` renders any scene with them, and `just brand <slug> <file>` writes a kit of mp4, GIF, WebP and stills to `outputs/<slug>/`
- Render flags `--gif`, `--webp`, `--still --at <seconds>`, `--max-width`, `--max-bytes`
- Formats `feed45` (4:5), `link` (1.91:1) and `banner` (2560x1440, whose platform safe band is `this.safe`)
- `brand-media` agent skill, and `afe-logo-creator` for brands that have no logo yet

## [0.1.1] - 2026-12-20

- Add CI, MIT licence and community files before going public
- A version is now a git tag (`v0.1.1`): AFE installs and updates a Graft to a tag, and `afe graft publish` creates the next one.
