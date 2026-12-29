# Makerspace visual contract

Task: browse workshop projects, inspect the clean room model, compare proposed
playhouse concepts and appearances, identify speculative geometry, inspect assembly
stages, change camera views, and download the selected reviewed GLB. The original
textured capture is a private source and is excluded from public display.

Target: static GitHub Pages with a client-owned 3D island. Semantic HTML, app-owned
CSS role variables and a pinned, locally delivered model-viewer are sufficient.
No Go/React migration, backend, analytics, external fonts or CDN scripts are needed.

Visual direction: dark evergreen navigation, warm paper surfaces, restrained serif
project headings, readable system text, compact revision metadata and a dominant model.
Stacked-shell hierarchy and spacing were reviewed against Tailwind Plus's
Application UI / Application Shells / Stacked Layouts / With lighter page header,
HTML, Tailwind 4, light. Public HTML/CSS and line artwork are independently authored.
No licensed reference source, assets, names or fictional profile controls are bundled.

## When a page changes

Read the local guides listed in `AGENTS.md`. To look up a part, run
`bin/appkit adoption search --query timeline --limit 3` from the trusted app-kit
checkout. The command exits after the search. If neither the checkout nor
an existing App Kit connection is available, follow this contract and report
which checks could not run.

Makerspace uses the kit for guidance only. The public site owns its CSS and its
viewer. Keep the static distribution and the separate controls for the model.
No kit assets, generated tokens, runtime or Go module ship here. Reconsider reuse
when a public part supports this review task and its distribution terms fit.

Test the main task at phone, laptop and wide widths, in light and dark modes.
Use the keyboard to open a concept, change the view and return to the list.
Check that the visible revision and download agree. Report the preview URLs and
any combinations that still need a person or a device.

## Earlier reviews

The original catalog and token lookups recorded the decision to keep this site
independent. They do not establish permission to copy kit assets today.

Acceptance: approved clean room and concept GLBs render; presets, orbit/zoom/pan and downloads work;
pending reconstruction stays explicit; keyboard and narrow layouts are usable;
loading, failure/retry, missing revision, invalid local GLB and no-JS paths are truthful;
all assets work under the `/makerspace/` hosting prefix. Verify actual browser states,
not only static checks. Keep all model data same-origin and embedded in its GLB.


## Contribution loop

Concept comparison extends this contract with separate concept and appearance selectors,
explicit feasibility and engineering limits, model downloads, and plan/elevation
evidence. Concepts are alternatives, not room revisions. The generated static page
includes the reviewed manifest and every download link as a fallback when the manifest
cannot be fetched. Browser, narrow and keyboard acceptance remains a publication gate.

MS-UI-1 / Makerspace project and GLB revision review.
Observed: public distribution needs a static client-owned 3D island and truthful model
stages. The reviewed foundation.tokens metadata has project-private provenance.
Ownership: app-specific public brand, GLB provenance and publication boundaries.
Disposition: local-divergence. No kit code or licensed source is redistributed.
Next action: revisit when a fitting public-distribution contract exists. No upstream
API promotion is proposed from this single consumer.
Verification: local publication/refusal checks and scoped Chrome desktop/narrow/keyboard
observations. Second-consumer adoption and whole-site accessibility remain unverified.

MS-UI-2 / Compare Playhouse concepts and distinguish estimated geometry.
Observed: alternatives need their own concept/appearance controls, independently
reviewed model identities, explicit unscanned-layer labels and assembly evidence.
Ownership: app-specific geometry, privacy, engineering status and scene framing.
Disposition: local-divergence. The same static-web guidance and independently authored
CSS remain selected; no private kit or licensed reference assets are distributed.
Evidence: thirteen local publication/refusal tests, exact fallback/data checks,
independent geometry review, and scoped Chrome concept/skin/closet/assembly/narrow
observations. Native popup key handling and broader accessibility remain unverified.
Next action: revisit if a publicly distributable 3D review contract gains another
consumer. No upstream API promotion is proposed from this single app.
