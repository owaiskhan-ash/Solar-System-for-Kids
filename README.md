# SOL · Interactive 4K Solar System

An interactive 3D solar system built on top of [`owaiskhan-ash/Solar-System-for-Kids`](https://github.com/owaiskhan-ash/Solar-System-for-Kids), keeping its original HUD, Josefin Sans typography and look, while adding:

- **First-person Surface / Cloud-top POV** for **all 23 modelled worlds** (8 planets, 5 dwarf planets, and 10 moons).
- **4 historic spacecraft** (*Voyager 1*, *Cassini–Huygens*, *Juno*, *New Horizons*) placed at real mission locations with 4K PBR materials.
- **True to scale** mode alongside the compressed sightseeing scale (`0.25×`–`6×` planet size).
- **ACES Filmic tone-mapping** on/off toggle in the settings cluster.

## Running from the downloaded zip

Everything needed is inside the zip — planet textures, spacecraft 4K textures, local fonts and licenses, source code, `package-lock.json` and a ready-to-open `dist/index.html`.

### Option 1 — Instant view (no install, no internet)
Open **`dist/index.html`** directly in a modern desktop browser (Chrome, Edge, Firefox, Safari).
It is a single self-contained file produced by `vite-plugin-singlefile`: textures and fonts are embedded inside it.

### Option 2 — Develop from source (recommended for changes)
Requires **Node.js 20+** and npm (included with Node).

```bash
npm ci          # installs exact locked versions from package-lock.json
npm run dev     # starts Vite dev server (prints a local http://localhost URL)
```

To rebuild the production file after editing:

```bash
npm run build   # writes dist/index.html (single self-contained file)
npm run preview # serves the production build locally
```

To type-check without emitting files:

```bash
npx tsc --noEmit
```

## Controls

| Action | Input |
| --- | --- |
| Orbit around focus | Left-drag |
| Zoom | Scroll wheel |
| Pan | Right-drag |
| Fly to a world / open details | Click the body, click its name in the left list, or click its **(i)** icon |
| Stand on a world / drift cloud tops | In its right-hand info card, click **Stand on …** (or **Drift over the cloud tops** on gas/ice giants) |
| Look around in POV | Left-drag or touch-drag; arrow keys / `W A S D` also pan; scroll or `−`/`+` buttons change FOV (`22°`–`92°`) |
| Reset POV view angle | `R` or the reset icon in telemetry |
| Leave POV | `Esc` or **Back to orbit** |
| Pause / resume time | `Space` or the play/pause button |
| Toggles | `O` (orbits), `L` (labels), `H` (hide/show left menu), `T` (True to scale), `Esc` (overview) |

## Scale modes

1. **Compressed sightseeing scale (default)**
   - Heliocentric distances follow a power-law compression (`65 × AU^0.584` scene units) so planets stay distinct.
   - Planet sizes use mild compression (`earthRadii^0.75`), multiplied by **Planet size** (`0.25×`–`6×`).
   - Moons orbit at compressed multiples of their parent's *rendered* radius so they never intersect planets enlarged with the slider.
   - **Probes** scale with **Planet size** too (`0.25×`, `0.5×`, `1×` … `6×`).

2. **True to scale (`True to scale` button or `T`)**
   - **One linear factor**: exactly `1000 scene units = 1 AU` (`149,597,870.7 km`, IAU exact AU).
   - Every planet/moon radius and every moon orbit uses real km converted by that same factor (Sun radius = `695,700 km`, IAU nominal solar radius).
   - `Planet size` locks to `1.00×` while active and restores your previous value on exit.
   - Spacecraft positions are exact on the AU/km scale. Real spacecraft are only **2.7–20 m** across — on this scale a true-size dish is ~`10⁻⁷` scene units — so probes are drawn as miniature proportional markers (~1.8% of visual `1×`) so they never dwarf planets while remaining visible and inspectable.

## Planet & Moon POV details

- Rendered as a local horizon stage with curved terrain (analytic normals, no center singularity) or cloud decks, plus a physically-motivated sky shader with sun disc, corona, twilight scattering, haze and stars.
- Landing sites are fixed in the body's **rotating body-fixed frame** (computed from its rotation period and obliquity). Sites on moons face their parent planet (or Charon from Pluto) so you see the parent hanging above the horizon at its real angular diameter.
- **Real celestial mechanics**: the Sun's direction and local apparent solar time come from the J2000 simulation clock (`src/lib/pov.ts`), in an exact right-handed East-Up-North frame. On moons the 3D planet/moons you see in the sky sit at their real ephemeris positions and apparent angular diameters (e.g. Jupiter ~20° from Io, Earth ~1.9° from the Moon, Mars ~42–49° from Phobos).
- **Saturn & Uranus** show their ring systems sweeping overhead from a mid-latitude overlook, including the planet's shadow on the rings.
- Gas & ice giants have no solid surface, so their POV drifts above their upper cloud deck — clearly labelled in the UI.

## Spacecraft placements & models

Reference epoch: **2026-12-27 00:00 TDB** from **NASA JPL Horizons** state vectors (with propagation from the simulation clock).

| Spacecraft | Where it is in the orrery | Notes |
| --- | --- | --- |
| **Voyager 1** | Interstellar space, **~172.8 AU** from the Sun (its actual ecliptic direction, ~35° north of the ecliptic) | Crossed the heliopause 25 Aug 2012; reached ~1 light-day from Earth 18 Nov 2026 |
| **New Horizons** | Outbound Kuiper Belt, **~66.4 AU** from the Sun (beyond Pluto's current ~35.7 AU) | Active; Pluto flyby 14 Jul 2015, Arrokoth flyby 1 Jan 2019 |
| **Juno** | Orbiting **Jupiter** in its measured orbital plane and ~32.7-day period from Horizons state vectors | Second extended mission (EM2) runs to September 2028 |
| **Cassini–Huygens** | Shown orbiting **Saturn** (representative science orbit, 450,000 km radius) | Its real mission ended **15 September 2017** — stated explicitly in its dossier and header |

Spacecraft dimensions in the models come from published NASA/JPL/ESA numbers (Voyager's 3.7 m dish and 13 m magnetometer boom; Cassini's 4 m HGA, 6.8 m height and 2.7 m Huygens; Juno's 3.5 m hex bus and three ~9 m × 2.7 m solar wings; New Horizons' 0.7 × 2.1 × 2.7 m triangular bus and 2.1 m dish). They are **procedurally built from published specs**, not official NASA CAD models.

## Data sources

- **JPL Horizons** (`ssd.jpl.nasa.gov/api/horizons.api`) and **Standish & Williams J2000** Keplerian elements (`ssd.jpl.nasa.gov/planets/approx_pos.html`) for orbital elements.
- **NASA Planetary Fact Sheets** (`nssdc.gsfc.nasa.gov/planetary/factsheet/`) and **JPL Physical Parameters** (`ssd.jpl.nasa.gov/planets/phys_par.html`) for volumetric mean radii, masses, rotation periods and obliquities.
- **Moon counts** (NASA Space Place, updated July 31, 2026; JPL Solar System Dynamics satellite list): Saturn **293**, Jupiter **115**, Uranus **29**, Neptune **16**, Mars **2**, Earth **1**. Only major moons (10 total) plus Phobos & Deimos are modelled in 3D — the info card shows `X of Y in 3D`.
- **Europa Clipper**: completed its Earth gravity assist on **3 December 2026** (~3,228 km altitude) and is due at Jupiter in **April 2030** (NASA Science mission blog).
- **Dragonfly**: planned to launch **July 2028** on Falcon Heavy and arrive at Titan in **late 2034** (NASA Science mission page).
- **Ring radii** (NASA NSSDCA Saturnian Rings Fact Sheet): Saturn A–F rings 74,000–140,000 km; Uranus epsilon ring ~51,000 km.

## Credits, licenses & self-hosted assets

All runtime assets are local inside `src/assets/` (and embedded in `dist/index.html`) so the project runs **offline**.

- **Planet & star textures**: derived from NASA public-domain imagery and Solar System Scope maps (**CC BY 4.0**, solarsystemscope.com), converted to WebP for bundle size. Several small moons use a representative Moon texture tinted per moon and labelled `Representative texture` in their info card.
- **Spacecraft PBR materials**: procedurally generated with `scripts/gen_probe_textures.py` (4096×4096 albedo maps, 1024×1024 normal maps, 1024×1024 packed ORM maps: R = ambient occlusion, G = roughness, B = metalness). To regenerate them, install Python 3 + Pillow + NumPy (`pip install pillow numpy`) and run `python scripts/gen_probe_textures.py`. Pass `--preview` to also write `scripts/probe_materials_preview.jpg` inside the project.
- **Fonts** (bundled in `src/assets/fonts/`, licensed under **SIL Open Font License 1.1** — license files included next to them):
  - *Josefin Sans* — the original HUD display font
  - *Inter* — body text
  - *JetBrains Mono* — telemetry & monospace labels

## Project structure

```text
index.html                  Entry HTML (fonts self-hosted via CSS, no external CDN)
package.json / package-lock.json
vite.config.ts              Vite + React + Tailwind 4 + single-file bundler
tsconfig.json
dist/index.html             Pre-built single-file production app (ready to open)
README.md / AUDIT.md        Documentation and audit report
scripts/gen_probe_textures.py  Reproducible generator for probe PBR textures
src/
  main.tsx, App.tsx, store.ts, index.css
  assets/textures/*.webp    Planet, Moon, Sun, ring & Milky Way maps
  assets/probes/*.webp      4K probe material sets
  assets/fonts/*            Local Josefin Sans, Inter, JetBrains Mono + OFL licenses
  data/bodies.ts            Planet/dwarf/moon data + derived consistent labels
  data/pov.ts               POV environments & CPU terrain height field (23 worlds)
  data/probes.ts            Spacecraft dossiers, specs, timelines and part notes
  lib/orbit.ts              Keplerian solver, visual vs True-to-scale unit math
  lib/pov.ts                ENU frame, ephemeris projection, local solar time
  lib/clock.ts              Simulation clock (J2000 epoch)
  components/               Scene, Body, Sun, Belt, Skybox, CameraRig, Effects, pov/, probes/, ui/
  shaders/                  Planet, atmosphere, ring, Sun and POV GLSL shaders
```
