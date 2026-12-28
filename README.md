# SOL · Interactive 4K Solar System · ISS, Hubble, JWST & Kepler

An interactive 3D solar system built on top of [owaiskhan-ash/Solar-System-for-Kids](https://github.com/owaiskhan-ash/Solar-System-for-Kids), preserving its original HUD, Josefin Sans typography, 23-world surface POV, and Moon Lab while adding:

- **11 hyper-realistic spacecraft & space telescopes** with official NASA 3D geometry, **4096×4096 albedo maps** (1024×1024 normal/ORM at runtime; 4096×4096 masters in `assets_4k_master/`), custom GLSL physical shaders, exact real-world dimensions, and real-time SGP4 / JPL Horizons orbital mechanics:
  **ISS, Hubble, James Webb, Kepler, Chandra, Spitzer, Fermi, Roman, SOHO, TESS, WMAP**.
- **Top-of-list visibility & Instant Omni-Search (`/` or `⌘K`)** in the left navigator across all 28 objects (4 telescopes/ISS, Sun, 8 planets, 5 dwarf planets, and 10 moons).
- **First-person Surface / Cloud-top POV** for **all 23 modelled worlds** (8 planets, 5 dwarf planets, and 10 moons).
- **True to scale** mode (`1000 units = 1 AU`) alongside compressed sightseeing scale (`0.25×`–`6×`), with float64-rebased spacecraft coordinates for zero `float32` jitter even at 416 km Low Earth Orbit.
- **ACES Filmic tone-mapping** toggle and live orbital eclipse / Earthshine lighting.

## Running from the downloaded zip

Everything needed is inside the zip — planet textures, 4K spacecraft PBR textures (`src/assets/spacecraft/` + full 4K masters in `assets_4k_master/`), NASA GLB models (`src/assets/models/`), local fonts & licenses, source code, generator scripts, `package-lock.json`, and a ready-to-open `dist/index.html`.

### Option 1 — Instant view (no install, no internet)

Open **`dist/index.html`** directly in a modern desktop browser (Chrome, Edge, Firefox, Safari). Produced by `vite-plugin-singlefile`, all models, 4K textures, ephemerides, and fonts are embedded inside it.

### Option 2 — Develop from source

Requires **Node.js 20+** and npm:

```bash
npm ci          # installs locked versions from package-lock.json
npm run dev     # starts Vite dev server
npm run build   # writes self-contained dist/index.html
npx tsc --noEmit
```

## Spacecraft & Space Telescopes

| Spacecraft | Dimensions (1:1) | Orbital Location & Ephemeris | Materials & Shaders |
| --- | --- | --- | --- |
| **ISS** (*International Space Station*) | `109.0 m × 72.85 m × 20 m` · `419,725 kg` | Low Earth Orbit (`~416 km`, `51.63°` inc., `92.9 min`), NORAD `25544` SGP4 + nadir-locked LVLH attitude (Cupola facing Earth) | NASA JSC/IGOAL geometry, 4K quilted beta-cloth MLI, dual-tone SAW silicon + iROSA clearcoat PV shaders |
| **Hubble Space Telescope** | `13.2 m × 4.2 m Ø` (`12.6 m` SA-III span) · `12,246 kg` | Low Earth Orbit (`~480–540 km`, `28.47°` inc., `~94.5 min`), NORAD `20580` SGP4 + Sun-tracking SA-III roll | NASA HST geometry + 2.4 m MgF₂/Al primary mirror, aluminized Teflon shroud, 4K GaAs solar cells |
| **James Webb Space Telescope** | `21.197 m × 14.162 m` sunshield · `6.5 m` mirror · `6,200 kg` | Sun–Earth **L2** halo orbit (`~1.5–1.7M km` anti-Sunward, `~168-day` loop), JPL Horizons `-170` + sunshield locked to Sun | GSFC 18-segment hexagonal 24k gold-beryllium mirror GLSL shader + 5-layer iridescent doped-Si/Al 4K Kapton sunshield |
| **Kepler Space Telescope** | `4.7 m × 2.7 m Ø` · `1,052.4 kg` | Earth-trailing heliocentric orbit (`a = 1.0133 AU`, `372.57-day` period), JPL Horizons `-227` + Cygnus–Lyra pointing | NASA Kepler Mission geometry (Dana Berry), 4K crinkled amber-gold Kapton MLI, AR-coated 0.95 m Schmidt corrector lens |

## Spacecraft & Space Telescopes (11)

| Spacecraft | Dimensions (1:1) | Real location (ephemeris) |
| --- | --- | --- |
| **ISS** | 109.0 × 72.85 × 20 m · 419,725 kg | LEO ~416 km, 51.63° · SGP4 NORAD 25544 |
| **Hubble** | 13.2 × 4.2 m (12.6 m span) · 12,246 kg | LEO ~480–540 km, 28.47° · SGP4 NORAD 20580 |
| **James Webb** | 21.197 × 14.162 m sunshield, 6.5 m mirror · 6,200 kg | Sun–Earth L2 halo ~1.5–1.7M km · Horizons -170 |
| **Kepler** | 4.7 × 2.7 m · 1,052 kg | Earth-trailing heliocentric 1.0133 AU, 372.57 d · Horizons -227 |
| **Chandra** | 13.8 × 19.5 m deployed · 4,800 kg · 1.2 m HRMA | HEO 10,000 × 140,161 km, 28.5°, 63.5 h · Horizons -151 |
| **Spitzer** | 4.5 × 2.1 m · 861 kg · 0.85 m Be mirror | Earth-trailing heliocentric ~1.04 AU (retired 2020) · Horizons -79 |
| **Fermi** | 2.9 m tall, 15 m solar span · 4,303 kg | LEO ~550 km, 25.6° · SGP4 NORAD 33053 |
| **Roman** | 12.7 × 4.4 m deployed · 2.4 m mirror · ~8,000 kg dry | Sun–Earth L2 quasi-halo (launched 30 Aug 2026) · Horizons -211 |
| **SOHO** | 4.3 × 2.7 × 3.65 m (9.5 m span) · 1,850 kg | Sun–Earth L1 halo ~1.5M km sunward · Horizons -21 |
| **TESS** | 3.9 × 1.2 × 1.5 m · 362 kg | 13.7-day 2:1 lunar-resonant HEO 108k × 376k km · Horizons -95 |
| **WMAP** | 3.8 × 5.0 m · 840 kg | Heliocentric graveyard ~1.07 AU (retired 2010) · Horizons -165 + analytic |

All models are official **NASA 3D Resources** GLBs (public domain), rebuilt to 1 unit = 1 metre with area-filtered CAD cleanup, welded and quantized (`KHR_mesh_quantization`, gzip-compressed at rest, decoded in-memory with fflate). Surfaces use the shared 4K PBR sets (`solar4k`, `kapton4k`, `foil4k`, `mli4k`) plus role-mapped `MeshPhysicalMaterial`s (iridescent thin-film sunshields, clearcoat mirrors, AR-coated lenses, chrome) and custom GLSL `onBeforeCompile` shaders for JWST's 18 gold hexagonal segments.

## Controls

| Action | Input |
| --- | --- |
| Search any telescope, planet or moon | Click search bar or press **`/`** / **`⌘K`** (`Ctrl+K`), `↑`/`↓` + `Enter` |
| Orbit / Zoom / Pan | Left-drag / Scroll wheel / Right-drag |
| Fly to a telescope or world | Click in left **Telescopes & ISS** list, search results, or 3D scene |
| Stand on a world / drift cloud tops | Click **Stand on …** in a world's right-hand info card |
| Pause / resume time | `Space` or play/pause button |
| Scale, planet size, display toggles, quality | **Settings** button (top right); `Esc` closes it |
| Shortcuts | `O` (orbits), `L` (labels), `H` (hide/show left menu), `T` (True to scale), `Esc` (overview) |

## Credits & Licenses

- **Spacecraft 3D geometry**: Derived from official public-domain **NASA 3D Resources** models (NASA JSC/IGOAL for ISS, NASA GSFC for JWST, NASA/DigitalSpace for Hubble, NASA Kepler Mission / Dana Berry for Kepler).
- **Spacecraft 4K PBR maps**: Deterministically generated via `scripts/gen_spacecraft_4k.py` (`4096×4096` albedo, tangent-space normal, and packed ORM maps).
- **Orbital ephemerides**: **NASA JPL Horizons** (`-170`, `-227`), **CelesTrak NORAD TLEs** (`25544`, `20580` via `satellite.js` SGP4), and **Standish & Williams J2000** planetary elements.
- **Planet & star textures**: NASA public-domain imagery and Solar System Scope (**CC BY 4.0**).
- **Fonts**: Bundled locally in `src/assets/fonts/` under **SIL Open Font License 1.1** (*Josefin Sans*, *Inter*, *JetBrains Mono*).
