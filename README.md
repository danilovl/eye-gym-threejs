# Eye Gym 3D

A browser trainer for eye exercises with a live anatomy model. A dot leads the eyes of a 3D head along the path of an exercise. You follow it, and a second view shows which of the six eye muscles contract and which stretch at every moment.

![Eye Gym](docs/media/trainer.gif)

## Requirements

- A modern browser with WebGL 2 (Chrome, Edge, Firefox, Safari)
- To build: [Node.js](https://nodejs.org) 20 or newer

## Features

- **42 exercises in 6 groups:**
  - warm-up and blinking;
  - smooth pursuit (lines, diagonals, circles, figure eight, shapes);
  - gaze jumps;
  - focusing near and far;
  - eyelid exercises and closed eyes;
  - relaxation.
- **7 routines.** The routines are full, quick warm-up, screen break, morning, before reading, evening and shapes. Each exercise starts with a 3-second countdown.
- **3D head that does the exercise.** The eyes follow the dot. The lids, brows and cheeks move with the gaze, using the model's 52 face blendshapes. The view can be turned with the mouse and has four camera presets.
- **Gaze lines and a trail** show where each eye is looking.
- **See-through skin.** The face becomes translucent and shows the eyeballs, orbits, nerves and muscles inside the head.
- **Eye in the orbit.** A separate anatomy view shows the right or left eye with:
  - the six extraocular muscles and the levator;
  - the trochlea, the annulus of Zinn and the optic nerve.

  Muscles are coloured by state: red for contracting, blue for stretching. Their fibres slide as they shorten. You can click a muscle to read what it does, where it starts and ends, and which nerve drives it. The view can be expanded to the whole window.
- **Hints.** A line under the head names the muscles that are working. It is off by default and turned on with the **Hints** button.
- **Muscle table.** It gives the activity of every muscle for both eyes and its change in length. It also shows the ciliary muscle, the orbicularis oculi and the levator palpebrae.
- **Full-screen mode.** It shows only the dot over the whole screen, so the eyes travel their full range.
- **Free mode.** Without an exercise, the eyes follow the mouse cursor and blink naturally.
- **Pupil: near / far page.** It explains how the eye focuses:
  - a realistic 3D eye with a cut-away mode;
  - a side section where the light path is traced exactly with the law of refraction;
  - the pupil sphincter and dilator, the ciliary muscle, the zonules and the lens changing shape;
  - the convergence of both eyes and a history chart.
- **Two languages.** The interface is in English (the default) and Russian, switched in the header. The trainer can also read the instructions aloud.
- **Speed and keys.** There are three speeds. Space pauses, `←` `→` switch exercises, `F` turns on focus mode and `Esc` leaves full screen.
- **Deep links.** `#ex-circle` opens one exercise, `#prog-full` opens a routine.
- **Settings** (language, toggles, speed, side of the anatomy eye) are kept in the browser between visits.

> Eye exercises relieve visual fatigue and train eye mobility and convergence. They do not correct myopia, hyperopia or astigmatism. See an eye doctor if you have pain, double vision, flashes or a sudden drop in vision.

## Screenshots

Full-size originals: [`docs/screenshots/origin`](docs/screenshots/origin).

### An exercise

![An exercise](docs/screenshots/01-trainer.png)

### See-through skin

![See-through skin](docs/screenshots/03-see-through.png)

### Eye in the orbit, expanded

![Eye in the orbit](docs/screenshots/04-anatomy.png)

### Full-screen mode

![Full-screen mode](docs/screenshots/05-full-screen.png)

### Pupil and lens: near and far

![Near and far](docs/media/iris.gif)

![Near and far](docs/screenshots/06-near-far.png)

### The 3D eye with a quarter cut away

![Cut-away eye](docs/screenshots/07-eye-cut-away.png)

### The light path through the eye

![Light path](docs/screenshots/08-light-path.png)

## Running

```bash
npm install
npm run dev       # development server at http://localhost:5173
npm run build     # production build into dist/
npm run preview   # serves the built dist/
```

The built `dist/` uses relative paths, so it works from any folder of a web server (for example XAMPP `htdocs`). It needs a web server: the head model cannot be loaded from a page opened as a local file.

The two pages are `index.html` (the trainer) and `iris.html` (pupil and lens, near and far).
## Performance

- **The trainer rebuilds the muscle meshes every frame.** That code avoids allocations:
  - trig tables for the cross-section;
  - normals computed straight from the grid;
  - colours rewritten only when they change.
- **The cornea is drawn in a single pass.** It is a reflective shell, so the scene is not rendered a second time for transmission.
- **Hidden views cost nothing.** A 3D view that is off screen (focus mode, full-screen mode, scrolled away) is neither updated nor drawn.
- **The pupil page redraws only on change.** Its 3D eye is drawn only when the camera, the pupil or the lens has changed. Its shapes are updated in place instead of being rebuilt.
- **Loading is split:**
  - three.js is a separate file that stays cached between releases;
  - the head model loaders are loaded only when needed;
  - the head model downloads together with the scripts;
  - the web font does not block the first render.
- **Loading screen.** It is inline in the page, so it shows at once, before any script. It shows the real download progress of the head model and stays until the scene is drawn, so a half-built page is never visible.

## Project layout

```
index.html            the trainer page
iris.html             the pupil and lens page
src/
  main.js             trainer entry: trainer, gaze model, scenes and interface
  iris.js             near / far page entry: controls and the frame loop
  core/               state and services (settings, translations, voice, exercise queue, eye optics)
  data/               muscles, exercise paths, exercises and routines
  locales/            interface and exercise texts (en, ru)
  three/              3D: scenes, eye rig, muscles, head model, the 3D eye of the near / far page
  iris/               near / far page: model, side section, small panels, canvas helpers
  ui/                 sidebar, muscle table, cards, HUD, full-screen mode
  styles/             CSS
public/
  models/facecap.glb  head model
  basis/              KTX2 texture transcoder
docs/                 pictures for this README
```

## Adding things

- **An exercise:**
  1. Add its path to `src/data/paths.js`.
  2. Add an entry to `src/data/exercises.js`.
  3. Add its texts to `src/locales/*.js` under `ex.<id>`.
- **A language:**
  1. Copy `src/locales/en.js` to `xx.js` and translate it.
  2. Register it in `src/core/i18n.js`.

## Head model

`public/models/facecap.glb` is the [Face Cap](https://www.bannaflak.com/face-cap) head by Bannaflak, shipped with the three.js examples, with 52 ARKit blendshapes. Check the model's terms of use with its author before publishing the app. If the model cannot be loaded, the app falls back to a procedural head (`src/three/Face.js`).

## License

The code of Eye Gym 3D is open-sourced software licensed under the [MIT license](https://opensource.org/licenses/MIT).
