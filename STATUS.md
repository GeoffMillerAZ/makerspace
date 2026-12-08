# Makerspace status

## Website

- Complete and live: https://geoffmilleraz.github.io/makerspace/ .
- Playhouse: https://geoffmilleraz.github.io/makerspace/playhouse/ .
- Public repository: https://github.com/GeoffMillerAZ/makerspace .
- Pages build `68f98b4faff79289528443c6e0366b3e8c69e9f6` is built, with HTTPS
  enforced and `live` branch root as the source. Publication contains only site assets.
- Verified after reconstruction publication: eight served files match local SHA256,
  including the then-public three GLBs. A real Chrome furniture download matches the reviewed
  1,381,620-byte GLB. Original scan download identity was verified earlier.
- Browser proof: live clean furnished model renders and downloads. Local Chrome
  exercised all three revisions, Top/Overview and keyboard operation. Earlier proof
  includes original scan rendering, Front, fullscreen, homepage, missing-revision
  fallback and 390 x 844 layout. Local receipts stay in ignored evidence/.
- Local gates: `npm run check` passed and thirteen isolated publication/refusal tests passed.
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
  local checksums. Original scan-001 is retained only as a local source.
- A3 accepted for provisional review: 18 separate furniture assemblies, including both
  bedroom dressers. Bunk-bed/playhouse and both permanent mattresses are retained,
  temporary loose floor mattress/clutter omitted. F1 empty export scene, F2 omitted
  dresser and F3 plant/wall overlap are resolved and independently rechecked.
- Corrected furniture-003 is live after local review and public render/download checks.
  Its architecture exactly matches shell-002 across 237 nodes and 196 meshes.
  The browser supports viewing; furniture can be repositioned in a 3D editor.
- Recreated neutral materials are used. Photographic texture reprojection has not
  been implemented. Native proposed couch/window arrangement is a separate study.
- Concept modeling is active on the remote MacBook: compact TV-wall cockpit, wider
  opposite-wall command deck and ground-level explorer. No concept GLB has yet
  been accepted or published. Closet passage remains conceptual, with no new opening.
- Dimensions, closet east boundary, door swings, short guard return and hidden stair
  geometry remain provisional. Ceilings, lower floor and the full bath are outside
  this cutaway. Verify physical dimensions and structure before fabrication.

## Original capture privacy

- Owner revoked public display of the messy original capture on 2026-12-07.
- Removed scan-001 from the public model list, fallback downloads and current site tree.
- Original local source remains immutable. Clean shell/furniture remain public.
- Historical public Git commits may retain the earlier scan blob. History removal has
  not been performed. The live manifest contains only clean shell/furniture, and the
  old original-scan download returns HTTP 404. History-purge approval is pending.

## Current concept work

- C1 Remote Blender worker owns new concepts and review evidence only. First
  checkpoint received and checksummed; access, route, storage and bearing-surface
  issues were returned for correction. Frozen shell
  and furniture remain unchanged. Physical ceiling height and room dimensions remain
  unverified, inferred height is about 2.74 m. Taller child is 1.6764 m (5 ft 6 in).
- C2 Concept comparison UI is implemented locally with native concept/appearance
  selectors, frame/theme views, optional speculative closet checkbox, and assembly
  image steps. Actual model/browser acceptance is pending.
- C3 Door D01 left of the original TV is owner-confirmed as another closet. Its
  interior is unscanned. A separate muted estimate layer is being modeled and must
  be distinguished from surveyed geometry.
- C4 Ready-made cushion candidates and CNC manufacturing precedents are researched
  locally. Support sizing, anchorage, upstairs floor capacity, barrier/entrapment
  safety and actual access remain engineering gates. Ceiling anchoring is not assumed.
