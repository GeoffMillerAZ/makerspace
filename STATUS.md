# Makerspace status

## Public website

- Showcase: https://geoffmilleraz.github.io/makerspace/ .
- Room review: https://geoffmilleraz.github.io/makerspace/playhouse/ .
- Concept comparison: https://geoffmilleraz.github.io/makerspace/playhouse/concepts.html .
- Live Pages build `f1310fb86fb058dad114f07e2479a9d00c3cf476` is built.
  Three concept sets, 16 concept GLBs, 20 review PNGs and closet revision 004 are live.
- Pages uses the `live` branch root with HTTPS. The publisher sends only checked
  `site/` files. No custom hosted CI or automatic model-generation job exists.

## Completed model review

- A1 complete: original sources retained locally. All 45 reconstruction artifact
  hashes and all 91 frozen concept-bundle hashes match their received manifests.
- A2 complete for provisional review: clean shell, bedroom/closet separation, doors,
  windows, trim, banister and stair void. Source alignment and independent triangle
  probes passed 55 void rays, 8 floor controls and 9 TV-wall controls.
- A3 complete for provisional review: 18 separate furniture assemblies, both bedroom
  dressers, bunk-bed/playhouse and its two mattresses. Temporary floor mattress and
  clutter omitted. Original furniture arrangement stays in revision 003.
- A4 appearance uses recreated materials. Photo texture reprojection is unimplemented.
- A5 three concept sets accepted for provisional review: compact TV-wall cockpit r04,
  wide command deck with opposite sofa r03, and ground-level explorer r05. All 16
  publication GLBs preserve the original 196 shell meshes and materials. Alternate
  skins preserve the common base. Closet variants add only four translucent meshes.
- A6 the standalone room-closet-004 model preserves the clean room/furniture and adds
  an unscanned TV-wall closet estimate. Door D01 identity is owner-confirmed; interior
  dimensions are speculative. Revision 003 hides the estimate. The bedroom closet
  and possible future passage are separate, with no new wall opening modeled.
- A7 six assembly stages match the compact concept's 92 fort meshes. CNC locating
  features, final joints, fasteners, wiring channels and cutting files are deferred.
  Large surfaces are assembly/support envelopes, not finished one-piece cut panels.

## Concept findings and acceptance

- C1 compact: upper play is seated, lower den requires crouching. Inferred ceiling
  2.74 m, taller child proxy 1.6764 m. Corrected flight has about 0.242 m going and
  nominal 0.646 m clear tread. Transfer gate is about 0.503 m and needs a mockup.
- C2 wide: two cushion positions, with couch opposite and TV behind the couch. This
  loses normal sofa viewing. The original couch/window wide layout is rejected for
  collision and blocked circulation, and appears only as a labeled diagram.
- C3 ground: 1.96 m portal clearance over the plinth. Worktop approach widened to
  0.569 m; seat approaches remain about 0.506 m. Drawer sweep clears modeled geometry.
- C4 connected room-route proxies independently rechecked at 0.920, 0.949 and 0.920 m
  for compact, wide opposite and ground respectively. These are planning results,
  not physical measurements or code compliance. Existing D01 aperture is 0.82 m.
- C5 prior stair trim obstruction, rear transfer slot, storage conflicts, bearing gap
  and furniture pinch findings were corrected before acceptance. No current model
  geometry blocker remains for publishing these explicitly provisional studies.
- C6 physical dimensions, fixtures, human movement, gate/door operation, guarding,
  entrapment, foreseeable climbing, stability, connections, anchorage and upstairs
  floor capacity remain unqualified. Ceiling support is not assumed. No load rating,
  structural approval, fabrication readiness or cutting-ready kit is claimed.

## Website verification

- `npm run check` passed. Thirteen isolated publication/refusal tests passed.
- Local Chrome inspected all three concepts, Orbital/Lunar/Rescue and frame selection,
  closet checkbox and selected download targets, six-step assembly selection, focused
  versus room overview, standalone closet Top comparison, and showcase navigation.
- Keyboard Enter activated camera controls. Native select popup arrow/Home operation
  was not qualified through the browser automation surface.
- Narrow check used a 390 × 844 viewport override, with 375 CSS content pixels and no
  horizontal page overflow. Temporary viewport override was reset.
- A forced missing concept manifest recovered from the embedded reviewed data; unknown
  concept/appearance values fell back truthfully. Full-size image links remain available.
- Public PNG metadata inspected: generated render text has no private paths/location
  strings; EXIF directories contain resolution/color-space/pixel dimensions only.
- Public release verified: all 54 served site files match local SHA256. All three
  concepts load in live Chrome, and an actual closet-enabled concept download matches
  its reviewed checksum. The retired original-scan URL still returns HTTP 404.
  Local receipts stay in ignored `evidence/`. Full mobile/browser, no-JS, failure/retry
  and human accessibility coverage is not claimed.

## Original capture privacy

- Owner revoked original messy capture display on 2026-12-07. Removed scan-001 from
  current site assets, selectors and fallback downloads. Old download returns HTTP 404.
- Original local source is immutable. Current public views use clean reconstructions.
- Earlier public Git commits can still contain the scan. History rewrite was not
  performed; explicit approval is pending. Previously downloaded copies cannot be recalled.

## Next design gate

Review the concepts with the family, measure the room and child access, then choose
one structure for qualified engineering and detailed CNC assembly design. Ready-made
cushion candidates and workshop capability references are recorded locally. Buy/measure
samples and qualify actual stock/tooling before final panel, hardware and cushion fit.
