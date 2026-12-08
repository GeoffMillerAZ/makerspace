# Makerspace status

## Website

- Complete and live: https://geoffmilleraz.github.io/makerspace/ .
- Playhouse: https://geoffmilleraz.github.io/makerspace/playhouse/ .
- Public repository: https://github.com/GeoffMillerAZ/makerspace .
- Pages build `792809ba551ffac96662ce4fdbaac59f07a4f371` is built, with HTTPS
  enforced and `live` branch root as the source. Publication contains only site assets.
- Verified: ten served content files match local SHA256, including the 19,747,972-byte
  GLB. A real Chrome download matched the original scan checksum.
- Browser proof: live scan renders, Front preset, full-screen enter/exit, completed
  GLB download, project homepage, missing-revision fallback, and return to the canonical
  model. Local Chrome also exercised Top/Overview, keyboard operation and 390 x 844 layout.
- Local gates: `npm run check` passed and seven isolated publication/refusal tests passed.
- Implemented but not exhaustively browser-tested: all model failure/retry scenarios,
  local-file rejection cases, no-JS use and every actual mobile device/browser.
- Revision intake and allowlisted local publication are documented in README.md.
  No custom hosted CI or automatic model-generation/update job is running.

## Playhouse model

- A1 complete: source archives survived the crash and all 45 received artifact
  digests match the remote checksum manifest.
- A2 accepted for provisional review: clean architecture with the stair void, guard,
  bedroom/closet separation, doors, windows and trim. Independent source/render review
  and triangle probes passed 55 void rays, 8 floor controls and 9 TV-wall probes.
- A2 room-only revision shell-002 is live. Its served GLB and revision metadata match
  local checksums. Original scan-001 is preserved.
- A3 accepted for provisional review: 18 separate furniture assemblies, including both
  bedroom dressers. Bunk-bed/playhouse and both permanent mattresses are retained,
  temporary loose floor mattress/clutter omitted. F1 empty export scene, F2 omitted
  dresser and F3 plant/wall overlap are resolved and independently rechecked.
- Corrected furniture-003 is staged for publication after local browser review.
  Its architecture exactly matches shell-002 across 237 nodes and 196 meshes.
  The browser supports viewing; furniture can be repositioned in a 3D editor.
- Recreated neutral materials are used. Photographic texture reprojection has not
  been implemented. Native proposed couch/window arrangement is a separate study.
- Playhouse design and closet passage remain planned. No new wall opening is modeled.
- Dimensions, closet east boundary, door swings, short guard return and hidden stair
  geometry remain provisional. Ceilings, lower floor and the full bath are outside
  this cutaway. Verify physical dimensions and structure before fabrication.
