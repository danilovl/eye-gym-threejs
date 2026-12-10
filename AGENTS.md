# AGENTS.md

Instructions for AI agents working with this repository.

## Project

Eye Gym 3D is a browser trainer for eye exercises, built with Vite and three.js (r170).

There are two pages:
- `index.html`, the trainer: a 3D head follows the exercise dot, and an anatomy view shows the eye muscles;
- `iris.html`, the pupil and lens page: near and far vision.

The interface is in English and Russian.

## Commands

Run them from the repository root:

```powershell
npm install
npm run build                          # production build into dist/ (both pages)
node .dev/shot.mjs --check             # muscle collision / smoothness check of the eye rig
node .dev/shot.mjs <name> --scene=iris # screenshot of a ready-made scene into .dev/<name>.png (see SCENES in shot.mjs)
node .dev/shot.mjs <name> --perf=6     # load timings, frame times and the hottest functions (add --build=perf for readable names, --net=4g for a slow network)
node .dev/shot.mjs --readme            # regenerate docs/screenshots (English UI; needs a fresh npm run build)
node .dev/shot.mjs --gif=trainer       # regenerate docs/media/trainer.gif (also --gif=iris)
node .dev/optics-test.mjs              # calibration of the schematic eye (lens index and radii)
node .dev/optics-test.mjs --lathe      # checks the in-place lathe against THREE.LatheGeometry
```

The `.dev/` folder holds local tools and their output. It is not in git.

The tools serve `dist/` themselves and drive headless Chrome. They never start a Vite server: `npm run dev` opens a browser window.

Run only one `shot.mjs` at a time, because runs share the debugging port and the Chrome profile.

Keep command lines plain. Put page actions into `SCENES` (in `shot.mjs`) or `SHOTS` / `GIFS` (in `media.mjs`), not into JavaScript arguments.

There are no unit tests. To verify a change:
1. Build.
2. Run `--check` if the eye rig changed.
3. Look at screenshots of the affected page.

## Structure

```
index.html, iris.html    the two pages (vite.config.js builds both)
src/
  main.js                trainer entry: trainer callbacks, gaze model, frame loop
  iris.js                near / far entry: controls and the frame loop
  core/                  math, settings (store), i18n, voice, exercise queue (trainer), eye optics
  data/                  muscles and their activation, exercise paths, exercises and routines
  locales/               en.js, ru.js
  three/                 3D scenes and models
  iris/                  near / far page modules
  ui/                    DOM widgets of the trainer
  styles/                CSS
public/                  head model (glb) and the KTX2 transcoder
docs/screenshots/        README pictures (1000 px) and origin/ (full size)
docs/media/              README GIFs
```

| File | Purpose |
|---|---|
| `src/three/FaceScene.js` | Head scene: head model, two eye rigs, target dot, trail, gaze lines, camera presets |
| `src/three/AnatomyScene.js` | One eye in its orbit with labels and click-to-select muscles |
| `src/three/EyeRig.js` | Eyeball, six muscles, levator, optic nerve, orbit; muscle paths and their layering |
| `src/three/Band.js` | A muscle / tendon / nerve as a band of variable cross-section, rebuilt every frame |
| `src/three/FaceCapHead.js` | Loads the Face Cap head (lazy chunk) and drives its blendshapes. **Do not change the face skin.** |
| `src/three/Face.js` | Procedural fallback head |
| `src/three/IrisEye3D.js` | The 3D eye of the near / far page, rendered on demand |
| `src/three/irisTextures.js` | Procedural iris and sclera textures of that eye (one seeded generator; keep the call order) |
| `src/three/lathe.js` | Lathe geometry updated in place |
| `src/core/eyeOptics.js` | Schematic eye: cornea, lens shape with accommodation, iris profile, exact ray tracing (Snell's law) |
| `src/iris/sideView.js` | Side section with the traced light path |
| `src/iris/panels.js`, `canvas.js`, `model.js` | Convergence and history panels, canvas helpers, distance / pupil model |
| `src/ui/fullscreen.js` | Full-screen dot mode |
| `src/ui/boot.js` | Loading screen; its markup and styles are inline in both pages (`#boot`) so it shows before the scripts |
| `src/ui/oled.js` | OLED mode (pure black theme): toggle, `html.oled` class, 3D backgrounds; an inline head script in both pages sets the class before the first paint |
| `src/ui/dom.js` | `setText` / `setHtml` (write only on change) and `onScreen` (visibility) |

## Rules

- **Documentation and code comments are written in English.** Russian appears only in `src/locales/ru.js`.
- **Every interface text exists in both languages.** Static markup uses `data-i18n` keys, code uses `t('…')`. Add every key to `en.js` and `ru.js`.
- **Per-frame code must not allocate or touch the DOM needlessly:**
  - write to the DOM only when a value changes (`setText`, `setHtml`, cached strings);
  - never read layout (`getBoundingClientRect`, `clientWidth`) in the frame loop; use observers or read it in event handlers;
  - update geometry in place.
- **Skip what is not visible.** A view that is off screen is not updated or rendered. In full-screen mode the frame loop returns before the 3D work.
- **No transmission materials in the trainer.** They make three.js render the whole scene twice per frame. The trainer's cornea is an additive reflective shell. The near / far page keeps transmission on purpose, because its close-up needs it.
- **Load order:**
  - three.js core is its own chunk (`manualChunks` in `vite.config.js`);
  - the model loaders are a lazy chunk (`import('./FaceCapHead.js')`);
  - keep heavy optional code behind dynamic imports.
- **The eyeball stays solid:** the globe and the orbit are never translucent by default. Tendons must contrast with the sclera.
- **Muscles must not cut into each other.** After changing `EyeRig.js`, run `node .dev/shot.mjs --check`.
- **Optics are physical.** The section traces real rays through four surfaces with real refractive indices. Recalibrate with `optics-test.mjs` if the lens model changes.
- Regenerate the README pictures with `--readme` and `--gif=…` after visible changes. They are taken with the English interface.
