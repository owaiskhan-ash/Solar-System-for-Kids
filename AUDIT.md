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

## 4. Deep Space Kerr Black Hole — Physics & Rendering Audit

| Check | Status / Fix |
| --- | --- |
| **Disk colour was an artistic ramp**, not a physical spectrum | Replaced with a true blackbody: Planck's law integrated against the CIE 1931 2° colour matching functions (Wyman, Sloan & Shirley 2013 multi-lobe Gaussian fit), uploaded as a 256×1 half-float log-spaced LUT and sampled in the shader. Validated against the CIE Planckian locus — worst chromaticity error **1.07 %** at 1000 K, **0.07 %** at the 6504 K D65 anchor. |
| **Disk had no radial temperature structure** | Implemented the Shakura–Sunyaev / Novikov–Thorne profile `T(r) = T_peak·[r⁻³(1−√(r_in/r)) / F_max]^¼` with the zero-torque inner boundary at the ISCO (peak at r = 49/36·r_in, `F_max = 3.4326×10⁻²`). Outer disk falls 11 500 K → 1 964 K between r = 2 and r = 32, producing the correct orange→blue-white gradient. |
| **Relativistic Doppler/beaming applied to brightness only, never to colour** | The observed colour now uses `T_obs = g·T_emitted`, where `g` is the combined gravitational-redshift + Doppler factor, so the approaching limb is genuinely blue-shifted and the receding limb deeply red. A dedicated **Redshift Map** view paints the disk by `g`. |
| **No jet** — a spinning 10⁸ M☉ hole must drive a Blandford–Znajek Poynting jet | Added a magnetically collimated jet: parabolic→conical funnel about the spin axis, frame-drag field-line twist, travelling shock knots, relative relativistic beaming (clamped), and 1/r² Poynting falloff. It is accumulated **along the same geodesics**, so the far side of the jet is gravitationally lensed into arcs around the shadow. Jet power is reported from `P_BZ ≈ κ·4π·Φ_BH²·Ω_H²·f(Ω_H)` → **5.07×10⁴³ erg/s (1.32×10¹⁰ L☉)**. |
| **Jet power monotonicity assumption was wrong** | The high-spin correction `f(Ω_H) = 1 + 1.38ω² − 9.2ω⁴` (Narayan et al. 2022) produces a genuine **rollover** near a = 1. The test now asserts the physically correct behaviour (monotone to a ≈ 0.98, then a modest < 40 % rollover) instead of a false monotonicity claim. |
| **Shadow semi-axis formula was wrong** (`√(a²+r_polar²)` → 1.45, absurd) | Derived the axisymmetric photon orbit properly: the radius solves `r³ − 3r² + a²r + a² = 0` with `b = √(2r(r²+a²)/(r−1))`. For a = 0 this reproduces the exact Schwarzschild `b = √27 M = 5.196`; for a = 0.999 it gives horizontal **4.538** and vertical **4.827** r_g — a slightly flattened, strongly D-shaped shadow shifted by −2.46 r_g. |
| **Blown-out white highlights** in the cinematic path | Rebuilt the cinematic disk on the *exact* bolometric intensity of the physical model (`g⁴·heat²·(f²+knots)·2.45`) so colour and brightness match between modes; the hot orbital bands are now accents rather than the dominant term. Higher-order (photon-ring) images keep the blackbody hue with a 35 % bleach. |
| **Galactic dust lane had a hard seam** at the `atan` wrap | Replaced the angle-space noise with seamless great-circle noise (`noise(cos θ·k, sin θ·k)`), and softened the band falloff. |
| **Tonemapping** | Replaced the Reinhard-ish curve with **ACES filmic** tone mapping, lateral **chromatic aberration**, multi-scale bloom, saturation lift and film grain — all on a linear decode of the HDR render target. (The anamorphic streak was later removed to keep the post pass light.) |
| **No scientific diagnostics** | Added a **Deflection Map** colouring the sky by the total angle each ray was bent through curved spacetime (‖n_final − n_initial‖), alongside the Redshift Map. |
| **Unverified shader** | Added `scripts/render-kerr-preview.mjs`, a faithful CPU port of the GLSL ray tracer that renders offline PNGs, and validated both shaders with a real GLSL parser (`@shaderfrog/glsl-parser`) — **both parse cleanly**. `scripts/check-kerr.mjs` now also asserts photon-ring geometry, the disk temperature profile, blackbody chromaticity and the jet-power law (**all 40+ assertions pass**). |

## 5. Deep Space — Lightweight Single-Path Render

| Change | Effect |
| --- | --- |
| Removed the cinematic/model branch, `uMapMode` diagnostics, layer masks and the 4/8-tap supersampling pass | One shading path, **one ray trace per pixel**. `rayShader` shrank **13 379 → 9 112 chars (−32 %)**, `finishShader` **2 175 → 1 495 chars (−31 %)**. |
| Three stellar depth layers → two; removed the wide lens-scatter loop and the 7-tap anamorphic streak | The finish pass now does one bloom pyramid + chromatic aberration only (**7 taps**). |
| Hardcoded "120 fps target" claim replaced with a **live measured FPS** readout | The control panel now reports the real, smoothed frame rate. |
| Defaults set to the requested reference values | Disk peak T **9 750 K**, Jet **1.00×**, Beaming **1.40×**, Disk extent **33 r_g**, Bloom **1.00×**, Exposure **0.55×**. **Anamorphic removed** (it was always 0). |
| Both shaders re-validated with `@shaderfrog/glsl-parser` | **Both parse cleanly.** Physics suite (`scripts/check-kerr.mjs`) and `npx tsc --noEmit` still pass; `npm run build` succeeds. |

## 6. Balanced Default & Memory Diet (no visual/functional changes)

| Change | Effect |
| --- | --- |
| Default quality `ultra` → **`balanced`** (`src/store.ts`) | App opens in Balanced graphics on every device: DPR `[1,1]` instead of `[1,2]` (4× fewer pixels), MSAA 0 instead of 4, GodRays 32 instead of 48 samples, bloom 5 instead of 7 levels, belts 2 500/3 000 instead of 6 000/8 000 instances, and `192×128` hyper-real geometry instead of `384×256` for Earth, Moon, Mars and the Sun. High/Ultra remain one click away in **Settings → Graphics**. |
| All 55 planet & spacecraft textures moved from `src/assets/` (base64-inlined by `vite-plugin-singlefile`) to **`public/textures/`**, referenced via `${import.meta.env.BASE_URL}textures/…` | Identical pixels, identical visuals — only the delivery changed. `dist/index.html` shrank **28.7 MB → 2.2 MB** (gzip 20.6 MB → 789 KB), removing ~26 MB of base64 strings from the initial parse and cutting the startup memory spike. Textures now load over HTTP exactly like the GLB models already did. |
| Generator scripts (`upgrade_earth_sun_4k.mjs`, `build_sun_photosphere.mjs`, `build_moon_textures.mjs`, `build_mars_4k.mjs`, `gen_spacecraft_4k.py`) repointed to `public/textures/` | Re-running any texture pipeline writes straight to the served location. |
| Verified in headless Chromium (`scripts/smoke-balanced.mjs`, `scripts/smoke-balanced2.mjs`) | **0 console/page errors, 0 failed requests**; the orrery, Earth focus and Mars focus all render; the Settings → Graphics tab shows **Balanced** active by default. |

## 7. Square-Corner HUD Design Pass

| Change | Effect |
| --- | --- |
| Every HUD card, pill, chip, button, tab, input, badge and 3D object label squared (`rounded-full/xl/lg/md/sm/rounded` → `rounded-none`) across `HUD.tsx`, `PovHUD.tsx`, the four 4K Labs (Earth/Mars/Moon/Sun), `Body.tsx`, `Sun.tsx`, `EarthHyper.tsx`, `MarsHyper.tsx`, `MoonHyper.tsx`, `ProbesInScene.tsx` | **57 lines across 12 components** now share one consistent sharp-cornered design language: Scale switch, Settings stack, navigator, search box, quality/preset tabs, time-flow presets, info cards, spacecraft chips, Lab layer pills, landmark buttons, POV controls, planet labels. |
| CSS-level chrome squared in `src/index.css` — Preferences buttons/switch (`.7rem`/`99px` → `0`), sandbox `.lab-label` (`99px` → `0`), range-slider **track** and scrollbar thumb (`999px` → `0`) | Settings → Preferences, the Orbit Lab labels and all sliders match the square cards. |
| **Genuine circles deliberately kept round** — colour/status dots (`h-1`…`h-3` with no padding), range-slider **thumb** knob (`50%`), the splash-screen orbit rings & sun, the DeepSpace blackbody swatch, and the 8 lens-flare ghost discs | These are shapes, not card corners; squaring them would break their meaning. The automated pass protected them via a fixed-size-dot heuristic and a post-audit confirmed only these remain. |
| Verified in headless Chromium (`scripts/smoke-square.mjs`) — computed `border-radius` audit of every visible element | **0 UI-chrome elements with rounded corners** (the only survivors are the 8 lens-flare light discs); **0 console/page errors**; screenshots of the orrery, Earth focus + Lab, and the Settings stack confirm the square look. `npx tsc --noEmit` and `npm run build` pass. |

## 8. Minimal HUD Card Polish

| Change | Effect |
| --- | --- |
| Added one shared `.hud-panel` treatment to 13 major cards: navigator, Settings, scale switch, time-flow bar, world/probe dossiers, POV telemetry/mobile sheet, all four 4K Labs, and the Deep Space dossier | A very subtle diagonal sheen, quiet inset top highlight, softer depth shadow, and slightly richer backdrop saturation. Existing dimensions, padding, typography, accent borders, square corners, and controls are untouched. |
| Added consistent `:focus-visible` outlines and quieter 4 px scrollbars with a hover state | Better keyboard accessibility and less visually heavy scrolling, without altering interaction or layout. |
| Verified in headless Chromium | Earth focus and Settings screenshots retain the minimal look; **0 console/page errors**; the square-corner audit remains clean. `npx tsc --noEmit` and `npm run build` pass. |
