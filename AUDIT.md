# App Audit Summary

This document records the audit findings and what was verified so the downloaded zip has a clean bill of health.

## 1. Physics & data contradictions found and fixed

| Finding | Fix |
| --- | --- |
| **Pluto & Charon rotated in opposite directions** (`pluto.rotationHours = -153.29`, Charon orbit period `+6.387` and Charon spin `+153.29`), even though they are mutually tidally locked and the info claimed "Pluto never rises, never sets". | Charon's orbit period set to `-6.387` days (same angular sense as Pluto's retrograde spin) and exact synchronous spin `rotationHours = period × 24` for all tidally locked moons. Verified by Three.js quaternion simulation that Pluto stays fixed in Charon's sky (drift < `2 × 10⁻¹¹` over 30 days). |
| **POV body orientation ignored moon orbit-plane tilt** — POV frame rotated moons about ecliptic Y rather than their rendered spin axis. | `bodyQuaternion` in `src/lib/pov.ts` now includes the parent's orbit-plane Z-tilt, matching `Body.tsx`'s exact parent group hierarchy. |
| **Uranus double-counted retrograde** (`tilt: 97.77°` + `rotationHours: -17.24`) so its spin came out prograde relative to its orbit. | `rotationHours` set to `+17.24` with `tilt: 97.77°`; finite-difference ω · L check confirms retrograde spin matching `"retrograde"` label. |
| **Eris had arbitrary `tilt: 78` causing negative ω · L while `day` omitted "(retrograde)"**. | Eris obliquity is not measured, so model tilt is aligned with its ~44° orbit (`tilt: 44`, prograde spin consistent with label). |
| **Locked-moon rounding mismatches** (Ganymede `7.15` vs `7.16` days, Io `locked` vs `tidally locked`). | `info.year` and `info.day` derive from the same formatted string; spin periods are exact multiples of orbital period. |
| **`info.distance` / `info.year` hand-written strings disagreed with `orbit.a` and `orbit.period`** (Makemake 45.4 vs 45.5 AU, 306 vs 309 yr, Eris 67.9 AU vs simulated 51 AU previously). | Orbit elements verified against JPL Horizons J2000 / current positions and `info.distance`/`info.year` computed directly from them, plus live `"Now from Sun"` row. |
| **Gravity vs mass/R mixing (equatorial vs mean radius)** | Kept NASA's standard equatorial surface-gravity figures (Jupiter 24.79, Saturn 10.44, etc.) and documented that `radiusKm` is volumetric mean radius; asteroid/moon/dwarf values checked with `GM/R²`. |
| **Moon counts outdated** (Saturn 146, Jupiter 95, Uranus 28, Mars moons missing from 3D). | Updated to NASA Space Place (July 31, 2026): 293 / 115 / 29 / 16, added **Phobos & Deimos** (real radii, shapes, altitudes and periods) and shown `X of Y in 3D` on partial moon lists. |
| **Mission status staleness** (Juno "extended mission to 2025", Voyager 1 "167 AU", New Horizons missing current distance, Europa Clipper pre-Dec-2026 fact, Dragonfly arrival phrasing). | Updated from NASA/JPL 2026 releases: Juno EM2 to Sep 2028; Voyager 1 ~172.8 AU (one-light-day milestone 18 Nov 2026); New Horizons ~66.4 AU; Europa Clipper completed its Earth flyby **3 Dec 2026** and reaches Jupiter April 2030; Dragonfly planned July 2028 launch / late 2034 arrival; Cassini placement at Saturn clearly labelled as its mission location with its real 2017 end date. |
| **Charon description said Pluto ~4° across** while actual Pluto angular diameter from Charon is ~7°. | Updated to `~7°` and verified by real distance & radius calculation. |
| **Sun rotated continuously when simulation was paused**, and POV cloud decks moved while paused. | Sun now spins from the simulation clock (`609.12 h` sidereal period); POV cloud shader time is driven by `clock.days` so `Pause` pauses clouds too (star twinkle stays real-time). |

## 2. Code & rendering checks

- `npx tsc --noEmit` passes under `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`.
- `npm audit` reports **0 vulnerabilities** (`vite` bumped from vulnerable `7.3.7` to patched `7.3.8`).
- `three-stdlib` (imported directly by `CameraRig.tsx`) added explicitly to `dependencies`, and `package-lock.json` regenerated in sync with `package.json` (`npm install --package-lock-only`).
- No runtime network fetches: Google Fonts CDN removed from `index.html` and replaced with bundled variable fonts (`Josefin Sans` 300–700, `Inter` 400–600, `JetBrains Mono` 400–500) with SIL OFL license files in `src/assets/fonts/`. Unused fonts (Instrument Serif, Manrope) removed.
- `scripts/gen_probe_textures.py` no longer writes to `/tmp` (writes `scripts/probe_materials_preview.jpg` inside the project only when `--preview` is passed).
- Accurate texture-dimension comments (`4096²` albedo, `1024²` normal, `1024²` ORM).
- `<Html>` labels never appear in POV and `enterPov` ignores invalid non-POV IDs, preventing black-screen traps.

## 3. Verification run on the zip contents

- Fresh extraction of the project zip (excluding `node_modules`) → `npm ci` → `npx tsc --noEmit` → `npm run build` all succeed.
- Extracted `dist/index.html` opened directly from disk (`file://`) with **browser set to offline** renders planets, textures, probes and fonts with **zero failed network requests**.
