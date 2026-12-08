# Makerspace

A project showcase and browser-based model progress viewer.

- Projects: https://geoffmilleraz.github.io/makerspace/
- Playhouse: https://geoffmilleraz.github.io/makerspace/playhouse/
- Joe's Arcade: https://geoffmilleraz.github.io/joes-arcade-review/

## Local preview

```sh
npm ci --ignore-scripts
npm run vendor
portless run npm run dev
```

Read the assigned URL from portless. The server exposes only `site/`, with no build
step or server needed at GitHub Pages. Model-viewer 4.4.0 is vendored with its license
and checksum, with package identity pinned in package-lock.json.

## Add a model revision

Use a reviewed, self-contained GLB with embedded textures, metric coordinates and
the same room origin and axes as the source. Omit camera/location metadata. Keep
separate furniture nodes and assemblies in future rebuilt models.

```sh
python3 scripts/add_revision.py /path/to/room-shell.glb \
  --id shell-002 --title 'Clean room shell' --phase room-shell \
  --description 'First reconstructed architectural shell, published for review.' \
  --note 'Inferred hidden surfaces remain approximate. Verify physical dimensions.' \
  --furniture 'Not included in this revision'
```

This copies a new immutable model, calculates its identity and geometry count, and
updates the viewer's revision list, log and available stages. It does not imply
geometric approval. Inspect the real model locally before publishing.

## Publish

```sh
npm run check
git add site scripts package.json package-lock.json README.md AGENTS.md STATUS.md docs .gitignore
git commit -m 'Describe the reviewed model or site update'
git push origin main
npm run publish
```

The publish script requires a clean source tree, checks model identities and public
paths, and pushes only the committed `site/` contents to `live` without force-pushing.
GitHub Pages publishes from `live` at `/`. No custom GitHub Actions workflow is used.
GitHub's built-in Pages deployment still runs on its hosting service.

The owner approved public clean interior models. The original textured scan is private.
Original photographs, camera/pose/depth
and location archives, private evidence, and local reconstruction planning stay in
ignored directories. The original scan remains immutable in ignored local sources/.
