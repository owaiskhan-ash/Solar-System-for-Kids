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

export type ProbeId = "iss" | "hubble" | "jwst" | "kepler";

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
];

export const PROBE_BY_ID = new Map(PROBES.map((p) => [p.id, p]));

export function getProbe(id: ProbeId): ProbeData {
  return PROBE_BY_ID.get(id) ?? PROBES[0];
}
