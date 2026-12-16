# Love in 189 Languages (Project 4)

Interactive 3D multilingual love globe: the phrase "I Love You" in 189 languages,
placed by real country/region data.

This is for you, my love.

## Files

- `index.html` — page shell: canvas, hint, dedication overlay, shared project toolbar.
- `assets/three.min.js` — Three.js (r150+).
- `assets/globe-atlas.js` — globe scene: sphere, country/region lookup, text layout,
  cinematic camera keyframes, interactions (drag rotate, wheel/pinch zoom).
- `assets/app.js` — language/country data loading (via `languages.json`), build loop,
  and Project 4 specifics (reset via the `0` key).
- `languages.json` — 189 language phrases, 238 country entries, 104 regions.
- `cover.svg` — cover image for the project card.

## Run locally

Because `languages.json` is fetched at runtime, serve the folder over HTTP, e.g.:

    cd projects/project-four
    python3 -m http.server 8000

Then open http://localhost:8000/.

## Deployment

Published to GitHub Pages: https://sb1446571-web.github.io/projects/project-four/
The shared publish flow (project manager at http://127.0.0.1:4173) copies the
folder contents to the repo under `projects/project-four/`.

## Features

- Real 3D globe with thousands of multilingual word labels placed by country/region data.
- Cinematic intro (auto camera keyframes), then free interaction: drag to spin,
  scroll / pinch to zoom.
- Press `0` to restart the cinematic intro (reset view).
- Back link, project switcher, fullscreen, help, copy link (shared toolbar).

## Prompt checklist (MASTER DEVELOPMENT PROMPT) — completed / missing

Completed:
- Three.js 3D globe with spherical coordinates and layered rendering.
- Geographic mapping from bundled country/region data (CISO/C2L/REG).
- Multilingual dataset: 189 languages (LANGS), 238 countries (C2L), 104 regions (REG).
- Thousands of text elements distributed by land/sea and country.
- Cinematic camera sequence (keyframe interpolation) with auto start; manual control
  after first interaction.
- Desktop drag rotate, wheel zoom, mobile touch/pinch.
- Smooth page transitions and the dedication phrase.

Missing / limitations (would need a much larger effort):
- Modular `src/` architecture (currently index.html + assets/*.js).
- InstancedMesh / GPU-efficient text rendering (labels are DOM-less sprites; not InstancedMesh).
- Explicit reset button (only the `0` keyboard shortcut was added for Project 4).
- Sound toggle (no audio file in the project).
- Full Natural Earth boundary dataset (uses the bundled country data only).
- Manual replay button (removed per earlier decision; auto/intro only).
