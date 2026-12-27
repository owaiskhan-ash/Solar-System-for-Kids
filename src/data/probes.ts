/**
 * Spacecraft gallery data.
 *
 * Dimensions, masses, instrument names, launch dates and mission milestones are
 * taken from NASA/JPL, NASA NSSDCA and ESA published fact sheets for each
 * mission. Figures are the published values; where a figure changed over the
 * mission the source and epoch are named in the copy. Presentation notes
 * ("4K" etc.) refer to the assets shipped with this app, not to NASA data.
 */

export type ProbeId = "voyager" | "cassini" | "juno" | "newhorizons";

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
  /** Bounding radius (metres) to fit in view for this framing. */
  radius: number;
  /** Where the camera looks, in model-space metres. */
  focus: [number, number, number];
  /** Unit-ish direction from focus to camera. */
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
  epithet: string;
  agency: string;
  launched: string;
  status: string;
  accent: string;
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
  {
    id: "voyager",
    index: "01",
    name: "Voyager 1",
    shortName: "Voyager",
    epithet: "The farthest machine we have ever made",
    agency: "NASA · Jet Propulsion Laboratory",
    launched: "5 September 1977 · Titan IIIE–Centaur",
    status: "Interstellar space since 25 August 2012 · ≈ 172.8 AU from the Sun (late 2026)",
    accent: "#f3c17c",
    tagline:
      "A 3.7-metre dish, 13 metres of magnetometer boom and a gold record — still calling home from about 25 billion kilometres away.",
    intro:
      "Built to tour the outer planets for five years, Voyager 1 is now in interstellar space. Its scans of Jupiter and Saturn rewrote the textbooks; its cameras were switched off decades ago, but its particles and fields instruments keep sampling the gas between the stars.",
    specs: [
      { label: "Launch vehicle", value: "Titan IIIE–Centaur, Cape Canaveral" },
      { label: "Launch mass", value: "815 kg (dry ≈ 720 kg)" },
      { label: "High-gain antenna", value: "3.7 m parabolic dish, X- & S-band" },
      { label: "Bus", value: "Decagonal, 1.78 m across × 0.47 m high, ten bays" },
      { label: "Power", value: "3 × MHW-RTG · ≈ 470 W at launch (decays each year)" },
      { label: "Booms", value: "13 m magnetometer · 3 m science + scan platform · 3.7 m RTG" },
      { label: "Whip antennas", value: "2 × 10 m (plasma wave & radio astronomy)" },
      { label: "Speed / distance", value: "≈ 17 km/s · ≈ 172.8 AU (25.8 billion km) from the Sun" },
    ],
    parts: [
      {
        id: "hga",
        label: "High-gain antenna",
        kicker: "Communications",
        highlight: "3.7 m parabolic reflector · X- and S-band",
        detail:
          "Voyager is three-axis stabilised and keeps this 3.7 m dish pointed at Earth. From 25 billion kilometres its roughly 23 W X-band transmitter takes about 23 hours to reach the Deep Space Network.",
        pos: [0, 1.72, 0.55],
      },
      {
        id: "bus",
        label: "Decagonal bus",
        kicker: "Structure",
        highlight: "1.78 m across flats · 0.47 m tall · ten bays",
        detail:
          "Ten aluminium bays hold the computers, gyros, radio and science electronics. The scanned-image processors, tape recorder and attitude-control system all live inside this shallow ten-sided prism.",
        pos: [0.55, -0.18, 0.95],
      },
      {
        id: "record",
        label: "Golden Record",
        kicker: "Message",
        highlight: "Gold-plated copper phonograph disc · 30 cm",
        detail:
          "A gold-plated copper record on the bus carries 115 images, greetings in 55 languages, natural sounds and 90 minutes of music, plus a pulsar map and playback instructions. The cover is electroplated uranium so it remains datable for a billion years.",
        pos: [0.3, -0.08, 1.0],
      },
      {
        id: "scan",
        label: "Science boom & scan platform",
        kicker: "Remote sensing",
        highlight: "3 m boom · steerable platform at its end",
        detail:
          "The scan platform carries the narrow- and wide-angle cameras, infrared and ultraviolet spectrometers and the photopolarimeter. It was pointed at Jupiter, Saturn and their moons while the bus itself stayed locked on Earth.",
        pos: [2.9, 0.55, 0.5],
      },
      {
        id: "rtg",
        label: "RTG boom",
        kicker: "Power",
        highlight: "3 × radioisotope thermoelectric generators · ≈ 470 W at launch",
        detail:
          "Three plutonium-238 RTGs are stacked in tandem at the end of a 3.7 m truss, angled so their waste heat and radiation do not affect the instruments. Electrical output falls by a few watts every year.",
        pos: [-2.35, -0.98, 1.22],
      },
      {
        id: "mag",
        label: "Magnetometer boom",
        kicker: "Fields & particles",
        highlight: "13 m · four magnetometers, sensors near the tip",
        detail:
          "The longest structure Voyager deploys keeps the magnetometers far from the spacecraft's own magnetic interference. These sensors discovered the boundary of the heliosphere and continue to measure the interstellar magnetic field.",
        pos: [-2.25, 1.9, -11.2],
      },
      {
        id: "whips",
        label: "Plasma-wave whip antennas",
        kicker: "Radio & plasma",
        highlight: "2 × 10 m, mutually perpendicular",
        detail:
          "Two long whip antennas serve the Plasma Wave Subsystem and the Planetary Radio Astronomy experiment. They listen to plasma oscillations and to radio bursts from Jupiter's aurorae and Saturn's lightning.",
        pos: [3.4, 1.35, 2.6],
      },
    ],
    timeline: [
      { date: "5 Mar 1979", text: "Jupiter flyby: discovered active volcanism on Io, a faint ring and two new moons." },
      { date: "12 Nov 1980", text: "Saturn flyby: passed Titan and used its gravity to bend the trajectory out of the ecliptic." },
      { date: "14 Feb 1990", text: "Pale Blue Dot: turned around at 6 billion km for a last family portrait of the planets." },
      { date: "25 Aug 2012", text: "Crossed the heliopause, becoming the first spacecraft in interstellar space." },
      { date: "18 Nov 2026", text: "Became the first human-made object to be one light-day (≈ 25.9 billion km) from Earth." },
    ],
    portrait: { radius: 3.9, focus: [0.1, 0.72, 0], dir: [0.58, 0.34, 1] },
    full: { radius: 8.6, focus: [-0.45, 0.4, -4.6], dir: [0.55, 0.36, 1] },
    materialNote: "Gold MLI foil · quilted thermal blanket · brushed spacecraft alloy — 4096² albedo maps with normal and roughness/metalness maps.",
    imageNote: "Procedurally modelled from NASA/JPL published dimensions (not an official NASA model). Credit: NASA/JPL-Caltech.",
  },

  /* ------------------------------------------------------------------ */
  {
    id: "cassini",
    index: "02",
    name: "Cassini–Huygens",
    shortName: "Cassini",
    epithet: "Thirteen years at Saturn, and a probe on Titan",
    agency: "NASA · JPL · ESA · ASI",
    launched: "15 October 1997 · Titan IV(401)B–Centaur",
    status: "Shown in Saturn orbit (mission site) · Cassini's mission ended 15 September 2017",
    accent: "#e7cfa0",
    tagline:
      "The largest interplanetary spacecraft ever built, carrying Europe's Huygens probe to the surface of Titan.",
    intro:
      "Cassini spent thirteen years looping through the Saturn system, peering through Titan's haze with radar, watching Enceladus's water plumes and sky-diving between Saturn and its rings. It is shown orbiting Saturn here at its mission location, with its historical mission dates below.",
    specs: [
      { label: "Launch mass", value: "5,655 kg incl. 3,132 kg propellant and 349 kg Huygens" },
      { label: "Height", value: "6.8 m tall (HGA to engine bells)" },
      { label: "High-gain antenna", value: "4 m Cassegrain, X/Ku/Ka/S-band; also a radar antenna" },
      { label: "Bus", value: "12-bay aluminium bus + penthouse; S-, X- and Ka-band radios" },
      { label: "Power", value: "3 RTGs · ≈ 300 W each at the start, ≈ 640 W total by end of mission" },
      { label: "Booms", value: "10.5 m magnetometer boom · 16 × 0.5 N hydrazine thrusters" },
      { label: "Main engines", value: "2 × 445 N gimballed bipropellant (one spare)" },
      { label: "Huygens probe", value: "2.7 m diameter · 349 kg · built by ESA" },
    ],
    parts: [
      {
        id: "hga",
        label: "4 m high-gain antenna",
        kicker: "Communications & radar",
        highlight: "Graphite-epoxy Cassegrain dish · 4 m",
        detail:
          "The dish is Cassini's main link to Earth and also a radar antenna: it penetrated Titan's haze and measured the rings. During the inner-Solar-System cruise it doubled as a sunshade, pointed at the Sun with the rest of the spacecraft in its shadow.",
        pos: [0, 3.08, 0.6],
      },
      {
        id: "bus",
        label: "12-bay electronics bus",
        kicker: "Structure & avionics",
        highlight: "1.2 m across · 0.85 m tall · 12 bays + penthouse",
        detail:
          "An aluminium bus of twelve bays (plus a penthouse for radar electronics) holds the command and data subsystem, solid-state recorders, reaction-wheel electronics and imaging electronics. Louvres on the outer faces control heat loss.",
        pos: [1.35, 1.6, 0.4],
      },
      {
        id: "huygens",
        label: "Huygens probe",
        kicker: "ESA · Titan lander",
        highlight: "2.7 m · 349 kg · landed 14 January 2005",
        detail:
          "Carried on the orbiter's side, Huygens separated on 25 December 2004 and descended under three parachutes into Titan's atmosphere. Its heat shield absorbed the entry heating, and its instruments sent back the first pictures from the surface of another moon.",
        pos: [0, 1.45, 2.1],
      },
      {
        id: "rtg",
        label: "RTG cluster",
        kicker: "Power",
        highlight: "3 × radioisotope generators around the lower module",
        detail:
          "Three RTGs using 10.9 kg of plutonium dioxide each generate heat that thermocouples turn into electricity. That power keeps the Huygens relay, heaters and instruments running 1.4 billion kilometres from the Sun.",
        pos: [-1.78, 0.62, 1.02],
      },
      {
        id: "mag",
        label: "Magnetometer boom",
        kicker: "Magnetosphere",
        highlight: "10.5 m triangular fibreglass lattice",
        detail:
          "The lattice boom holds inboard and outboard fluxgate magnetometers well away from the spacecraft's own electrical noise. They mapped Saturn's magnetic field and sensed the induced signature of Enceladus's subsurface ocean.",
        pos: [6.35, 5.95, 4.1],
      },
      {
        id: "pallet",
        label: "Remote sensing pallet",
        kicker: "Imaging & spectroscopy",
        highlight: "ISS cameras · VIMS · CIRS",
        detail:
          "On the -Z side of the bus, the camera and spectrometer pallet pointed at Saturn and its moons. Imaging science showed Titan's lakes and seas of liquid methane and ethane, and the plume of Enceladus.",
        pos: [0, 2.0, -2.3],
      },
      {
        id: "engines",
        label: "Main engines",
        kicker: "Propulsion",
        highlight: "2 × 445 N bipropellant (one spare)",
        detail:
          "Cassini used its main engines for the 96-minute Saturn Orbit Insertion burn on 1 July 2004, firing against the direction of travel to be captured into orbit. Sixteen small hydrazine thrusters handled the rest.",
        pos: [-0.34, -0.32, 0.28],
      },
    ],
    timeline: [
      { date: "1 Jul 2004", text: "Saturn Orbit Insertion after a seven-year cruise with four gravity assists." },
      { date: "14 Jan 2005", text: "Huygens lands on Titan and sends back the first images from its surface." },
      { date: "2005–2015", text: "Enceladus's water plumes and a global subsurface ocean discovered; Titan's methane seas mapped." },
      { date: "15 Sep 2017", text: "Grand Finale: 22 orbits through the gap between Saturn and its rings, ending in Saturn's atmosphere." },
    ],
    portrait: { radius: 4.3, focus: [0, 1.55, 0.1], dir: [-0.5, 0.34, 1] },
    full: { radius: 8.4, focus: [2.2, 2.5, 1.3], dir: [0.5, 0.32, 1] },
    materialNote: "White Cassegrain dish · gold and silver thermal blankets · carved AQ60-style heat shield · aluminium bus — 4096² PBR albedo maps.",
    imageNote: "Procedurally modelled from NASA/JPL and ESA published dimensions (not an official mission model). Credit: NASA/JPL-Caltech/ESA.",
  },

  /* ------------------------------------------------------------------ */
  {
    id: "juno",
    index: "03",
    name: "Juno",
    shortName: "Juno",
    epithet: "A spinning observatory in Jupiter's radiation belts",
    agency: "NASA · JPL · Southwest Research Institute",
    launched: "5 August 2011 · Atlas V 551",
    status: "In polar orbit around Jupiter since 5 July 2016 · extended mission EM2 through September 2028",
    accent: "#8fc4e8",
    tagline:
      "Three enormous solar wings, a hexagonal titanium lightning-proof vault, and an orbit that dives between Jupiter's poles and its cloud tops.",
    intro:
      "Juno is solar-powered where every earlier outer-planet probe used nuclear power. It spins twice a minute for stability, letting its instruments sweep Jupiter on every revolution. Its microwave radiometer sees a hundred kilometres into the atmosphere, while the magnetometers map the planet's magnetic field in three dimensions.",
    specs: [
      { label: "Launch mass", value: "3,625 kg (1,593 kg dry + 2,032 kg propellant)" },
      { label: "Bus", value: "Hexagonal prism, 3.5 m across × 3.5 m tall, carbon composite" },
      { label: "Solar wings", value: "3 wings, each ≈ 9 m × 2.7 m · 20 m span · 11 panels · 18,698 GaAs cells" },
      { label: "Power", value: "≈ 486 W at Jupiter (about 18 kW near Earth); 2 × 55 A·h Li-ion batteries" },
      { label: "High-gain antenna", value: "2.5 m shaped Gregorian, X- and Ka-band" },
      { label: "Spin rate", value: "≈ 2 RPM spin-stabilised for science operations" },
      { label: "Radiation vault", value: "Titanium, 0.8 × 0.8 × 0.6 m, ≈ 150 kg, walls up to 1 cm" },
      { label: "Instruments", value: "MWR · JADE · JEDI · Waves · UVS · JIRAM · JunoCam · FGM · ASC · SHM · Gravity Science" },
    ],
    parts: [
      {
        id: "wings",
        label: "Solar-array wings",
        kicker: "Power",
        highlight: "3 wings · 20 m tip-to-tip · 18,698 ultra-triple-junction GaAs cells",
        detail:
          "Juno is the first outer-planet mission to fly on solar power. Two wings carry four panels each and the third carries three plus a magnetometer boom. At Jupiter, where sunlight is 25 times weaker than at Earth, the cells still make roughly 486 W.",
        pos: [-3.1, 0.3, 5.37],
      },
      {
        id: "bus",
        label: "Hexagonal bus",
        kicker: "Structure",
        highlight: "3.5 m across × 3.5 m tall · composite honeycomb",
        detail:
          "A two-deck hexagonal prism of carbon-composite panels carries the fuel tanks, propulsion module and instrument deck. Juno spins about the long axis of the bus at about 2 RPM, so the whole spacecraft acts as a scanning platform.",
        pos: [-1.1, 0.55, 1.4],
      },
      {
        id: "hga",
        label: "2.5 m high-gain antenna",
        kicker: "Communications",
        highlight: "Shaped Gregorian dish · X/Ka-band",
        detail:
          "The 2.5 m antenna is aligned with the spin axis and is re-pointed at Earth between passes. During cruise, when Juno flew inside Earth's orbit on its way to Jupiter, the dish was turned toward the Sun to shade the spacecraft.",
        pos: [0, 3.02, 0.6],
      },
      {
        id: "vault",
        label: "Titanium radiation vault",
        kicker: "Survival",
        highlight: "0.8 × 0.8 × 0.6 m · ≈ 150 kg · walls up to 1 cm",
        detail:
          "Jupiter's radiation belts would fry ordinary avionics within months. Juno's first-of-its-kind titanium vault sits between the bus and the high-gain antenna, enclosing the critical electronics and the star-tracker sensors in a 150 kg shield.",
        pos: [0.58, 2.46, 0.55],
      },
      {
        id: "mag",
        label: "MAG boom & magnetometers",
        kicker: "Magnetic field",
        highlight: "Fluxgate + scalar helium magnetometers at the third wing's tip",
        detail:
          "Mounted at the end of the third wing, the magnetometer boom keeps the sensors away from the spacecraft's own currents. Together the fluxgate magnetometer (FGM) and scalar helium magnetometer (SHM) map Jupiter's field and its dynamo.",
        pos: [-4.85, 0.35, -8.3],
      },
      {
        id: "junocam",
        label: "JunoCam",
        kicker: "Public imaging",
        highlight: "2-megapixel push-frame camera",
        detail:
          "JunoCam was included for education and outreach, and it has become one of the mission's most visible instruments. Its images of Jupiter's polar cyclones and cloud decks are posted raw for the public to process.",
        pos: [1.42, 2.28, 0.98],
      },
      {
        id: "engine",
        label: "LEROS-1b main engine",
        kicker: "Propulsion",
        highlight: "≈ 645 N bipropellant · shielded bell",
        detail:
          "A single LEROS-1b engine performed Jupiter Orbit Insertion on 4 July 2016 and later period-reduction burns. The bell is closed behind a micrometeoroid shield except during burns, with hydrazine thrusters handling attitude control.",
        pos: [0.55, -2.62, 0.35],
      },
    ],
    timeline: [
      { date: "4 Jul 2016", text: "Jupiter Orbit Insertion: a 35-minute engine burn captured Juno into a polar orbit after a five-year cruise." },
      { date: "2016–2021", text: "First 3D map of Jupiter's magnetic and gravity fields; eight Earth-sized cyclones found around both poles; a new radiation belt discovered." },
      { date: "2021–2024", text: "First extended mission after the 35-orbit prime mission: flybys of Ganymede (2021), Europa (2022) and Io (2023–24)." },
      { date: "Oct 2025–2028", text: "Second extended mission (EM2) approved through September 2028 — Juno keeps orbiting Jupiter, with no deorbit planned." },
    ],
    portrait: { radius: 4.9, focus: [0.1, 0.55, 0], dir: [0.5, 0.44, 1] },
    full: { radius: 11.0, focus: [0, 0.1, 0], dir: [0.55, 0.46, 1] },
    materialNote: "Photovoltaic cell array (8 × 8 cells per tile) · gold MLI · quilted composite blanket · spacecraft alloy — 4096² albedo maps, tangent normals and ORM.",
    imageNote: "Procedurally modelled from NASA/JPL published dimensions (not an official mission model). Credit: NASA/JPL-Caltech/SwRI/MSSS.",
  },

  /* ------------------------------------------------------------------ */
  {
    id: "newhorizons",
    index: "04",
    name: "New Horizons",
    shortName: "New Horizons",
    epithet: "Nine and a half years to Pluto, one flyby to remember",
    agency: "NASA · Johns Hopkins APL · Southwest Research Institute",
    launched: "19 January 2006 · Atlas V 551 / STAR 48B",
    status: "Active in the Kuiper Belt · ≈ 66.4 AU from the Sun (late 2026) · Pluto flyby 2015, Arrokoth flyby 2019",
    accent: "#c3abe8",
    tagline:
      "A triangular, blanket-wrapped bus with a 2.1 m dish and one radioisotope generator — fast enough to reach Pluto in nine and a half years.",
    intro:
      "New Horizons left Earth faster than any spacecraft before it and kept going. After a Jupiter gravity assist it crossed the orbit of Neptune and, on 14 July 2015, passed 12,472 km above Pluto, revealing nitrogen-ice plains, water-ice mountains and a layered blue haze. Four years later it repeated the feat at the Kuiper Belt object Arrokoth.",
    specs: [
      { label: "Launch mass", value: "478 kg (401 kg dry + 77 kg hydrazine)" },
      { label: "Dimensions", value: "0.7 × 2.1 × 2.7 m triangular bus" },
      { label: "High-gain antenna", value: "2.1 m Cassegrain, X-band, > 42 dBi" },
      { label: "Power", value: "1 GPHS-RTG · 245.7 W at launch · 202 W at Pluto" },
      { label: "Science payload", value: "31 kg · LORRI · Ralph · Alice · REX · SWAP · PEPSSI · SDC" },
      { label: "Departure speed", value: "16.26 km/s — fastest interplanetary launch on record" },
      { label: "Distance from Sun", value: "≈ 66.4 AU (9.93 billion km) in Dec 2026 · moving out at ~13.5 km/s" },
      { label: "Jupiter assist", value: "28 February 2007 · cut three years from the trip to Pluto" },
      { label: "Downlink at Pluto", value: "600 bit/s; the full encounter data set took about 15 months" },
    ],
    parts: [
      {
        id: "hga",
        label: "2.1 m high-gain antenna",
        kicker: "Communications",
        highlight: "2.1 m Cassegrain · X-band · > 42 dBi",
        detail:
          "A 2.1 m composite dish sends data home across the outer Solar System. Because all the cameras are fixed to the body, New Horizons has to turn the entire spacecraft between imaging and transmitting its results.",
        pos: [1.18, 0.36, 0.72],
      },
      {
        id: "bus",
        label: "Triangular bus",
        kicker: "Structure",
        highlight: "0.7 m thick × 2.1 × 2.7 m · blanket-wrapped honeycomb",
        detail:
          "A 7075 aluminium central tube houses the titanium hydrazine tank; aluminium honeycomb sandwich panels form the thick triangular body. The structure shields the electronics from the RTG's radiation, and multilayer insulation blankets cover almost every surface.",
        pos: [-0.2, 0.52, 0.58],
      },
      {
        id: "rtg",
        label: "GPHS-RTG",
        kicker: "Power",
        highlight: "Single generator · 9.75 kg Pu-238 · 245.7 W at launch",
        detail:
          "A single General Purpose Heat Source RTG — originally a spare from the Cassini programme — protrudes from one vertex of the triangle on a four-sided titanium mount. Its output fell to about 202 W by the time New Horizons reached Pluto.",
        pos: [-2.82, 0.32, 0],
      },
      {
        id: "lorri",
        label: "LORRI",
        kicker: "Imaging",
        highlight: "20.8 cm Ritchey–Chrétien telescope",
        detail:
          "The Long Range Reconnaissance Imager is a 20.8 cm telescope with a 1024 × 1024 CCD. During the Pluto flyby it resolved surface features as small as about 80 metres across from closest approach.",
        pos: [1.24, 0.32, 1.2],
      },
      {
        id: "ralph",
        label: "Ralph & Alice",
        kicker: "Spectroscopy",
        highlight: "Visible/near-IR imager + UV imaging spectrometer",
        detail:
          "Ralph images the surface in visible and near-infrared light and maps its composition; Alice is an ultraviolet imaging spectrometer that probed Pluto's atmosphere and measured its escape. REX, a radio-science experiment sharing the antenna, sounded the atmosphere as the spacecraft passed behind Pluto.",
        pos: [1.18, -0.36, -1.16],
      },
      {
        id: "sdc",
        label: "Student Dust Counter",
        kicker: "Fields & particles",
        highlight: "Built by students · first student instrument on a NASA planetary mission",
        detail:
          "A thin detector panel on the underside counts microscopic dust impacts, mapping the density of the Kuiper Belt from inside. SWAP and PEPSSI, mounted elsewhere on the bus, measure the solar wind and energetic particles.",
        pos: [0.15, -0.54, 0.62],
      },
    ],
    timeline: [
      { date: "19 Jan 2006", text: "Launched at 16.26 km/s, the fastest interplanetary departure speed on record." },
      { date: "28 Feb 2007", text: "Jupiter gravity assist: a 2.3 km/s boost plus close-up observations of Jupiter's storms and Io's volcanoes." },
      { date: "14 Jul 2015", text: "Pluto flyby at 12,472 km: nitrogen-ice plains, 3.5 km water-ice mountains and a layered blue haze." },
      { date: "1 Jan 2019", text: "Arrokoth flyby: the most distant, most primitive object ever explored at close range." },
    ],
    portrait: { radius: 2.05, focus: [0.05, 0.05, 0], dir: [1.0, 0.32, 0.86] },
    full: { radius: 2.85, focus: [-0.5, 0.0, 0], dir: [1.0, 0.34, 0.86] },
    materialNote: "Thermal blanket-wrapped composite bus · gold MLI around the RTG mount · alloy structure · photovoltaic calibration cells — 4096² PBR albedo maps.",
    imageNote: "Procedurally modelled from NASA/JHUAPL/SwRI published dimensions (not an official mission model). Credit: NASA/Johns Hopkins APL/SwRI.",
  },
];

export const PROBE_BY_ID = new Map(PROBES.map((p) => [p.id, p]));

export function getProbe(id: ProbeId): ProbeData {
  return PROBE_BY_ID.get(id) ?? PROBES[0];
}
