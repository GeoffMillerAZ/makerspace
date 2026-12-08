# Makerspace

This repo holds the public project showcase in `site/`. Playhouse is the first local
project. Joe's Arcade is a link to its existing independent review site.

Read `docs/app-kit.md` for visual work and `STATUS.md` for current evidence and open
work. Keep original scans under ignored `sources/` immutable. `model/` and `evidence/`
are local engineering material and are not published. No CLAUDE.md files.

The owner explicitly authorized publishing the home interior models on GitHub Pages
on 2026-12-07. The original textured capture must remain private and must not be republished.
Publish only reviewed clean GLBs in `site/assets/models/` and their public
revision descriptions. Raw photos, camera/pose/depth archives, location metadata,
private local paths and remote-session details remain local.

Source scans, inferred architecture and proposed designs must be labeled distinctly.
Do not call a stage complete before a matching model and review exist. Preserve the
banister/stair void, combined bunk-bed/playhouse and original furniture transforms.
Physical measurements and engineering checks precede fabrication or wall-opening claims.

Run `npm run check` and inspect the actual browser task before publishing. Use portless
for preview: `portless run npm run dev`. Push only the checked `site/` tree through
`npm run publish`; GitHub Pages reads the `live` branch root. Do not create hosted CI.
Append new immutable GLB revisions using `scripts/add_revision.py`, retain old revisions,
and reconcile STATUS.md. A public viewer is not evidence of room reconstruction.

## App-kit

Adoption guidance and deliberate public-distribution divergence live at `docs/app-kit.md`.
Use impeccable and appkit guidance before material UI changes. Keep public assets
independently authored or properly licensed. Never publish licensed reference source.
