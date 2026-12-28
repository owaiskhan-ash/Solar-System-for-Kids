# App Audit Summary

This document records every physics, data, asset, UI and security contradiction audited and resolved so the project and downloaded zip have a clean bill of health.

## 1. Planetary & POV Physics Verified

| Check | Status / Fix |
| --- | --- |
| **Kepler's 3rd Law across all 13 heliocentric worlds** (8 planets + 5 dwarf planets) | Verified `|P - 365.25636 · a^1.5| / P ≤ 0.07%` across all 13 bodies. |
| **23-world POV parity** | All 23 modelled bodies (8 planets, 5 dwarf planets, 10 moons) have matching entries in `src/data/pov.ts`. |
| **Pluto–Charon mutual tidal lock & Uranus retrograde spin** | Charon period `-6.387 d` and exact synchronous spins (`rotationHours = period × 24`); Uranus `+17.24 h` with `97.77°` axial tilt; Eris `44°` tilt consistent with prograde label. |
| **Moon counts (July 2026 NASA/JPL lists)** | Saturn 293, Jupiter 115, Uranus 29, Neptune 16, Mars 2 (Phobos & Deimos modelled), Earth 1. Partial lists display `X of Y in 3D`. |

## 2. Spacecraft, Telemetry & UI Contradictions Found & Fixed

| Contradiction Found | Fix Applied |
| --- | --- |
| **Missing `*.glb.gz` files broke `npm run build`** (`ProbeModels.tsx` imported `.glb.gz?url` while only `.glb` existed on disk). | Regenerated all 11 gzipped GLB companions alongside the `.glb` models in `src/assets/models/` and verified clean default-heap `npm run build`. |
| **`npm audit` reported 1 critical vulnerability (`vite@7.3.7`)** while `AUDIT.md` claimed 0 vulnerabilities (`7.3.8`). | Upgraded `vite` to `^7.3.8`; `npm audit` now reports **0 vulnerabilities**. |
| **Chandra's 3D orbit line drew TESS's 13.7-day orbit**, and Chandra sat at a fixed `1.3 R_Earth` circle (below Hubble & Fermi!). | Generalized HEO orbit rendering to use each craft's own Horizons table & true period (`Chandra = 2.646 d`, `TESS = 13.7 d`) with one shared `heoCompressedUnits()` curve so both craft stay locked onto their elliptical orbit lines. |
| **SOHO was typed as `l2`**, showing `"shadow-free L2 halo"` in telemetry and pointing anti-Sunward instead of at the Sun. | Added explicit `"l1"` orbit kind: SOHO's `+Z` solar instruments now point continuously at the Sun, its halo ring uses its 180-day period, and telemetry reads `"Continuous sunlight (Sun–Earth L1 halo)"`. |
| **L1/L2 heliocentric velocity formula printed `~0.1 km/s helio`** (JWST, Roman, SOHO). | Replaced broken formula with exact vector sum of Earth's finite-difference heliocentric velocity + spacecraft geocentric velocity (`~29.8–30.3 km/s`). |
| **WMAP velocity hardcoded to `0.00 km/s`** and fallback orbits violated Kepler's 3rd Law (`WMAP` `1.07 AU / 383 d`, `Spitzer` `1.036 AU / 380.5 d`, `Cassini` `450k km / 20 d`). | Computed exact finite-difference velocity for Keplerian fallbacks (`WMAP ~28.8 km/s`) and fixed periods to obey Kepler's 3rd Law (`WMAP 404.29 d`, `Spitzer 1.0142 AU / 373.07 d` from Horizons vis-viva, `Cassini 3.56 d` at `450,000 km` around Saturn). |
| **Earth-umbra eclipse lighting ignored Fermi, Chandra & TESS**. | `SharedSpacecraftRig` now applies `leoSunlightFactor` to every `"leo"` and `"heo"` spacecraft. |
| **Right info card (`lg:top-[76px]`) overlapped the standalone Scale switch & `Settings` button**. | Shifted right info panels to `lg:top-[118px]` for clean clearance below the top-right control cluster. |
| **Scale tooltip contradicted scale math** (`"1 unit = 1 km at 1000 units per AU"`). | Fixed to `"True to scale: 1000 scene units = 1 AU (149.6M km), exact 1:1 radii & orbits"`. |
| **Hardcoded object counts drifted across HUD, README & comments** (`28` vs `35` vs `39`, duplicate README spacecraft tables, deleted `gen_probe_textures.py` cited in `AUDIT.md`). | Search placeholder & header now read dynamically (`allSearchItems.length = 39` across 1 Star + 8 Planets + 10 Moons + 5 Dwarf Planets + 11 Telescopes & ISS + 4 Probes); `README.md`, `AUDIT.md` and `index.html` unified. |
| **Dossier fact contradictions in `src/data/probes.ts`**: Chandra launch mass (`12,930 kg` vs `12,930 lb = 5,865 kg`), wrong NORAD ID (`25632` vs `25867` / Horizons `-151`), `"circularizes"` elliptical orbit, `"leo"` keyword; Hubble & Fermi stale altitudes (`540`/`550 km` vs live ~475/495 km); Fermi `"safe-hold"` vs active science; ISS `"109 m truss"` vs `94 m truss / 109 m overall`; WMAP 7-yr date (`2008` vs `Jan 2010`) & PI credit; TESS timeline order; Roman `300 MP` vs `288 MP` & `10` vs `10.9 kg`; runtime 1K vs 4K normal/ORM notes. | Every single dossier fact, dimension, launch mass, orbital source, date and runtime texture note audited and corrected. |

## 3. Code, Build & Visual Verification

- `npx tsc --noEmit` passes cleanly with strict TypeScript checks.
- `npm audit` reports **0 vulnerabilities**.
- `npm run build` produces a single self-contained offline `dist/index.html` (zero external network fetches).
- Verified live in headless Chromium WebGL across all 6 collapsible side HUD dropdowns (**Sun**, **Planets**, **Moons**, **Dwarf Planets**, **Telescopes & ISS**, **Probes**), instant search across all 39 objects, standalone **Sightseeing / 1:1 True scale** switching, and corrected live telemetry on Chandra, SOHO, JWST, WMAP, Voyager 1, Cassini, Juno and New Horizons with **0 console/page errors**.
