/**
 * Spacecraft & Space Telescopes dossier data.
 *
 * Includes ONLY the four requested spacecraft:
 *   1. International Space Station (ISS)
 *   2. Hubble Space Telescope (HST)
 *   3. James Webb Space Telescope (JWST)
 *   4. Kepler Space Telescope
 *
 * Dimensions, masses, optical parameters, orbital regimes and mission milestones
 * are sourced from NASA, ESA, CSA, STScI and JPL Horizons official fact sheets.
 */

export type ProbeId =
  | "iss" | "hubble" | "jwst" | "kepler"
  | "chandra" | "spitzer" | "fermi" | "roman" | "soho" | "tess" | "wmap";

export interface ProbeSpec {
  label: string;
  value: string;
}

export interface ProbePart {
  id: string;
  label: string;
  kicker: string;
  highlight: string;
  detail: string;
  /** Position in the model's local space, metres. */
  pos: [number, number, number];
}

export interface ProbeFrame {
  /** Bounding radius (metres) of the 1:1 metre-scale GLB model. */
  radius: number;
  /** Focus point in model-space metres. */
  focus: [number, number, number];
  /** Default camera direction from focus. */
  dir: [number, number, number];
}

export interface ProbeEvent {
  date: string;
  text: string;
}

export interface ProbeData {
  id: ProbeId;
  index: string;
  name: string;
  shortName: string;
  /** Compact orbital badge shown in the left navigator & search results. */
  orbitBadge: string;
  /** Real end-to-end physical span in metres (used for 1:1 scale comparisons). */
  spanMeters: number;
  /** Real dimensions summary string. */
  dimensionsLabel: string;
  /** Search aliases & keywords for instant omni-search. */
  keywords: string[];
  epithet: string;
  agency: string;
  launched: string;
  status: string;
  accent: string;
  /** Parent body id if orbiting near Earth ("earth"), or null for heliocentric. */
  nearBody: "earth" | null;
  tagline: string;
  intro: string;
  specs: ProbeSpec[];
  parts: ProbePart[];
  timeline: ProbeEvent[];
  portrait: ProbeFrame;
  full: ProbeFrame;
  materialNote: string;
  imageNote: string;
}

export const PROBES: ProbeData[] = [
  /* ------------------------------------------------------------------ */
  /* 01 · INTERNATIONAL SPACE STATION                                   */
  /* ------------------------------------------------------------------ */
  {
    id: "iss",
    index: "01",
    name: "International Space Station",
    shortName: "ISS",
    orbitBadge: "LEO · 416 km",
    spanMeters: 109.0,
    dimensionsLabel: "109.0 m × 72.8 m × 20.0 m",
    keywords: [
      "iss",
      "international space station",
      "zarya",
      "zvezda",
      "destiny",
      "columbus",
      "kibo",
      "cupola",
      "iroza",
      "irosa",
      "space station",
      "orbital laboratory",
      "leo",
      "low earth orbit",
      "25544",
    ],
    epithet: "Humanity's permanent orbital outpost in Low Earth Orbit",
    agency: "NASA · Roscosmos · ESA · JAXA · CSA",
    launched: "20 November 1998 (Zarya FGB) · Assembled in orbit",
    status: "Active crewed laboratory · Continuously inhabited since 2 Nov 2000 · ~416 km LEO at 51.6° inclination",
    accent: "#67d4ff",
    nearBody: "earth",
    tagline:
      "A 109-metre integrated truss, eight 35-metre solar array wings augmented by roll-out iROSA blankets, and sixteen pressurized modules racing around Earth every 92.9 minutes.",
    intro:
      "The largest spacecraft ever constructed, assembled across more than 40 spaceflights by five partner agencies. Flying at 7.66 km/s in a 51.63° Low Earth Orbit, the station maintains a nadir-locked Local Vertical Local Horizontal (LVLH) attitude so its seven-window Cupola bay faces continuously down toward Earth.",
    specs: [
      { label: "Dimensions", value: "109.0 m truss span × 72.85 m solar span × ~20 m height" },
      { label: "Mass", value: "≈ 419,725 kg (925,335 lb, excluding visiting vehicles)" },
      { label: "Pressurized volume", value: "≈ 1,005 m³ total · 388 m³ habitable · 7 permanent crew" },
      { label: "Orbit (NORAD 25544)", value: "413 × 422 km LEO · 51.63° inclination · 92.9 min period" },
      { label: "Orbital velocity", value: "7.66 km/s (27,580 km/h · ~15.5 orbits/day)" },
      { label: "Solar power", value: "8 × SAW wings (262,400 Si cells) + iROSA roll-out arrays · up to 215+ kW" },
      { label: "Attitude control", value: "4 × Control Moment Gyroscopes (6,600 rpm) + Zvezda/Progress thrusters" },
    ],
    parts: [
      {
        id: "truss",
        label: "Integrated Truss Structure (P6–S6)",
        kicker: "Backbone",
        highlight: "94 m aluminum-truss spine carrying power, cooling & Mobile Servicing System rails",
        detail:
          "Eleven truss segments span port (P1, P3/P4, P5, P6) to starboard (S0, S1, S3/S4, S5, S6), supporting the Solar Alpha Rotary Joints (SARJ) that track the Sun every 93-minute orbit.",
        pos: [0, 0.8, 0],
      },
      {
        id: "saw",
        label: "Solar Array Wings (SAW) & iROSA Overlays",
        kicker: "Photovoltaics",
        highlight: "8 × 35 m × 11.7 m silicon blankets + Boeing/DSS Roll-Out Solar Arrays",
        detail:
          "Four pairs of dual-blanket legacy wings carry 262,400 8 cm silicon cells with copper-gold Kapton backing, overlaid by high-efficiency XTJ Prime GaAs iROSA roll-out wings.",
        pos: [-38, 1.5, -18],
      },
      {
        id: "usos",
        label: "Destiny, Harmony, Tranquility, Columbus & Kibo",
        kicker: "US Orbital Segment",
        highlight: "International research laboratories & JEM Exposed Facility",
        detail:
          "NASA's Destiny lab joins Harmony (Node 2), ESA's Columbus lab, JAXA's Kibo (JEM-PM with its airlock and external payload porch), Tranquility (Node 3), Bishop Airlock and BEAM.",
        pos: [0, -4.8, 10],
      },
      {
        id: "cupola",
        label: "Cupola Nadir Observatory",
        kicker: "Earth observation",
        highlight: "Seven-window fused-silica dome facing straight down at Earth (-Y nadir)",
        detail:
          "Mounted on the Earth-facing port of Node 3 with an 80 cm circular nadir window, providing 360° visual control for Canadarm2 robotics and Earth science photography.",
        pos: [-6.5, -7.5, -4.5],
      },
      {
        id: "ros",
        label: "Zarya (FGB), Zvezda, Nauka (MLM) & Prichal",
        kicker: "Russian Orbital Segment",
        highlight: "Guidance, life support, propulsion reboost & 6-port nodal docking",
        detail:
          "Aft pressurized modules house orbital reboost engines, propellant tanks, Rassvet (MRM-1), Poisk (MRM-2), the 2021 Nauka Multipurpose Laboratory Module and Prichal node.",
        pos: [0, -9.5, -22],
      },
      {
        id: "eatcs",
        label: "External Active Thermal Control Radiators",
        kicker: "Thermal rejection",
        highlight: "6 × triple-panel ammonia heat-rejection wings · up to 70 kW",
        detail:
          "White accordion-deployed radiator panels on the S1 and P1 trusses circulate liquid ammonia to dump waste heat from cabin electronics and solar power conversion into deep space.",
        pos: [-14, -6.5, 2],
      },
    ],
    timeline: [
      { date: "20 Nov 1998", text: "Zarya (Functional Cargo Block) launches from Baikonur on a Proton-K rocket." },
      { date: "7 Dec 1998", text: "STS-88 Endeavour mates Unity (Node 1) to Zarya during three spacewalks." },
      { date: "2 Nov 2000", text: "Expedition 1 arrives aboard Soyuz TM-31, beginning uninterrupted human presence in space." },
      { date: "Feb 2008–Mar 2009", text: "Columbus, Kibo and the final S6 solar array truss complete the station's 109 m span." },
      { date: "2021–2026", text: "Nauka MLM, Prichal node and iROSA roll-out solar arrays upgrade science and power through 2030." },
    ],
    portrait: { radius: 55.0, focus: [0, -2, 0], dir: [0.85, 0.42, 0.95] },
    full: { radius: 62.0, focus: [0, -2, 0], dir: [0.9, 0.45, 0.9] },
    materialNote:
      "NASA JSC/IGOAL high-resolution station geometry with 4K quilted beta-cloth MLI normal/ORM maps, NASA UV module diffuse maps, and clearcoated SAW/iROSA photovoltaic shaders.",
    imageNote:
      "3D geometry derived from NASA JSC Integrated Graphics, Operations, and Analysis Laboratory (IGOAL) ISS model (NASA 3D Resources, public domain). Orbit propagated via SGP4 (NORAD 25544).",
  },

  /* ------------------------------------------------------------------ */
  /* 02 · HUBBLE SPACE TELESCOPE                                        */
  /* ------------------------------------------------------------------ */
  {
    id: "hubble",
    index: "02",
    name: "Hubble Space Telescope",
    shortName: "Hubble",
    orbitBadge: "LEO · 540 km",
    spanMeters: 13.2,
    dimensionsLabel: "13.2 m length × 4.2 m Ø (12.6 m solar span)",
    keywords: [
      "hubble",
      "hst",
      "hubble space telescope",
      "telescope",
      "space telescope",
      "optical",
      "ultraviolet",
      "wfc3",
      "acs",
      "cos",
      "stis",
      "leo",
      "20580",
      "sts-31",
    ],
    epithet: "The orbital eye that measured the age and expansion of the cosmos",
    agency: "NASA · ESA · Space Telescope Science Institute (STScI)",
    launched: "24 April 1990 · Space Shuttle Discovery (STS-31)",
    status: "Active Great Observatory · 36+ years in Low Earth Orbit · ~480–540 km altitude at 28.47° inclination",
    accent: "#9bb3ff",
    nearBody: "earth",
    tagline:
      "A 13.2-metre aluminum-blanketed cylinder carrying a 2.4-metre ultra-low-expansion glass mirror above Earth's blurring atmosphere — upgraded five times by spacewalking astronauts.",
    intro:
      "Observing from 115 nm ultraviolet through visible light to 2,500 nm near-infrared, Hubble locks onto targets with 0.007-arcsecond pointing stability using Fine Guidance Sensors and reaction wheels — equivalent to holding a laser steady on a dime 320 km away without a single thruster firing.",
    specs: [
      { label: "Dimensions", value: "13.2 m length × 4.2 m max diameter · 12.6 m SA-III wing span" },
      { label: "Mass", value: "11,110 kg at launch · 12,246 kg (27,000 lb) post-SM4 (STS-125)" },
      { label: "Primary mirror", value: "2.4 m f/24 Ritchey–Chrétien · ULE glass coated with Al + MgF₂ (828 kg)" },
      { label: "Wavelength range", value: "115 nm – 2,500 nm (far-UV, visible, near-IR) · 0.05″ diffraction limit" },
      { label: "Orbit (NORAD 20580)", value: "~480–540 km circular LEO · 28.47° inclination · ~94.5 min period" },
      { label: "Solar arrays (SA-III)", value: "2 × rigid GaAs honeycomb wings (7.1 × 2.6 m) · ~5,500 W in sunlight" },
      { label: "Pointing stability", value: "0.007 arcsec RMS · 4 reaction wheels + Fine Guidance Sensors + 6 NiH₂ batteries" },
    ],
    parts: [
      {
        id: "ota",
        label: "Optical Telescope Assembly (OTA) & 2.4 m Mirror",
        kicker: "Optics",
        highlight: "2.4 m primary + 0.305 m Zerodur secondary on a graphite-epoxy metering truss",
        detail:
          "Light enters past the angled sun-blocking aperture door, reflects off the hyperboloidal 2.4 m primary to the 0.3 m secondary, and passes through the central baffle to the focal plane.",
        pos: [0, 0, 3.2],
      },
      {
        id: "aperture",
        label: "Aperture Door & Forward Light Shield",
        kicker: "Stray-light protection",
        highlight: "4.2 m hinged sun-shade lid protecting the optical tube",
        detail:
          "Closes automatically if Hubble ever slews within 20° of the Sun, preventing direct sunlight from heating or damaging the sensitive ultraviolet/optical coatings inside.",
        pos: [0, 1.5, 5.8],
      },
      {
        id: "sa3",
        label: "Solar Array 3 (SA-III) Rigid GaAs Wings",
        kicker: "Electrical power",
        highlight: "Installed on STS-109 (SM3B, Mar 2002) · 30% more power with 1/3 smaller drag area",
        detail:
          "ESA-built rigid gallium-arsenide panels replaced the earlier flexible roll-out blankets, eliminating terminator-crossing thermal jitters and cutting upper-atmospheric drag.",
        pos: [4.6, -2.5, -1.2],
      },
      {
        id: "ssm",
        label: "Support Systems Module & Equipment Bays",
        kicker: "Avionics & attitude",
        highlight: "Double-shell aluminized Teflon/MLI shroud with EVA handrails",
        detail:
          "Wrap-around bays hold the flight computers, solid-state recorders, six nickel-hydrogen batteries (equal to 20 car batteries), reaction wheels, rate gyros and magnetic torquers.",
        pos: [0, 2.0, -1.0],
      },
      {
        id: "sif",
        label: "Aft Shroud Science Instrument Bay",
        kicker: "Cameras & spectrographs",
        highlight: "WFC3 · ACS · COS · STIS · NICMOS · 3 Fine Guidance Sensors",
        detail:
          "Modular telephone-booth-sized instrument enclosures serviced on orbit by shuttle crews, topped at the aft bulkhead by the Soft Capture Mechanism added on STS-125.",
        pos: [0, -1.6, -4.5],
      },
      {
        id: "hga",
        label: "Twin High-Gain S-Band Dish Antennas",
        kicker: "TDRS telemetry",
        highlight: "2 × gimballed parabolic dishes on 1.5 m deployable masts · ~120 GB/week",
        detail:
          "Relay science exposures and engineering telemetry upward to NASA's Tracking and Data Relay Satellites (TDRS) in geostationary orbit for downlink to White Sands and Goddard.",
        pos: [2.2, 0, 1.2],
      },
    ],
    timeline: [
      { date: "24 Apr 1990", text: "Launched aboard Space Shuttle Discovery (STS-31) and deployed 25 April into LEO." },
      { date: "Dec 1993", text: "STS-61 (SM1) installs COSTAR corrective optics and WFPC2, restoring razor-sharp diffraction-limited vision." },
      { date: "Dec 1995", text: "10-day Hubble Deep Field stare reveals ~3,000 primeval galaxies in an 'empty' speck of Ursa Major." },
      { date: "Mar 2002", text: "STS-109 (SM3B) installs the Advanced Camera for Surveys (ACS) and rigid SA-III GaAs solar wings." },
      { date: "May 2009", text: "STS-125 Atlantis (SM4) installs WFC3 & COS, leaving Hubble at peak scientific power into the late 2020s." },
    ],
    portrait: { radius: 8.6, focus: [0, 0, 0], dir: [0.95, 0.42, 0.9] },
    full: { radius: 9.6, focus: [0, 0, 0], dir: [1.0, 0.4, 0.9] },
    materialNote:
      "Aluminized Teflon/FEP outer shroud with NASA servicing-bay textures, 4096² clearcoated GaAs SA-III solar cell arrays, crinkled foil normal maps, and a mirror-polished 2.4 m MgF₂/Al primary.",
    imageNote:
      "3D geometry based on NASA 3D Resources Hubble Space Telescope model, scaled to exact 13.2 m × 4.2 m specs with 2.4 m internal mirror assembly. Orbit propagated via SGP4 (NORAD 20580).",
  },

  /* ------------------------------------------------------------------ */
  /* 03 · JAMES WEBB SPACE TELESCOPE                                    */
  /* ------------------------------------------------------------------ */
  {
    id: "jwst",
    index: "03",
    name: "James Webb Space Telescope",
    shortName: "James Webb",
    orbitBadge: "Sun–Earth L2",
    spanMeters: 21.197,
    dimensionsLabel: "21.20 m × 14.16 m sunshield · 6.5 m mirror",
    keywords: [
      "jwst",
      "james webb",
      "webb",
      "james webb space telescope",
      "telescope",
      "space telescope",
      "infrared",
      "l2",
      "lagrange",
      "nircam",
      "nirspec",
      "miri",
      "niriss",
      "gold mirror",
      "-170",
    ],
    epithet: "Humanity's cryogenic infrared time machine at Sun–Earth L2",
    agency: "NASA · ESA · CSA · Space Telescope Science Institute",
    launched: "25 December 2021 · Ariane 5 ECA from Kourou",
    status: "Active flagship observatory · Sun–Earth L2 halo orbit (~1.5–1.7M km anti-Sunward of Earth)",
    accent: "#f5c451",
    nearBody: "earth",
    tagline:
      "Eighteen hexagonal gold-coated beryllium mirror segments poised above a five-layer tennis-court-sized Kapton sunshield, peering back to the first galaxies 13.5 billion years ago.",
    intro:
      "Too large for any rocket fairing, Webb folded origami-style into Ariane 5 and executed 344 single-point deployments on its 1.5-million-kilometre voyage to the second Sun–Earth Lagrange point (L2). Its halo orbit keeps the Sun, Earth and Moon permanently behind its sunshield so the telescope passively cools below 50 K (−223 °C).",
    specs: [
      { label: "Sunshield size", value: "21.197 m × 14.162 m (69.5 ft × 46.5 ft) · 5 Kapton E membranes" },
      { label: "Observatory height", value: "≈ 8.0 m (bus to mirror crown) · Launch mass ≈ 6,200 kg" },
      { label: "Primary mirror", value: "6.5 m Ø · 18 hexagonal beryllium segments (1.32 m flat-to-flat) · 25.4 m² area" },
      { label: "Gold coating", value: "100 nm vapor-deposited 24k gold (48.25 g total across all 18 segments)" },
      { label: "Wavelength & temp", value: "0.6 – 28.5 µm (near- & mid-IR) · < 50 K passive · 6.7 K MIRI cryocooler" },
      { label: "Orbit (JPL -170)", value: "Sun–Earth L2 halo orbit · 250k–830k km around L2 · ~168-day halo loop" },
      { label: "Focal length", value: "131.4 m (three-mirror anastigmat) · ~0.1 arcsec angular resolution" },
    ],
    parts: [
      {
        id: "pmsa",
        label: "18-Segment Gold-Beryllium Primary Mirror",
        kicker: "Optical Telescope Element",
        highlight: "6.5 m aperture · 126 hexapod/radius-of-curvature micro-actuators (10 nm step)",
        detail:
          "Milled from lightweight beryllium so they hold shape at 40 K and coated with 1000 Å of pure gold for 98%+ infrared reflectivity, phased into a single diffraction-limited wavefront.",
        pos: [0, 3.2, 1.1],
      },
      {
        id: "smss",
        label: "Secondary Mirror & Carbon-Fiber Tripod",
        kicker: "Three-mirror anastigmat",
        highlight: "0.74 m convex gold-coated beryllium mirror on 7.6 m deployable graphite struts",
        detail:
          "Reflects converging starlight from the 18 primary segments back into the central Aft Optics Subsystem housing the tertiary and fine-steering mirrors.",
        pos: [0, 2.8, 8.2],
      },
      {
        id: "sunshield",
        label: "Five-Layer Kapton E Sunshield",
        kicker: "Passive cryogenics (SPF 1,000,000)",
        highlight: "21.197 × 14.162 m · 383 K (+110 °C) sunward Layer 1 to 36 K (−237 °C) cold Layer 5",
        detail:
          "Hair-thin (0.025–0.05 mm) polyimide membranes coated with vapor-deposited aluminum; sun-facing Layers 1 & 2 add purplish doped-silicon coatings to radiate heat laterally out the seams.",
        pos: [0, -1.8, 0],
      },
      {
        id: "isim",
        label: "Integrated Science Instrument Module (ISIM)",
        kicker: "Infrared instruments",
        highlight: "NIRCam · NIRSpec (250,000 microshutters) · MIRI (6.7 K) · FGS/NIRISS",
        detail:
          "Mounted inside the dark carbon-composite backplane behind the primary mirror, capturing coronagraphy, exoplanet transmission spectra and high-redshift galaxy surveys.",
        pos: [0, 2.5, -1.2],
      },
      {
        id: "bus",
        label: "Spacecraft Bus, Ka-Band Dish & 6 m Solar Array",
        kicker: "Warm sunward deck",
        highlight: "5-panel 2 kW tail solar array + 28 Mbps DSN Ka-band dish + momentum trim flap",
        detail:
          "Operating near 300 K on the sunlit underside of the sunshield, housing reaction wheels, star trackers, bi-propellant station-keeping thrusters (fired every ~21 days) and the pulse-tube cryocooler.",
        pos: [0, -4.5, -3.5],
      },
    ],
    timeline: [
      { date: "25 Dec 2021", text: "Ariane 5 precision injection from Kourou doubles Webb's propellant life to 20+ years." },
      { date: "4–8 Jan 2022", text: "Five-layer sunshield tensions and both primary mirror wings latch into place in deep space." },
      { date: "24 Jan 2022", text: "MCC2 insertion burn places Webb into its shadow-free halo orbit around Sun–Earth L2." },
      { date: "12 Jul 2022", text: "First Deep Field (SMACS 0723), Carina Nebula, Stephan's Quintet and WASP-96b spectra unveiled." },
      { date: "2023–2026", text: "Pushes cosmic frontier past z > 14 (~290 Myr after Big Bang) and characterizes rocky exoplanet atmospheres." },
    ],
    portrait: { radius: 12.2, focus: [0, 0.4, 0], dir: [0.82, 0.46, 1.05] },
    full: { radius: 13.5, focus: [0, 0, 0], dir: [0.85, 0.45, 1.0] },
    materialNote:
      "GSFC 18-segment optical CAD geometry with custom 24k beryllium-gold clearcoat mirror shader, thin-film iridescent doped-silicon/aluminum 4K Kapton sunshield maps, and 4K GaAs solar cells.",
    imageNote:
      "3D geometry derived from NASA Goddard Space Flight Center James Webb Space Telescope model (NASA 3D Resources, public domain). Trajectory from NASA JPL Horizons target -170.",
  },

  /* ------------------------------------------------------------------ */
  /* 04 · KEPLER SPACE TELESCOPE                                        */
  /* ------------------------------------------------------------------ */
  {
    id: "kepler",
    index: "04",
    name: "Kepler Space Telescope",
    shortName: "Kepler",
    orbitBadge: "1.01 AU · Helio",
    spanMeters: 4.7,
    dimensionsLabel: "4.7 m height × 2.7 m diameter",
    keywords: [
      "kepler",
      "kepler space telescope",
      "k2",
      "telescope",
      "space telescope",
      "exoplanet",
      "exoplanets",
      "transit",
      "photometer",
      "schmidt",
      "heliocentric",
      "earth-trailing",
      "-227",
    ],
    epithet: "The exoplanet hunter that proved our galaxy teems with worlds",
    agency: "NASA Ames · Jet Propulsion Laboratory · Ball Aerospace · LASP",
    launched: "7 March 2009 · Delta II 7925-10L from Cape Canaveral",
    status: "Retired 30 Oct 2018 (fuel depleted) · In permanent 372.5-day Earth-trailing heliocentric orbit (~1.03 AU from Sun)",
    accent: "#f29d52",
    nearBody: null,
    tagline:
      "A 0.95-metre Schmidt photometer with a 95-megapixel CCD array wrapped in gold Kapton — staring unblinkingly at 530,000 stars to catch the 100-parts-per-million wink of transiting Earths.",
    intro:
      "Placed into an Earth-trailing heliocentric orbit so Earth never occults its view or perturbs its thermal balance, Kepler transformed exoplanets from rare curiosities into a cosmic census: 2,662+ confirmed planets across its prime Cygnus–Lyra survey and clever solar-pressure-stabilized K2 second life, proving planets outnumber stars in the Milky Way.",
    specs: [
      { label: "Dimensions", value: "4.7 m high × 2.7 m diameter (15.3 ft × 9.0 ft)" },
      { label: "Mass", value: "1,052.4 kg launch (562.7 kg spacecraft + 478.0 kg photometer + 11.7 kg hydrazine)" },
      { label: "Telescope optics", value: "0.95 m Schmidt corrector lens feeding a 1.4 m Corning ULE primary mirror" },
      { label: "Focal plane camera", value: "94.6 megapixels · 42 × (2200 × 1024) curved CCDs · 115 deg² field of view" },
      { label: "Photometric precision", value: "< 20 ppm (0.002%) over 6.5 h — resolves an Earth transit (84 ppm) on a G2 star" },
      { label: "Orbit (JPL -227)", value: "Earth-trailing heliocentric · a = 1.0133 AU · e = 0.036 · 372.57-day period" },
      { label: "Solar array", value: "4 non-coplanar body-mounted panels (10.2 m², 2,860 cells) · > 1,100 W" },
    ],
    parts: [
      {
        id: "schmidt",
        label: "0.95 m Schmidt Corrector Plate & Baffle Tube",
        kicker: "Wide-field optics",
        highlight: "33,000× wider field of view than Hubble (115 square degrees)",
        detail:
          "An angled sunshade and internal vane rings block stray sunlight while the 95 cm fused-silica Schmidt lens corrects spherical aberration across a 12°-wide patch of sky.",
        pos: [0, 0, 1.9],
      },
      {
        id: "primary",
        label: "1.4 m Lightweight ULE Primary Mirror & 95 MP CCD Array",
        kicker: "Photometer core",
        highlight: "Honeycombed to 14% solid glass mass · 42 science CCDs + 4 fine-guidance CCDs",
        detail:
          "Passively cooled to −85 °C via a side-mounted heat-pipe radiator pointed toward deep space; quarterly 90° spacecraft rolls kept the radiator dark and solar panels sunlit.",
        pos: [0, 0.2, -0.1],
      },
      {
        id: "solarshroud",
        label: "Four Non-Coplanar Solar Panels & Gold Kapton Shroud",
        kicker: "Power & thermal shield",
        highlight: "10.2 m² photovoltaic array integrated flush onto the sun-facing barrel",
        detail:
          "With no articulated solar booms to cause micro-vibrations, Kepler achieved < 0.009-arcsecond pointing stability over 15-minute exposures.",
        pos: [-1.1, 0.2, 0.1],
      },
      {
        id: "bus",
        label: "Hexagonal Spacecraft Bus & Ka-Band High-Gain Dish",
        kicker: "Avionics & DSN link",
        highlight: "Fixed 0.8 m parabolic Ka-band dish · up to 4.33 Mbps monthly science downlink",
        detail:
          "Houses avionics, solid-state recorder (> 60 days continuous storage), reaction wheels, hydrazine thrusters and high-gain antenna at the base of the photometer.",
        pos: [0, -0.5, -2.1],
      },
    ],
    timeline: [
      { date: "7 Mar 2009", text: "Delta II launches Kepler into its 372.5-day Earth-trailing heliocentric orbit; first light 8 April." },
      { date: "Dec 2011", text: "Confirms Kepler-22b (first habitable-zone planet around a Sun-like star) and Earth-sized Kepler-20e/f." },
      { date: "Apr 2014", text: "Confirms Kepler-186f, the first Earth-size world orbiting in another star's habitable zone." },
      { date: "May 2014", text: "Reborn as 'K2' after two reaction wheels fail — balancing solar radiation pressure along the ecliptic." },
      { date: "30 Oct 2018", text: "Retired in safe heliocentric orbit after exhausting hydrazine across 19 K2 campaigns and 2,662+ planets." },
    ],
    portrait: { radius: 2.75, focus: [0, 0, 0], dir: [0.95, 0.35, 1.05] },
    full: { radius: 3.1, focus: [0, 0, 0], dir: [1.0, 0.38, 1.0] },
    materialNote:
      "Official NASA Kepler Mission 3D geometry (Dana Berry) enhanced with 4096² crinkled amber-gold Kapton MLI, 4096² aluminized silver foil, AR-coated Schmidt lens glass and 4096² GaAs solar cells.",
    imageNote:
      "3D geometry based on NASA Kepler Mission / NASA 3D Resources model (Dana Berry, public domain), scaled to exact 4.7 m × 2.7 m specs. Heliocentric trajectory from NASA JPL Horizons target -227.",
  },

  /* ------------------------------------------------------------------ */
  /* 05 · CHANDRA X-RAY OBSERVATORY                                      */
  /* ------------------------------------------------------------------ */
  {
    id: "chandra",
    index: "05",
    name: "Chandra X-ray Observatory",
    shortName: "Chandra",
    orbitBadge: "HEO · 10k–140k km",
    spanMeters: 19.5,
    dimensionsLabel: "13.8 m long × 19.5 m wingspan",
    keywords: ["chandra", "x-ray", "xray", "x ray", "observatory", "great observatory", "hrma", "acis", "hrc", "heao", "25632", "sts-93", "leo", "highly elliptical orbit"],
    epithet: "The sharpest X-ray eyes ever built — 25× sharper than any prior X-ray telescope",
    agency: "NASA · MSFC · SAO/CXC (Chandra X-ray Center)",
    launched: "23 July 1999 · Space Shuttle Columbia (STS-93)",
    status: "Active Great Observatory · Highly elliptical orbit 10,000 × 140,161 km at 28.5° · 63.5 h period",
    accent: "#b18cff",
    nearBody: "earth",
    tagline:
      "Four nested pairs of iridium-coated Zerodur grazing-incidence mirrors — the smoothest ever made — focusing X-rays onto ACIS and HRC detectors behind a 10 m optical bench.",
    intro:
      "Chandra flies far above Earth's atmosphere in a highly elliptical orbit chosen so most of each 63.5-hour orbit is above the radiation belts, giving near-continuous observing. Its 0.5-arcsecond resolution reveals black-hole accretion disks, supernova remnants and galaxy-cluster hot gas.",
    specs: [
      { label: "Dimensions", value: "13.8 m long (sunshade open) × 19.5 m solar wingspan deployed" },
      { label: "Mass", value: "4,800 kg dry (12,930 kg with propellant at launch)" },
      { label: "Optics (HRMA)", value: "4 nested Wolter-I mirror pairs · 1.2 m outer Ø · 10 m focal length · 600 Å iridium · 0.5″ resolution" },
      { label: "Instruments", value: "ACIS (CCD imaging+spectroscopy) · HRC (microchannel plate) · HETG/LETG gratings" },
      { label: "Orbit (NORAD 25632)", value: "10,000 × 140,161 km × 28.5° inclination · 63.5 h period" },
      { label: "Power", value: "2 × 3-panel Si solar arrays · 2,350 W · 3 × 40 Ah NiH₂ batteries" },
    ],
    parts: [
      { id: "hrma", label: "High Resolution Mirror Assembly (HRMA)", kicker: "X-ray optics", highlight: "8 nested grazing-incidence mirrors, 1.2 m Ø, 10 m focal length, iridium-coated Zerodur", detail: "X-rays skip off the mirror walls at grazing angles (~1°) — two reflections per photon — to form images 25× sharper than any previous X-ray telescope.", pos: [0, 0, 5.5] },
      { id: "tube", label: "10 m Optical Bench & Sunshade", kicker: "Stray-light control", highlight: "Cylindrical telescope tube with deployed sunshade blocking Earth/Sun light", detail: "The 13.8 m tube keeps the focal plane in permanent shadow so stray light never swamps the billionth-of-a-degree pointing.", pos: [0, 0, 0] },
      { id: "sim", label: "Science Instrument Module (ACIS + HRC)", kicker: "Detectors", highlight: "ACIS CCD arrays + HRC microchannel plates at the focal plane", detail: "ACIS images and spectra simultaneously; HRC gives the sharpest timing (16 µs) and highest spatial resolution.", pos: [0, 0, -4.5] },
      { id: "sa", label: "Dual 3-Panel Solar Arrays", kicker: "Power", highlight: "19.5 m total wingspan · 2,350 W at end of life", detail: "Two deployable wings power the observatory through the long apogee passes far from Earth.", pos: [8.5, 0, 0] },
    ],
    timeline: [
      { date: "23 Jul 1999", text: "STS-93 Columbia launches Chandra — the heaviest shuttle payload ever (22,750 kg with IUS)." },
      { date: "12 Aug 1999", text: "Integral propulsion system circularizes the 10,000 × 140,000 km operational orbit; first light." },
      { date: "Aug 1999", text: "First images reveal the Cassiopeia A supernova remnant's central neutron star in stunning X-ray detail." },
      { date: "2000–2026", text: "25+ years of discoveries: black hole jets, cluster mergers, and the 3C58 pulsar — still the world's premier X-ray eye." },
    ],
    portrait: { radius: 10.2, focus: [0, 0, 0], dir: [0.62, 0.4, 0.7] },
    full: { radius: 11.5, focus: [0, 0, 0], dir: [0.65, 0.42, 0.68] },
    materialNote: "NASA 3D Resources Chandra model with 4K crinkle foil (gold aft + silver MLI), iridium mirror shader and 4K solar cells.",
    imageNote: "3D geometry: official NASA 3D Resources Chandra X-ray Observatory GLB (public domain), scaled to 13.8 m × 19.5 m. Orbit: SGP4 NORAD 25632.",
  },

  /* ------------------------------------------------------------------ */
  /* 06 · SPITZER SPACE TELESCOPE                                        */
  /* ------------------------------------------------------------------ */
  {
    id: "spitzer",
    index: "06",
    name: "Spitzer Space Telescope",
    shortName: "Spitzer",
    orbitBadge: "1.04 AU · Helio",
    spanMeters: 4.5,
    dimensionsLabel: "4.5 m tall × 2.1 m Ø",
    keywords: ["spitzer", "sirtf", "infrared", "ir", "great observatory", "irac", "mips", "irs", "cryostat", "helium", "earth-trailing", "-79"],
    epithet: "The coldest infrared eye — a liquid-helium-cooled 0.85 m beryllium telescope",
    agency: "NASA · JPL · Caltech · Ball Aerospace · Lockheed Martin",
    launched: "25 August 2003 · Delta II 7920H from Cape Canaveral",
    status: "Retired 30 Jan 2020 (decommissioned) · Drifting in Earth-trailing heliocentric orbit (~1.04 AU)",
    accent: "#ff8f5c",
    nearBody: null,
    tagline:
      "An 85 cm all-beryllium telescope chilled to 5.6 K by 337 litres of superfluid helium, mapping dusty star-forming regions, exoplanet atmospheres and the earliest galaxies in infrared light.",
    intro:
      "Spitzer's 'warm launch' architecture kept only the instruments cold, making it far lighter than a cold-launch observatory. After the helium ran out in 2009 it continued as a warm telescope studying exoplanets until final decommissioning in 2020.",
    specs: [
      { label: "Dimensions", value: "4.5 m tall × 2.1 m diameter" },
      { label: "Mass", value: "861 kg at launch (337 L superfluid helium)" },
      { label: "Telescope", value: "0.85 m beryllium primary · diffraction-limited beyond 5.5 µm · 5.6–13 K operating temp" },
      { label: "Instruments", value: "IRAC (3.6–8 µm camera) · IRS (5–40 µm spectrograph) · MIPS (24–160 µm photometer)" },
      { label: "Orbit (JPL -79)", value: "Earth-trailing heliocentric · drifts ~0.1 AU/yr farther from Earth" },
      { label: "Wavelengths", value: "3 – 180 µm (mid- to far-infrared)" },
    ],
    parts: [
      { id: "cta", label: "Cryogenic Telescope Assembly (CTA)", kicker: "Cold optics", highlight: "0.85 m beryllium telescope inside a vacuum cryostat shell", detail: "The CTA outer shell and vapor-cooled shield kept the telescope at cryogenic temperatures while the bus stayed warm.", pos: [0, 0, 1.4] },
      { id: "tube", label: "Telescope Tube & Baffle", kicker: "Stray-light", highlight: "Long baffled tube with jettisoned dust cover", detail: "The baffle blocks sunlight and Earthshine so the 5 K detectors see only cosmic infrared.", pos: [0, 0, 2.2] },
      { id: "bus", label: "Spacecraft Bus & Solar Panel", kicker: "Warm segment", highlight: "Lockheed Martin bus + single large solar array · 500 W · 375 W average draw", detail: "In flight Spitzer kept the telescope permanently shaded behind the solar panel.", pos: [0, -1.2, -1.0] },
      { id: "dish", label: "Ka/S-band High-Gain Antenna", kicker: "DSN link", highlight: "2.2 Mbit/s downlink to the Deep Space Network", detail: "Beamed down terabytes of infrared sky maps from up to 0.58 AU away.", pos: [0.8, -0.6, -1.6] },
    ],
    timeline: [
      { date: "25 Aug 2003", text: "Delta II launches SIRTF into an Earth-trailing solar orbit." },
      { date: "2003–2009", text: "Cryogenic mission: full IRAC/IRS/MIPS surveys, including the first light from exoplanet atmospheres." },
      { date: "May 2009", text: "Helium exhausted; Spitzer warms to ~30 K and keeps observing with IRAC's two shortest channels." },
      { date: "2016–2020", text: "'Spitzer Beyond' phase characterizes transiting exoplanets; decommissioned 30 Jan 2020." },
    ],
    portrait: { radius: 2.4, focus: [0, 0, 0], dir: [-0.65, 0.4, 0.7] },
    full: { radius: 2.7, focus: [0, 0, 0], dir: [-0.68, 0.42, 0.68] },
    materialNote: "Official NASA Spitzer GLB with 4K gold/silver crinkle foil, chrome struts, black CTA interior and 4K solar cells.",
    imageNote: "3D geometry: official NASA 3D Resources Spitzer GLB (public domain), scaled to 4.5 m × 2.1 m. Orbit: JPL Horizons -79.",
  },

  /* ------------------------------------------------------------------ */
  /* 07 · FERMI GAMMA-RAY SPACE TELESCOPE                                */
  /* ------------------------------------------------------------------ */
  {
    id: "fermi",
    index: "07",
    name: "Fermi Gamma-ray Space Telescope",
    shortName: "Fermi",
    orbitBadge: "LEO · 550 km",
    spanMeters: 15.0,
    dimensionsLabel: "2.9 m tall · 15 m solar span",
    keywords: ["fermi", "glast", "gamma-ray", "gamma ray", "lat", "gbm", "blazar", "pulsar", "dark matter", "33053", "leo"],
    epithet: "The all-sky gamma-ray hunter surveying the violent universe every 3 hours",
    agency: "NASA · DOE · Stanford/SLAC · Italy · Japan · France · Sweden",
    launched: "11 June 2008 · Delta II 7920-H from Cape Canaveral",
    status: "Active · Circular LEO ~550 km at 25.6° inclination · 95.3 min period",
    accent: "#8ef0c8",
    nearBody: "earth",
    tagline:
      "A pair-conversion telescope (LAT) covering 20 MeV–300 GeV plus a 14-detector burst monitor — seeing 20% of the sky at once and catching gamma-ray bursts within seconds.",
    intro:
      "Fermi rocks side-to-side on alternate orbits so its LAT sweeps the entire sky every two orbits. It has catalogued thousands of blazars, pulsars and gamma-ray bursts, and set tight limits on dark-matter annihilation.",
    specs: [
      { label: "Dimensions", value: "2.9 m tall × 1.8 m bus · 15 m solar tip-to-tip" },
      { label: "Mass", value: "4,303 kg at launch" },
      { label: "LAT instrument", value: "1.8 × 1.8 m pair-conversion telescope · 16 towers · 20 MeV–300 GeV · 2,789 kg" },
      { label: "GBM", value: "14 scintillation detectors (12 NaI + 2 BGO) · 8 keV–30 MeV · all-sky not blocked by Earth" },
      { label: "Orbit (NORAD 33053)", value: "~526 × 544 km circular LEO · 25.58° inclination · 95.3 min" },
      { label: "Power", value: "1,500 W average · 40 Mbit/s Ku-band downlink" },
    ],
    parts: [
      { id: "lat", label: "Large Area Telescope (LAT)", kicker: "Main instrument", highlight: "16 tracker/calorimeter towers, 18 tungsten converters, anticoincidence shield", detail: "Gamma rays convert to electron-positron pairs in tungsten foils; silicon strips track them and a CsI calorimeter measures energy — 30× EGRET's sensitivity.", pos: [0, 0, 0.9] },
      { id: "gbm", label: "Gamma-ray Burst Monitor (GBM)", kicker: "All-sky watch", highlight: "14 detectors on the spacecraft sides catch bursts anywhere", detail: "Triggers autonomous slews so the LAT catches the high-energy afterglow of bursts.", pos: [0, -0.9, 0] },
      { id: "solar", label: "Dual Articulating Solar Arrays", kicker: "Power", highlight: "15 m tip-to-tip wings rotating to track the Sun", detail: "One wing's drive stalled in 2018; Fermi now flies with fixed arrays in safe-hold pointing.", pos: [6.5, 0, 0] },
      { id: "bus", label: "Spacecraft Bus & Ku-band Antenna", kicker: "Bus", highlight: "General Dynamics bus · 2.8 × 2.5 m stowed · 40 Mbit/s science downlink", detail: "Solid-state recorders buffer the sky survey for daily DSN passes.", pos: [0, 0.6, -0.8] },
    ],
    timeline: [
      { date: "11 Jun 2008", text: "Delta II launches GLAST; renamed Fermi after Enrico Fermi in Aug 2008." },
      { date: "2008–2011", text: "First Fermi LAT catalog: 1,451 gamma-ray sources, revealing blazars as the dominant sky population." },
      { date: "2010", text: "GRB 090510 sets limits on quantum gravity by timing a 31 GeV photon." },
      { date: "2017", text: "LAT catches the gamma-ray counterpart of the first neutron-star merger (GW170817)." },
      { date: "2026", text: "Still surveying — 7,000+ sources in the 4FGL catalog and counting." },
    ],
    portrait: { radius: 7.8, focus: [0, 0, 0], dir: [0.6, 0.42, 0.7] },
    full: { radius: 8.6, focus: [0, 0, 0], dir: [0.64, 0.44, 0.66] },
    materialNote: "Official NASA Fermi/GLAST GLB with 4K solar cell arrays, silver/bronze/gold MLI foils and anodized grey bus panels.",
    imageNote: "3D geometry: official NASA 3D Resources Fermi GLB (public domain), scaled to 15 m solar span / 2.9 m height. Orbit: SGP4 NORAD 33053.",
  },

  /* ------------------------------------------------------------------ */
  /* 08 · NANCY GRACE ROMAN SPACE TELESCOPE                              */
  /* ------------------------------------------------------------------ */
  {
    id: "roman",
    index: "08",
    name: "Nancy Grace Roman Space Telescope",
    shortName: "Roman",
    orbitBadge: "Sun–Earth L2",
    spanMeters: 12.7,
    dimensionsLabel: "12.7 m long × 4.4 m wide",
    keywords: ["roman", "nancy grace roman", "wfirst", "afta", "telescope", "dark energy", "exoplanet", "microlensing", "wfi", "coronagraph", "l2", "2.4 m mirror", "-211", "falcon heavy"],
    epithet: "The 'mother of Hubble's' namesake — a 2.4 m survey telescope with 100× Hubble's field of view",
    agency: "NASA · GSFC · JPL · STScI · Caltech/IPAC",
    launched: "30 August 2026 · SpaceX Falcon Heavy from KSC LC-39A",
    status: "Active flagship · Quasi-halo orbit at Sun–Earth L2 (~1.5M km anti-Sunward)",
    accent: "#ffd27a",
    nearBody: "earth",
    tagline:
      "A bus-sized observatory carrying a 2.4 m silver-coated ULE mirror and a 300-megapixel Wide Field Instrument, built to map dark energy and find thousands of exoplanets by microlensing.",
    intro:
      "Roman reuses a Hubble-sized mirror donated by the NRO and adds a coronagraph that blocks starlight to directly image and characterize nearby exoplanets — a technology demo for future Earth-finder missions.",
    specs: [
      { label: "Dimensions", value: "12.7 m long × 4.4 m wide fully deployed (tour-bus sized)" },
      { label: "Mass", value: "≈ 8,000 kg dry · 10,500 kg at launch" },
      { label: "Primary mirror", value: "2.4 m ULE glass, silver-coated <400 nm, 186 kg — same aperture as Hubble" },
      { label: "Instruments", value: "WFI 288 MP camera (0.28 deg², 100× Hubble FOV) · Coronagraph Instrument (CGI)" },
      { label: "Wavelengths", value: "0.48 – 2.30 µm (visible + near-IR)" },
      { label: "Orbit (JPL -211)", value: "Quasi-halo orbit around Sun–Earth L2 · ~1.5M km from Earth" },
      { label: "Power", value: "6 solar panels (2 × 3 m each) · 4 kW · 3,902 cells" },
    ],
    parts: [
      { id: "ota", label: "2.4 m Primary Mirror & Telescope Barrel", kicker: "Optics", highlight: "NRO-donated 2.4 m ULE mirror, silver-coated, f/7.9 three-mirror anastigmat", detail: "Polished to 1.2 nm average surface bumps — over 2× smoother than required — giving Hubble-class sharpness over a huge field.", pos: [0, 0, 4.2] },
      { id: "wfi", label: "Wide Field Instrument (WFI)", kicker: "Camera", highlight: "288 megapixels · 18 HgCdTe detectors · 0.28 deg² field — 100× Hubble's FOV", detail: "Each image captures a patch bigger than the full Moon; the survey maps billions of galaxies for dark energy.", pos: [0, 0, -2.5] },
      { id: "cgi", label: "Coronagraph Instrument", kicker: "Exoplanet imaging", highlight: "Multi-band coronagraph with deformable mirrors suppressing starlight by 10⁸–10⁹", detail: "Directly images and spectra Jupiter-like planets around nearby stars — the pathfinder for a future Habitable Worlds Observatory.", pos: [0, 0.4, -1.5] },
      { id: "sa", label: "Solar Array Sun Shield (6 panels)", kicker: "Power + shade", highlight: "2 × 3 m panels each, 4 kW total — the sunshield doubles as the solar array", detail: "The barrel shape plus sunshield keeps Sun, Earth and Moon light out of the telescope.", pos: [-2.2, 0, 0] },
      { id: "hga", label: "1.7 m High-Gain Antenna", kicker: "DSN link", highlight: "Carbon-composite dish weighing only 10 kg · downlink from 1.5M km", detail: "Streams the massive survey data to Earth daily.", pos: [0, -1.2, -0.5] },
    ],
    timeline: [
      { date: "2010–2020", text: "WFIRST concept studies; NRO donates two Hubble-class 2.4 m mirrors to NASA." },
      { date: "May 2020", text: "Renamed the Nancy Grace Roman Space Telescope, NASA's first chief astronomer." },
      { date: "30 Aug 2026", text: "Falcon Heavy launches Roman from KSC LC-39A; deploys arrays and cruises to L2." },
      { date: "2026–2032", text: "5-year prime mission: wide-field dark-energy survey, microlensing exoplanet census, coronagraph tech demo." },
    ],
    portrait: { radius: 6.8, focus: [0, 0, 0], dir: [0.62, 0.4, 0.7] },
    full: { radius: 7.6, focus: [0, 0, 0], dir: [0.66, 0.42, 0.66] },
    materialNote: "Official NASA Roman (WFIRST/AFTA) GLB with silver-mirror clearcoat, 4K solar cells, gold/bronze/grey spacecraft skins and white radiator panels.",
    imageNote: "3D geometry: official NASA 3D Resources Nancy Grace Roman Space Telescope (B) GLB (public domain), scaled to 12.7 m × 4.4 m. Orbit: JPL Horizons -211.",
  },

  /* ------------------------------------------------------------------ */
  /* 09 · SOHO (SOLAR AND HELIOSPHERIC OBSERVATORY)                     */
  /* ------------------------------------------------------------------ */
  {
    id: "soho",
    index: "09",
    name: "SOHO Solar Observatory",
    shortName: "SOHO",
    orbitBadge: "Sun–Earth L1",
    spanMeters: 9.5,
    dimensionsLabel: "4.3 × 2.7 × 3.65 m · 9.5 m with arrays",
    keywords: ["soho", "solar and heliospheric observatory", "sun", "solar", "l1", "lagrange", "corona", "lasco", "eit", "solar wind", "cme", "space weather", "-21", "esa", "atlas"],
    epithet: "The 30-year sentinel staring at the Sun from L1 — source of most space-weather forecasts",
    agency: "ESA · NASA · Matra Marconi (Airbus)",
    launched: "2 December 1995 · Atlas IIAS from Cape Canaveral",
    status: "Active · Halo orbit around Sun–Earth L1 (~1.5M km sunward of Earth) · 180-day halo period",
    accent: "#ffc46b",
    nearBody: "earth",
    tagline:
      "Twelve instruments permanently pointed at the Sun — from helioseismology of the deep interior to LASCO's coronagraph eclipses and solar-wind particle detectors.",
    intro:
      "SOHO sits in a halo orbit around Sun–Earth L1, 1.5 million km sunward of Earth, where it watches the Sun 24/7 without interruption. Its coronagraph images of CMEs are the backbone of NOAA's space-weather forecasts, and it has discovered thousands of comets.",
    specs: [
      { label: "Dimensions", value: "4.3 × 2.7 × 3.65 m bus · 9.5 m span with solar arrays deployed" },
      { label: "Mass", value: "1,850 kg at launch (610 kg payload)" },
      { label: "Instruments", value: "12 instruments: LASCO coronagraphs, EIT, MDI/SOI helioseismology, CDS, UVCS, SUMER, CELIAS, COSTEP, ERNE" },
      { label: "Orbit (JPL -21)", value: "Halo orbit about Sun–Earth L1 · 206,000–669,000 km from L1 · 180-day period" },
      { label: "Pointing", value: "Sun-facing to 10 arcsec accuracy, 1 arcsec/15 min stability (reaction-wheel 'virtual gyro')" },
      { label: "Power", value: "1,500 W · 200 kbit/s continuous DSN stream" },
    ],
    parts: [
      { id: "lasco", label: "LASCO Coronagraphs", kicker: "Outer corona", highlight: "Artificial eclipses image the corona out to 21 million km", detail: "Occulter disks block the solar disk so the faint corona — a million times dimmer — is visible 24/7; CME alerts go out within minutes.", pos: [0, 1.6, 1.2] },
      { id: "eit", label: "EIT & MDI/SOI", kicker: "Imaging + helioseismology", highlight: "Full-disk EUV images and Doppler maps of the solar interior", detail: "EIT images the million-degree corona; MDI/SOI measures sound waves traveling through the Sun, revealing its deep internal structure.", pos: [0, 0.9, 1.5] },
      { id: "sa", label: "Dual Solar Array Wings", kicker: "Power", highlight: "9.5 m deployed span · 1,500 W · body-mounted on service module", detail: "SOHO was famously recovered in 1998 using reaction wheels as a virtual gyroscope after losing attitude control.", pos: [4.4, 0, 0] },
      { id: "bus", label: "Payload + Service Modules", kicker: "Spacecraft", highlight: "3.65 × 3.65 m cross-section, three-axis stabilized, Sun-facing", detail: "Payload module holds the 12 instrument packages; service module carries thrusters, power and the high-gain antenna.", pos: [0, -0.8, -0.6] },
    ],
    timeline: [
      { date: "2 Dec 1995", text: "Atlas IIAS launches SOHO toward its L1 halo orbit." },
      { date: "Jun 1998", text: "Attitude control lost in a failed gyro maneuver — famously recovered three months later using reaction wheels alone." },
      { date: "1998–2026", text: "30 years of continuous solar monitoring; LASCO CME alerts protect satellites and power grids; 5,000+ comets discovered." },
      { date: "2026", text: "Still the primary real-time solar monitor alongside DSCOVR, ACE and Aditya-L1 at L1." },
    ],
    portrait: { radius: 5.0, focus: [0, 0, 0], dir: [-0.6, 0.42, 0.7] },
    full: { radius: 5.6, focus: [0, 0, 0], dir: [-0.64, 0.44, 0.68] },
    materialNote: "Official NASA SOHO GLB with 4K solar cell arrays, gold MLI, silver/white module skins and dish antenna.",
    imageNote: "3D geometry: official NASA 3D Resources SOHO GLB (public domain), scaled to 9.5 m deployed span. Orbit: JPL Horizons -21 (Sun–Earth L1 halo).",
  },

  /* ------------------------------------------------------------------ */
  /* 10 · TESS (TRANSITING EXOPLANET SURVEY SATELLITE)                   */
  /* ------------------------------------------------------------------ */
  {
    id: "tess",
    index: "10",
    name: "TESS Exoplanet Survey Satellite",
    shortName: "TESS",
    orbitBadge: "HEO · 13.7 d",
    spanMeters: 3.9,
    dimensionsLabel: "3.9 × 1.2 × 1.5 m deployed",
    keywords: ["tess", "transiting exoplanet survey satellite", "exoplanet", "transit", "all-sky survey", "four cameras", "ccd", "43435", "heo", "lunar resonance", "sector"],
    epithet: "The all-sky planet hunter — four wide-field cameras covering 400× Kepler's sky area",
    agency: "NASA · MIT · MIT Lincoln Laboratory · GSFC",
    launched: "18 April 2018 · SpaceX Falcon 9 from Cape Canaveral SLC-40",
    status: "Active extended mission · 13.7-day 2:1 lunar-resonant high Earth orbit (108,400 × 376,300 km, 37°)",
    accent: "#7de3ff",
    nearBody: "earth",
    tagline:
      "Four 10.5 cm f/1.4 refractive cameras stare at a 24° × 96° sector for 27 days each, watching 200,000 bright nearby stars for the tiny dips of transiting planets.",
    intro:
      "TESS's unique 2:1 resonance with the Moon gives an unobstructed, thermally stable, low-radiation orbit — spending most of each 13.7-day orbit far from Earth staring continuously at one sky sector before downlinking at perigee.",
    specs: [
      { label: "Dimensions", value: "3.9 × 1.2 × 1.5 m deployed (1.5 × 1.2 × 1.3 m stowed)" },
      { label: "Mass", value: "362 kg at launch (~40 kg hydrazine)" },
      { label: "Cameras", value: "4 × wide-field CCD cameras · 24° × 24° each · 600–1000 nm bandpass · 16.8 MP per camera" },
      { label: "Lenses", value: "10.5 cm entrance pupil · f/1.4 · 7-element athermal lens assemblies" },
      { label: "Orbit (JPL -95)", value: "108,400 × 376,300 km HEO · 37° inclination · 13.7-day 2:1 lunar resonance" },
      { label: "Power", value: "530 W · two single-axis GaAs solar wings (~400 W)" },
    ],
    parts: [
      { id: "cams", label: "Four Wide-Field Cameras", kicker: "Science payload", highlight: "24° × 96° combined field · 16 CCDs total · cooled to −80 °C", detail: "Each camera has four 2048×2048 back-illuminated CCDs; together they tile 2,300 deg² per 27-day sector.", pos: [0, 0, 1.0] },
      { id: "bus", label: "LEOStar-2/750 Bus", kicker: "Spacecraft", highlight: "3-axis stabilized · 4 reaction wheels + 4 hydrazine thrusters · <3″ pointing", detail: "Star trackers hold sub-arcsecond stability so transits of a few parts per million are detectable.", pos: [0, 0, -0.4] },
      { id: "solar", label: "Dual Solar Array Wings", kicker: "Power", highlight: "2 × 1.1 × 0.89 m GaAs panels · single-axis articulation", detail: "Wings track the Sun while the cameras stare fixed at their sector.", pos: [1.9, 0, 0] },
      { id: "ka", label: "Ka-band Antenna", kicker: "Data downlink", highlight: "100 Mbps science downlink at perigee passes", detail: "Full-frame images every 30 min and 2-min target pixels stream down each orbit.", pos: [0, -0.5, -0.6] },
    ],
    timeline: [
      { date: "18 Apr 2018", text: "Falcon 9 launches TESS into a supersynchronous transfer orbit." },
      { date: "2018–2020", text: "Prime mission maps 85% of the sky in 26 sectors; finds 2,600+ planet candidates." },
      { date: "2020–2026", text: "Extended missions keep surveying — TESS Objects of Interest now feed JWST follow-up worldwide." },
      { date: "2022", text: "Confirms LHS 3844 b and dozens of small rocky worlds around nearby M dwarfs." },
    ],
    portrait: { radius: 2.1, focus: [0, 0, 0], dir: [0.62, 0.4, 0.7] },
    full: { radius: 2.4, focus: [0, 0, 0], dir: [0.66, 0.42, 0.66] },
    materialNote: "Official NASA TESS (B) GLB with embedded textures plus 4K solar cells, gold MLI, silver foil and AR-coated lens glass.",
    imageNote: "3D geometry: official NASA 3D Resources TESS (B) GLB (public domain), scaled to 3.9 m deployed span. Orbit: JPL Horizons -95.",
  },

  /* ------------------------------------------------------------------ */
  /* 11 · WMAP (WILKINSON MICROWAVE ANISOTROPY PROBE)                    */
  /* ------------------------------------------------------------------ */
  {
    id: "wmap",
    index: "11",
    name: "WMAP CMB Observatory",
    shortName: "WMAP",
    orbitBadge: "1.07 AU · Helio",
    spanMeters: 5.0,
    dimensionsLabel: "3.8 m tall × 5.0 m wide",
    keywords: ["wmap", "wilkinson", "microwave anisotropy probe", "cmb", "cosmic microwave background", "big bang", "cosmology", "l2", "graveyard orbit", "-165", "radiometer"],
    epithet: "The mapmaker of the baby universe — measuring the cosmic microwave background to 0.2° precision",
    agency: "NASA · GSFC · Princeton (Lyman Page team) · NRAO",
    launched: "30 June 2001 · Delta II 7425-10 from Cape Canaveral",
    status: "Retired 20 Oct 2010 · In heliocentric graveyard orbit (~1.07 AU, ~7% beyond Earth's orbit)",
    accent: "#e8d48b",
    nearBody: null,
    tagline:
      "Two back-to-back 1.4 × 1.6 m Gregorian dishes fed five radiometer bands (23–94 GHz) to measure temperature differences of the Big Bang's afterglow across the whole sky.",
    intro:
      "From a Lissajous orbit around Sun–Earth L2, WMAP spun once every 2 minutes and precessed hourly, scanning the entire sky every 6 months while its 5 m solar array kept the instruments shaded at 90 K. Its nine-year data fixed the universe's age at 13.77 billion years.",
    specs: [
      { label: "Dimensions", value: "3.8 m tall × 5.0 m wide (5 m solar base disk)" },
      { label: "Mass", value: "840 kg at launch · 419 W" },
      { label: "Optics", value: "Back-to-back Gregorian primaries 1.4 × 1.6 m + 0.9 × 1.0 m secondaries" },
      { label: "Bands", value: "K/Ka/Q/V/W = 23, 33, 41, 61, 94 GHz · 20 radiometer channels · 0.22°–0.88° beams" },
      { label: "Orbit (JPL -165)", value: "Lissajous about L2 2001–2010 → heliocentric graveyard ~1.07 AU since Sep 2010" },
      { label: "Resolution", value: "13 arcmin FWHM at W band · full-sky maps every 6 months" },
    ],
    parts: [
      { id: "dishes", label: "Twin Gregorian Reflector Dishes", kicker: "Microwave optics", highlight: "Two 1.4 × 1.6 m primaries facing opposite directions", detail: "Differential radiometers compare the two beams to cancel instrument noise — the key to measuring 10 µK CMB ripples.", pos: [0, 0.8, 0.6] },
      { id: "defl", label: "Sun-Shield Deflectors", kicker: "Thermal", highlight: "V-shaped shields angled 22.5° from the Sun line", detail: "Blocked sunlight so the 90 K focal plane stayed perfectly stable during sky scans.", pos: [0, -0.4, 0.9] },
      { id: "base", label: "5 m Solar Array Base Disk", kicker: "Power", highlight: "3.1 m² GaAs/Ge array · 419 W · NiH₂ battery", detail: "Doubles as the sunshield, keeping the whole instrument in shadow during observations.", pos: [0, -1.2, 0] },
      { id: "instr", label: "Focal Plane Radiometer Assembly", kicker: "Detectors", highlight: "HEMT amplifiers passively cooled to ~90 K", detail: "Processed 200+ billion samples over nine years into the definitive CMB temperature and polarization maps.", pos: [0, 0.2, -0.4] },
    ],
    timeline: [
      { date: "30 Jun 2001", text: "Delta II launches MAP (later WMAP) toward L2." },
      { date: "Feb 2003", text: "First-year CMB maps released — the 'baby picture of the universe' with 0.2° resolution." },
      { date: "2008", text: "Seven-year data pin the universe's age to 13.73 ± 0.12 Gyr and its geometry to flat within 0.5%." },
      { date: "Sep–Oct 2010", text: "Science ops end Aug 2010; thrusters send WMAP into a heliocentric graveyard orbit; switched off 20 Oct 2010." },
    ],
    portrait: { radius: 2.7, focus: [0, 0, 0], dir: [-0.6, 0.45, 0.7] },
    full: { radius: 3.0, focus: [0, 0, 0], dir: [-0.64, 0.47, 0.68] },
    materialNote: "Official NASA WMAP GLB with 4K microwave-dish faces, gold deflectors, silver foil and dark instrument bus.",
    imageNote: "3D geometry: official NASA 3D Resources WMAP GLB (public domain), scaled to 3.8 m × 5.0 m. Orbit: heliocentric graveyard (~1.07 AU) from JPL Horizons -165 + analytic continuation.",
  },
];

export const PROBE_BY_ID = new Map(PROBES.map((p) => [p.id, p]));

export function getProbe(id: ProbeId): ProbeData {
  return PROBE_BY_ID.get(id) ?? PROBES[0];
}
