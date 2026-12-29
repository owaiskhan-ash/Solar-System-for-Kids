# Solar photosphere source

- **File:** `nasa_svs_soho_mdi_continuum_3600x1800.jpg`
- **Source:** NASA/Goddard Space Flight Center Scientific Visualization Studio, visualization **3505**, *Solar Cycle 23: Minimum–Maximum–Minimum Synoptic Sequence*.
- **Instrument:** SOHO/MDI white-light continuum (NASA & ESA).
- **URL:** https://svs.gsfc.nasa.gov/3505/
- **Projection:** cylindrical-equidistant, suitable for reprojection on a sphere.
- **License/credit:** NASA/GSFC SVS; animator Tom Bridgman.

`scripts/build_solar_photosphere_4k.mjs` converts this master into the local 4096×2048 `src/assets/textures/sun.webp`. It removes broad background gradients using a local-background ratio while retaining real sunspot umbrae/penumbrae and facular plage. No latitude cloud bands are painted into the map.
