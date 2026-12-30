# SOL · Interactive 4K Solar System · Telescopes, ISS & Probes

An interactive 3D solar system built on top of [owaiskhan-ash/Solar-System-for-Kids](https://github.com/owaiskhan-ash/Solar-System-for-Kids), preserving its Josefin Sans HUD aesthetic, hyper-real Moon shading, and 23-world surface POV while adding:

- **11 Space Telescopes & ISS** (**ISS**, **Hubble**, **James Webb**, **Kepler**, **Chandra**, **Spitzer**, **Fermi**, **Nancy Grace Roman**, **SOHO**, **TESS**, **WMAP**) using official NASA 3D Resources GLB models, **4096×4096 albedo maps** (1024×1024 normal/ORM at runtime; full 4096×4096 masters in `assets_4k_master/`), custom GLSL physical shaders, exact 1:1 dimensions, and real-time SGP4 / JPL Horizons orbital mechanics.
- **4 Historic Deep-Space Probes** (**Voyager 1**, **Cassini–Huygens**, **Juno**, **New Horizons**) placed at real JPL Horizons mission locations using procedural 4K PBR models sharing the same zero-clone GPU texture kit.
- **Collapsible Side HUD Dropdowns + Instant Omni-Search (`/` or `⌘K`)** organized into **Sun**, **Planets (8)**, **Moons (10)**, **Dwarf Planets (5)**, **Telescopes & ISS (11)**, and **Probes (4)** — 39 searchable objects total.
- **Standalone Scale Switch (`Sightseeing` vs `1:1 True scale`)** above a collapsible **Settings** menu (`Planet size`, display toggles, and quality).
- **First-person Surface / Cloud-top POV** for **all 23 modelled worlds** (8 planets, 5 dwarf planets, and 10 moons).
- **Orbit Lab** — enable Sandbox mode in Settings. Add planets, edit mass and speed, or use Undo and Reset. A dashed line previews up to 180 days. This separate, planar system starts with circular approximations and a closer Jupiter. Contact uses exaggerated display radii. Bodies merge conserving mass and momentum. Leaving clears the lab. Text size is saved locally.
- **"1:1 True scale" pitch popup** — a floating tooltip that introduces the true-scale mode; it dismisses **only** by pressing the True-scale switch (or its in-popup CTA), never via Esc or clicking away.

## Running from the downloaded zip

Everything needed is inside the zip — planet textures and 4K spacecraft PBR textures in `public/textures/` (full 4K masters in `assets_4k_master/`), NASA GLB models in `public/models/`, local fonts & licenses, source code, generator scripts, `package-lock.json`, and a ready-to-open `dist/index.html`.

### Option 1 — Instant view (no install, no internet)

Serve the **`dist/`** folder over HTTP (e.g. `npx vite preview` or any static server) and open it in a modern desktop browser (Chrome, Edge, Firefox, Safari). The app shell (`dist/index.html`, ~2.2 MB) is a single self-contained file; the 4K textures (`dist/textures/`) and NASA GLB models (`dist/models/`) are served as separate files — the same pattern the spacecraft models already used — so the page parses and starts with far less memory on any device.

### Option 2 — Develop from source

Requires **Node.js 20+** and npm:

```bash
npm ci          # installs locked versions from package-lock.json
npm run dev     # starts Vite dev server
npm run build   # writes dist/index.html + dist/textures/ + dist/models/
npx tsc --noEmit
```

Optional headless smoke test (verifies the True-scale popup lifecycle and sandbox controls in a real browser):

```bash
npx vite preview --port 4173 --host 127.0.0.1 &
node scripts/smoke.mjs   # requires: npx playwright install chromium-headless-shell
```

## Telescopes & ISS (11)

| Spacecraft | Dimensions (1:1) | Real location & ephemeris |
| --- | --- | --- |
| **ISS** | 109.0 m overall (94 m truss) × 72.85 m solar × ~20 m · 419,725 kg | LEO ~416 km, 51.63° · SGP4 NORAD 25544 (nadir-locked LVLH) |
| **Hubble** | 13.2 × 4.2 m Ø (12.6 m SA-III span) · 12,246 kg | LEO ~470–485 km (2026), 28.47° · SGP4 NORAD 20580 |
| **James Webb** | 21.197 × 14.162 m sunshield, 6.5 m 18-seg mirror · 6,200 kg | Sun–Earth **L2** halo ~1.5–1.7M km · JPL Horizons `-170` |
| **Kepler** | 4.7 × 2.7 m Ø · 1,052.4 kg · 0.95 m Schmidt / 1.4 m mirror | Earth-trailing heliocentric `a = 1.0133 AU`, `372.57 d` · Horizons `-227` |
| **Chandra** | 13.8 × 19.5 m deployed · 4,800 kg dry (5,865 kg launch) · 1.2 m HRMA | HEO `10,000 × 140,000 km`, 63.5 h · JPL Horizons `-151` (NORAD 25867) |
| **Spitzer** | 4.5 × 2.1 m Ø · 861 kg · 0.85 m Be mirror (retired 2020) | Earth-trailing heliocentric `a ≈ 1.014 AU`, `373.1 d` · Horizons `-79` |
| **Fermi** | 2.9 m tall, 15 m solar span · 4,303 kg | LEO ~490–530 km (2026), 25.58° · SGP4 NORAD 33053 |
| **Roman** | 12.7 × 4.4 m deployed · 2.4 m mirror · ~8,000 kg dry | Sun–Earth **L2** quasi-halo (launched 30 Aug 2026) · Horizons `-211` |
| **SOHO** | 4.3 × 3.65 × 2.7 m (9.5 m span) · 1,850 kg | Sun–Earth **L1** halo ~1.5M km sunward (Sun-facing) · Horizons `-21` |
| **TESS** | 3.9 × 1.2 × 1.5 m · 362 kg · 4 wide-field cameras | 13.7-day 2:1 lunar-resonant HEO `108k × 376k km` · Horizons `-95` |
| **WMAP** | 3.8 × 5.0 m · 840 kg (retired 2010) | Heliocentric graveyard `a = 1.07 AU`, `404.3 d` (analytic post-2010) |

## Deep-Space Probes (4)

| Probe | Dimensions (1:1) | Location & ephemeris (ref. epoch 2026-12-27 TDB) |
| --- | --- | --- |
| **Voyager 1** | 3.7 m HGA · 13 m magnetometer boom · 815 kg | Interstellar space, **~172.8 AU** from Sun (`~16.9 km/s`), ~35° N of ecliptic |
| **Cassini–Huygens** | 6.8 m tall · 4 m HGA · 10.5 m boom · 2.7 m Huygens | Historic Saturn science orbit (`450,000 km`, `3.56 d` Keplerian; real mission ended 15 Sep 2017) |
| **Juno** | 20.0 m solar span · 3.5 m hex bus · 3,625 kg | Polar Jupiter orbit (`a = 2.95M km`, `32.68 d` vis-viva period; EM2 to Sep 2028) |
| **New Horizons** | 0.7 × 2.1 × 2.7 m triangular bus · 2.1 m HGA · 478 kg | Outbound Kuiper Belt, **~66.4 AU** from Sun (`~13.5 km/s`) |

## Controls

| Action | Input |
| --- | --- |
| Search any of the 39 objects | Click search bar or press **`/`** / **`⌘K`** (`Ctrl+K`), `↑`/`↓` + `Enter` |
| Browse by category | Click **Sun**, **Planets**, **Moons**, **Dwarf Planets**, **Telescopes & ISS**, or **Probes** dropdowns in the left HUD |
| Switch scale (`Sightseeing` ↔ `1:1 True scale`) | Top-right segmented toggle or **`T`** |
| Planet size, display toggles & quality | **Settings** button (top right); `Esc` closes it without leaving focus |
| Orbit / Zoom / Pan | Left-drag / Scroll wheel / Right-drag |
| Stand on a world / drift cloud tops | Click **Stand on …** in a world's right-hand info card |
| Pause / resume time | `Space` or play/pause button |
| Shortcuts | `O` (orbits), `L` (labels), `H` (hide/show left menu), `T` (1:1 scale), `Esc` (close Settings / overview) |

## Credits & Licenses

- **Telescope & ISS 3D geometry**: Derived from official public-domain **NASA 3D Resources** GLBs, rebuilt to 1 unit = 1 metre via `scripts/build_spacecraft_glbs.mjs` and `scripts/build_telescope_glbs.mjs`.
- **Deep-space probe geometry**: Procedurally built from NASA/JPL/ESA/JHUAPL published dimensions.
- **Spacecraft PBR textures**: Deterministically generated via `scripts/gen_spacecraft_4k.py` (`4096×4096` albedo + `1024×1024` normal/ORM at runtime; full `4096×4096` masters in `assets_4k_master/`).
- **Orbital ephemerides**: **NASA JPL Horizons** (`-170`, `-227`, `-151`, `-79`, `-211`, `-21`, `-95`, plus Voyager 1, Juno & New Horizons 2026-12-27 state vectors), **CelesTrak NORAD TLEs** (`25544`, `20580`, `33053` via `satellite.js` SGP4), and **Standish & Williams J2000** planetary elements.
- **Planet & star textures**: NASA public-domain imagery and Solar System Scope (**CC BY 4.0**).
- **Fonts**: Bundled locally in `src/assets/fonts/` under **SIL Open Font License 1.1** (*Josefin Sans*, *Inter*, *JetBrains Mono*).

---

## Deep Space · Kerr Black Hole (grand edition)

The **Deep Space** scene (search `black hole`, or the `◎ Black hole` entry in the navigator) is a
relativistic ray-traced Kerr black hole with a **10⁸ M☉** hole at spin **a\* = 0.999**, now built with
real astrophysics instead of an artistic colour ramp.

* **True blackbody disk** — Planck's law × CIE 1931 colour matching functions (Wyman, Sloan & Shirley
  2013), sampled from a 256×1 log-spaced GPU LUT. The disk follows the Shakura–Sunyaev /
  Novikov–Thorne temperature profile `T(r) ∝ [r⁻³(1−√(r_in/r))]^¼` with the inner edge at the ISCO.
* **Relativistic colour shift** — the observed colour is `T_obs = g·T_emitted`, so the approaching limb
  is blue-shifted and the receding limb deeply red. Brightness scales as `g⁴`.
* **Blandford–Znajek jet** — a magnetically collimated Poynting-flux funnel along the spin axis with
  field-line twist, shock knots and relativistic beaming, lensed by the same geodesics so it wraps
  around the shadow. `P_BZ ≈ 5.07×10⁴³ erg/s (1.32×10¹⁰ L☉)` for a magnetically arrested disk.
* **Single fast path** — one shading branch, one ray trace per pixel (no supersampling, no map modes, no layer masks), two stellar depth layers and a slim post pass for a light, smooth render.
  Doppler/gravitational factor `g`) and **Deflection Map** (sky coloured by total light bending).
* **Live physics dossier** — mass, spin, horizon, ISCO, photon-orbit impact parameters, shadow
  semi-axes in AU, ISCO orbital period, disk temperatures with their real blackbody swatches, and the
  Blandford–Znajek jet power.
* **Cinematic post** — ACES filmic tone mapping, chromatic aberration, multi-scale bloom, film grain;
  a galactic dust lane and two stellar depth layers in the sky. A live measured FPS readout sits in the
  control panel.

Offline verification: `node scripts/check-kerr.mjs` (physics assertions) and
`node scripts/render-kerr-preview.mjs out.png [model|cinematic|redshift|deflection] [jet] [W] [H]`
(CPU port of the shader that renders a PNG for inspection).

---

## Graphics on startup

Desktop browsers with a mouse or trackpad start in **Ultra** on each page load, even in narrow windows.
Phones, tablets and touch-only devices start in **Balanced**. You can change quality for the current
session in **Settings → Graphics**. The reduced-graphics recovery button still selects Balanced.

Balanced uses DPR `[1, 1]`, no MSAA, 32-sample GodRays, 5-level bloom,
2 500/3 000 asteroid-belt instances, and `192×128` hyper-real sphere geometry (Earth, Moon, Mars, Sun).

To keep memory low **without changing any visuals or features**, all 55 planet/spacecraft textures
(~24 MB) are served from `public/textures/` instead of being base64-inlined into the JS bundle by
`vite-plugin-singlefile` (the same delivery pattern the GLB models already used). Result:
`dist/index.html` shrank from **28.7 MB → 2.2 MB** (gzip 20.6 MB → 789 KB), which cuts the initial
HTML parse memory and the startup spike dramatically on phones and low-RAM devices.

### Texture streaming and recovery

Use `npm run dev` or `npm run build` so Sharp generates 512, 1024 and 2048 pixel WebP variants before Vite starts. Deploy the whole dist directory. The original maps are used for close views in High and Ultra. Balanced limits focused planets to 2K. Devices reporting 4 GB of memory or less use up to 1K and disable canvas multisampling.

Run `node scripts/check-stream.mjs` after building (Node 22.18+). It verifies the generated images and simulates interrupted requests. To test recovery in a browser, block a focused planet's high-resolution map, confirm its preview remains, unblock and select Retry. Use WEBGL_lose_context on the canvas to check the reduced-graphics restart.

### Spacetime gravity grid

Press **G** in orbit or open **Settings → View → Spacetime gravity grid**. Orbit motion is unchanged.
The overview projects the Sun and eight planets onto the ecliptic. Zooming to within 32 displayed radii
of a selected planet, Sun or Moon switches to an isolated, normalized well. This is a teaching analogy.
The mesh uses softened inverse-distance profiles with logarithmically compressed gravitational parameters,
exaggerated depth and display-dependent widths. It is not a general-relativistic metric or a quantitative
potential map. In particular, compare shapes rather than absolute depths between close-ups.

- [NASA Space Place — gravity illustration](https://spaceplace.nasa.gov/what-is-gravity/en/)
- [JPL — approximate planetary gravitational parameters](https://ssd.jpl.nasa.gov/astro_par.html)

### Light travel

In Explore, choose **Light travel**. The camera tracks a marker from the solar photosphere past Earth to 5.2 AU, approximately Jupiter's orbital distance. This does not predict a Jupiter encounter. Scrub, pause, jump to the Earth flyby, or run at 1× to 600×. Exit restores the simulation clock and previous display settings.

The model uses vacuum light speed 299,792.458 km/s ([BIPM SI definition](https://www.bipm.org/en/measurement-units/si-base-units)), 149,597,870.7 km per AU (IAU 2012 B2) and a nominal solar radius of 695,700 km (IAU 2015 B3). It solves for the moving Earth's orbital radius using the app's Keplerian orbit. Flight time is (radius − solar radius) / c. This is a radial light-time estimate without relativistic corrections. The external tracking camera, exaggerated lateral clearance, speed streaks and compressed distances are visual aids. Run `node scripts/check-photon.mjs` to check timing and playback.
