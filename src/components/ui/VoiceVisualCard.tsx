import { memo, useEffect, useMemo, useRef } from "react";

export type DiagramKind =
  | "solar_spectral"
  | "solar_mass_share"
  | "solar_layers"
  | "core_fusion"
  | "solar_granulation"
  | "solar_corona_loops"
  | "light_beam"
  | "mercury_size"
  | "mercury_orbit"
  | "mercury_exosphere"
  | "mercury_iron_core"
  | "mercury_day_year"
  | "venus_twin_size"
  | "venus_pressure"
  | "venus_melt_lead"
  | "venus_retrograde"
  | "earth_goldilocks"
  | "earth_biosphere"
  | "earth_oceans"
  | "earth_atmosphere"
  | "earth_orbit_365"
  | "moon_distance"
  | "moon_tidal_lock"
  | "moon_tilt_lock"
  | "moon_apollo"
  | "mars_rust_dust"
  | "mars_canyon"
  | "mars_riverbeds"
  | "mars_ancient_past"
  | "jupiter_size"
  | "jupiter_mass"
  | "jupiter_spin"
  | "jupiter_metallic_h"
  | "saturn_razor_thin"
  | "saturn_ice_particles"
  | "saturn_float_water"
  | "saturn_hexagon"
  | "uranus_methane"
  | "uranus_orbit_84"
  | "uranus_seasons"
  | "uranus_rings_moons"
  | "neptune_distance"
  | "neptune_internal_heat"
  | "neptune_orbit_165"
  | "neptune_triton"
  | "moon_volcano"
  | "moon_subsurface_ocean"
  | "moon_binary_orbit"
  | "moon_methane_rain"
  | "scope_mirror_focus"
  | "scope_transit_dip"
  | "scope_lagrange_l2"
  | "scope_all_sky_scan"
  | "probe_flyby_slingshot"
  | "probe_solar_dive"
  | "temp_swing"
  | "greenhouse"
  | "magnetosphere"
  | "volcano_scale"
  | "storm_spot"
  | "ring_plane"
  | "axial_tilt"
  | "supersonic_wind"
  | "tides"
  | "orbit_earth"
  | "event_horizon"
  | "pulsar_beams"
  | "comet_tails"
  | "starquake"
  | "deep_probe";

export interface VisualCue {
  at: number;
  until: number;
  tag: string;
  stat: string;
  title: string;
  detail: string;
  accent: string;
  diagram: DiagramKind;
}

type CueTuple = [number, number, string, string, string, string, string, DiagramKind];
const expandCues = (rows: CueTuple[]): VisualCue[] =>
  rows.map(([at, until, tag, stat, title, detail, accent, diagram]) => ({
    at, until, tag, stat, title, detail, accent, diagram,
  }));

export const VOICE_VISUAL_CUES: Record<string, VisualCue[]> = {
  // 7 bespoke, phrase-synced Sun flashcards covering every clause of Kore's narration
  sun: [
    {
      at: 0.0,
      until: 0.18,
      tag: "SOLAR CLASS · G2V",
      stat: "G2V Star",
      title: "Yellow Dwarf Main-Sequence",
      detail: "Balanced mid-temperature star shining steadily for 4.6B years",
      accent: "#ffd57e",
      diagram: "solar_spectral",
    },
    {
      at: 0.18,
      until: 0.297,
      tag: "SOLAR MASS SHARE",
      stat: "99.86%",
      title: "Dominates the Solar System",
      detail: "332,900 Earths — all 8 planets combined are just 0.14%",
      accent: "#ffb347",
      diagram: "solar_mass_share",
    },
    {
      at: 0.297,
      until: 0.398,
      tag: "NUCLEAR CORE",
      stat: "15,000,000 K",
      title: "Superheated Stellar Heart",
      detail: "Crushing gravity heats the core 2,600× hotter than its surface",
      accent: "#ff7b29",
      diagram: "solar_layers",
    },
    {
      at: 0.398,
      until: 0.557,
      tag: "HYDROGEN FUSION",
      stat: "600M t/s",
      title: "Hydrogen → Helium Engine",
      detail: "4M metric tons of mass convert to pure energy every second",
      accent: "#ff9234",
      diagram: "core_fusion",
    },
    {
      at: 0.557,
      until: 0.645,
      tag: "PHOTOSPHERE",
      stat: "5,772 K",
      title: "Boiling Plasma Surface",
      detail: "Continent-sized convection granules churn glowing plasma upward",
      accent: "#ffc259",
      diagram: "solar_granulation",
    },
    {
      at: 0.645,
      until: 0.80,
      tag: "SOLAR CORONA",
      stat: "1,000,000 K+",
      title: "Magnetic Prominence Loops",
      detail: "Superheated magnetic arches drive a million-degree outer halo",
      accent: "#ff8c42",
      diagram: "solar_corona_loops",
    },
    {
      at: 0.80,
      until: 1.0,
      tag: "SPEED OF LIGHT",
      stat: "8 min 20 sec",
      title: "150M km Across Space",
      detail: "Photons forged in Sol reach Earth at 299,792 km/s",
      accent: "#ffe6a3",
      diagram: "light_beam",
    },
  ],
  // 6 bespoke, phrase-synced Mercury flashcards covering every clause of Kore's narration
  mercury: [
    {
      at: 0.0,
      until: 0.246,
      tag: "INNERMOST PLANET",
      stat: "4,879 km Ø",
      title: "Smallest Planet in Sol",
      detail: "Only 38% the width of Earth — barely larger than our Moon",
      accent: "#c8bfb6",
      diagram: "mercury_size",
    },
    {
      at: 0.246,
      until: 0.379,
      tag: "SOLAR PROXIMITY",
      stat: "58M km",
      title: "Hugging the Blazing Sun",
      detail: "0.39 AU out — Sun appears 3× wider & 7× brighter than on Earth",
      accent: "#ffb36b",
      diagram: "mercury_orbit",
    },
    {
      at: 0.379,
      until: 0.494,
      tag: "NO ATMOSPHERE",
      stat: "Zero Air",
      title: "Heat Escapes to Space",
      detail: "No insulating air blanket — solar wind strips away its exosphere",
      accent: "#94a3b8",
      diagram: "mercury_exosphere",
    },
    {
      at: 0.494,
      until: 0.589,
      tag: "METALLIC INTERIOR",
      stat: "85% Iron Core",
      title: "Heavily Cratered Iron World",
      detail: "A giant iron core wrapped inside a thin, impact-scarred crust",
      accent: "#d6a77a",
      diagram: "mercury_iron_core",
    },
    {
      at: 0.589,
      until: 0.779,
      tag: "THERMAL EXTREMES",
      stat: "+430° / −180 °C",
      title: "610 °C Day–Night Swing",
      detail: "Scorching daylight bakes rock while shadow plunges into deep freeze",
      accent: "#ff9b54",
      diagram: "temp_swing",
    },
    {
      at: 0.779,
      until: 1.0,
      tag: "3:2 SPIN-ORBIT LOCK",
      stat: "176d Day",
      title: "Day Twice as Long as Year",
      detail: "One sunrise-to-sunrise takes 176 Earth days — two full 88-day years",
      accent: "#cbd5e1",
      diagram: "mercury_day_year",
    },
  ],
  // 5 bespoke, phrase-synced Venus flashcards
  venus: [
    {
      at: 0.0,
      until: 0.193,
      tag: "EARTH'S TWIN",
      stat: "95% Earth Size",
      title: "Nearly Identical Diameter",
      detail: "12,104 km wide — almost a mirror twin to Earth in size & gravity",
      accent: "#f5d08a",
      diagram: "venus_twin_size",
    },
    {
      at: 0.193,
      until: 0.425,
      tag: "RUNAWAY GREENHOUSE",
      stat: "Hottest World",
      title: "Trapped Solar Furnace",
      detail: "Hotter than Mercury despite orbiting nearly twice as far from Sol",
      accent: "#f5b864",
      diagram: "greenhouse",
    },
    {
      at: 0.425,
      until: 0.59,
      tag: "CRUSHING ATMOSPHERE",
      stat: "92× Earth Air",
      title: "CO₂ & Sulfuric Acid Clouds",
      detail: "Surface pressure equals being 900 meters deep under Earth's ocean",
      accent: "#eab308",
      diagram: "venus_pressure",
    },
    {
      at: 0.59,
      until: 0.736,
      tag: "SURFACE HEAT",
      stat: "465 °C",
      title: "Hot Enough to Melt Lead",
      detail: "Lead melts at 327 °C — Venus stays scorching hot day & night",
      accent: "#ff8c42",
      diagram: "venus_melt_lead",
    },
    {
      at: 0.736,
      until: 1.0,
      tag: "RETROGRADE SPIN",
      stat: "Backward Spin",
      title: "Sun Rises in the West",
      detail: "Spins clockwise on its axis — opposite almost every other planet",
      accent: "#fde68a",
      diagram: "venus_retrograde",
    },
  ],
  // 6 bespoke, phrase-synced Earth flashcards
  earth: [
    {
      at: 0.0,
      until: 0.194,
      tag: "GOLDILOCKS ZONE",
      stat: "3rd Planet · 1 AU",
      title: "Right Distance for Water",
      detail: "150M km from the Sun — not too hot, not too cold for liquid oceans",
      accent: "#34d399",
      diagram: "earth_goldilocks",
    },
    {
      at: 0.194,
      until: 0.322,
      tag: "LIVING BIOSPHERE",
      stat: "8.7M+ Species",
      title: "Only Known Harbor of Life",
      detail: "Thriving oceans, forests, and breathable air sustain life across Earth",
      accent: "#4ade80",
      diagram: "earth_biosphere",
    },
    {
      at: 0.322,
      until: 0.466,
      tag: "OCEAN WORLD",
      stat: "71% Water",
      title: "Dynamic Ocean Crust",
      detail: "Vast liquid oceans regulate climate across shifting tectonic plates",
      accent: "#38bdf8",
      diagram: "earth_oceans",
    },
    {
      at: 0.466,
      until: 0.596,
      tag: "BREATHABLE SKY",
      stat: "78% N₂ · 21% O₂",
      title: "Protective Air Shield",
      detail: "Ozone blocks harsh UV rays and burns up incoming meteoroids",
      accent: "#60a5fa",
      diagram: "earth_atmosphere",
    },
    {
      at: 0.596,
      until: 0.753,
      tag: "MAGNETOSPHERE",
      stat: "Solar Shield",
      title: "Deflects Charged Solar Wind",
      detail: "Molten iron dynamo generates magnetic lines guarding our atmosphere",
      accent: "#38bdf8",
      diagram: "magnetosphere",
    },
    {
      at: 0.753,
      until: 1.0,
      tag: "LUNAR STABILIZER",
      stat: "365.25 Days",
      title: "Moon-Stabilized Solar Orbit",
      detail: "Our large Moon anchors Earth's 23.4° tilt for steady, gentle seasons",
      accent: "#93c5fd",
      diagram: "earth_orbit_365",
    },
  ],
  // 5 bespoke, phrase-synced Mars flashcards
  mars: [
    {
      at: 0.0,
      until: 0.316,
      tag: "THE RED PLANET",
      stat: "Fe₂O₃ Rust Dust",
      title: "Iron-Oxide Basalt Plains",
      detail: "Fine oxidized iron dust blankets vast volcanic plains in rust red",
      accent: "#e86a42",
      diagram: "mars_rust_dust",
    },
    {
      at: 0.316,
      until: 0.503,
      tag: "OLYMPUS MONS",
      stat: "21.9 km High",
      title: "Tallest Volcano in Sol",
      detail: "Nearly 3× the height of Mount Everest and as wide as France",
      accent: "#f97316",
      diagram: "volcano_scale",
    },
    {
      at: 0.503,
      until: 0.693,
      tag: "VALLES MARINERIS",
      stat: "4,000 km Long",
      title: "Grand Canyon of Mars",
      detail: "7 km deep — spans the width of an entire continent",
      accent: "#f08c5c",
      diagram: "mars_canyon",
    },
    {
      at: 0.693,
      until: 0.848,
      tag: "ANCIENT WATER",
      stat: "Dry Rivers · Ice",
      title: "Carved Channels & Ice Caps",
      detail: "Winding dry river deltas and frozen polar caps lock ancient water",
      accent: "#7dd3fc",
      diagram: "mars_riverbeds",
    },
    {
      at: 0.848,
      until: 1.0,
      tag: "WETTER PAST",
      stat: "~3.8B Yrs Ago",
      title: "Once Warm & Ocean-Rich",
      detail: "A thicker early atmosphere once sustained lakes, rivers, and rain",
      accent: "#60a5fa",
      diagram: "mars_ancient_past",
    },
  ],
  // 6 bespoke, phrase-synced Jupiter flashcards
  jupiter: [
    {
      at: 0.0,
      until: 0.177,
      tag: "KING OF PLANETS",
      stat: "11× Earth Width",
      title: "Largest Planet in Sol",
      detail: "Over 1,300 Earths could fit inside Jupiter's colossal volume",
      accent: "#e0a96d",
      diagram: "jupiter_size",
    },
    {
      at: 0.177,
      until: 0.28,
      tag: "MASS DOMINANCE",
      stat: "2.5× All Others",
      title: "Heavier Than Every Planet",
      detail: "More massive than all 7 other Solar System planets combined",
      accent: "#f5c284",
      diagram: "jupiter_mass",
    },
    {
      at: 0.28,
      until: 0.362,
      tag: "FASTEST SPIN",
      stat: "9 hr 55 min",
      title: "Rapid 10-Hour Rotation",
      detail: "Spins at 45,000 km/h at the equator, visibly bulging its waist",
      accent: "#fbbf24",
      diagram: "jupiter_spin",
    },
    {
      at: 0.362,
      until: 0.523,
      tag: "ZONAL CLOUD BANDS",
      stat: "H₂ · He Belts",
      title: "Fierce Counter-Flowing Jets",
      detail: "Hydrogen-helium atmosphere sculpted into opposing storm bands",
      accent: "#f0a25e",
      diagram: "supersonic_wind",
    },
    {
      at: 0.523,
      until: 0.692,
      tag: "GREAT RED SPOT",
      stat: "> 1.3× Earth",
      title: "Centuries-Old Super-Vortex",
      detail: "Anticyclonic hurricane wider than Earth raging for 300+ years",
      accent: "#e06d53",
      diagram: "storm_spot",
    },
    {
      at: 0.692,
      until: 1.0,
      tag: "METALLIC HYDROGEN",
      stat: "20,000× Field",
      title: "Liquid Metal Dynamo",
      detail: "Crushing depth turns hydrogen metallic, driving a giant magnetosphere",
      accent: "#7dd3fc",
      diagram: "jupiter_metallic_h",
    },
  ],
  // 5 bespoke, phrase-synced Saturn flashcards
  saturn: [
    {
      at: 0.0,
      until: 0.302,
      tag: "EXPANSIVE RINGS",
      stat: "280,000 km",
      title: "Colossal Ring Halo",
      detail: "Spans nearly three-quarters of the distance from Earth to the Moon",
      accent: "#e8d29c",
      diagram: "ring_plane",
    },
    {
      at: 0.302,
      until: 0.41,
      tag: "RAZOR-THIN DISK",
      stat: "~10–30 m Thick",
      title: "Paper-Thin Edge-On Plane",
      detail: "Proportionally 10,000× thinner than a sheet of paper for its width",
      accent: "#fde68a",
      diagram: "saturn_razor_thin",
    },
    {
      at: 0.41,
      until: 0.574,
      tag: "WATER-ICE RINGS",
      stat: "99% Pure Ice",
      title: "Billions of Crystalline Shards",
      detail: "From sparkling ice dust to house-sized boulders orbiting in lanes",
      accent: "#bae6fd",
      diagram: "saturn_ice_particles",
    },
    {
      at: 0.574,
      until: 0.685,
      tag: "LOWEST DENSITY",
      stat: "0.69 g/cm³",
      title: "Lighter Than Liquid Water",
      detail: "Water is 1.00 g/cm³ — Saturn is the only planet that could float",
      accent: "#f3e3b8",
      diagram: "saturn_float_water",
    },
    {
      at: 0.685,
      until: 1.0,
      tag: "NORTH POLE JET",
      stat: "6-Sided Wave",
      title: "Hexagonal Polar Jet Stream",
      detail: "Mysterious 29,000 km standing hexagon powered by supersonic winds",
      accent: "#93c5fd",
      diagram: "saturn_hexagon",
    },
  ],
  // 5 bespoke, phrase-synced Uranus flashcards
  uranus: [
    {
      at: 0.0,
      until: 0.275,
      tag: "METHANE ICE GIANT",
      stat: "Pale Cyan CH₄",
      title: "Methane-Filtered Glow",
      detail: "Atmospheric methane absorbs red sunlight and reflects serene cyan",
      accent: "#7ee8fa",
      diagram: "uranus_methane",
    },
    {
      at: 0.275,
      until: 0.509,
      tag: "EXTREME AXIAL TILT",
      stat: "98° Sideways",
      title: "Rolling on Its Side",
      detail: "Spins nearly flat along its orbital path — likely from a giant impact",
      accent: "#67e8f9",
      diagram: "axial_tilt",
    },
    {
      at: 0.509,
      until: 0.612,
      tag: "OUTER ICE ORBIT",
      stat: "84 Earth Years",
      title: "2.9B km From the Sun",
      detail: "Orbits at 19.2 AU — taking an entire human lifetime per lap",
      accent: "#a5f3fc",
      diagram: "uranus_orbit_84",
    },
    {
      at: 0.612,
      until: 0.847,
      tag: "POLAR SEASONS",
      stat: "42 yr Day / Night",
      title: "Decades of Sun & Shadow",
      detail: "Each pole faces continuous sunlight for 42 years, then 42 years of dark",
      accent: "#fde68a",
      diagram: "uranus_seasons",
    },
    {
      at: 0.847,
      until: 1.0,
      tag: "RINGS & MOONS",
      stat: "13 Rings · 28 Moons",
      title: "Vertical Dark Rings",
      detail: "Encircled by faint charcoal rings and 28 icy Shakespeare-named moons",
      accent: "#7ee8fa",
      diagram: "uranus_rings_moons",
    },
  ],
  // 5 bespoke, phrase-synced Neptune flashcards
  neptune: [
    {
      at: 0.0,
      until: 0.329,
      tag: "OUTERMOST MAJOR",
      stat: "4.5B km · 30 AU",
      title: "Farthest Major Planet",
      detail: "30× farther from the Sun than Earth — sunlight is 900× dimmer",
      accent: "#4b7bec",
      diagram: "neptune_distance",
    },
    {
      at: 0.329,
      until: 0.493,
      tag: "INTERNAL HEAT",
      stat: "2.6× Heat Output",
      title: "Deep Planetary Furnace",
      detail: "Radiates over twice the energy it receives from the distant Sun",
      accent: "#60a5fa",
      diagram: "neptune_internal_heat",
    },
    {
      at: 0.493,
      until: 0.736,
      tag: "FASTEST WINDS",
      stat: "2,100+ km/h",
      title: "Supersonic Azure Storms",
      detail: "Fastest sustained winds in the Solar System — faster than sound",
      accent: "#38bdf8",
      diagram: "supersonic_wind",
    },
    {
      at: 0.736,
      until: 0.872,
      tag: "LONGEST ORBIT",
      stat: "165 Earth Years",
      title: "One Full Lap Since 1846",
      detail: "Completed its very first observed orbit since discovery in 2011",
      accent: "#818cf8",
      diagram: "neptune_orbit_165",
    },
    {
      at: 0.872,
      until: 1.0,
      tag: "RETROGRADE MOON",
      stat: "Backward Orbit",
      title: "Accompanied by Triton",
      detail: "Captured Kuiper Belt moon orbiting opposite Neptune's rotation",
      accent: "#93c5fd",
      diagram: "neptune_triton",
    },
  ],
  // 5 bespoke, phrase-synced Moon flashcards
  moon: [
    {
      at: 0.0,
      until: 0.308,
      tag: "EARTH'S SATELLITE",
      stat: "384,000 km",
      title: "Our Only Natural Moon",
      detail: "30 Earths could fit in the gap — 1.28 seconds at the speed of light",
      accent: "#cbd5e1",
      diagram: "moon_distance",
    },
    {
      at: 0.308,
      until: 0.49,
      tag: "TIDALLY LOCKED",
      stat: "Same Face Always",
      title: "1:1 Synchronous Rotation",
      detail: "Spins once every 27.3-day orbit so the near side always faces Earth",
      accent: "#e2e8f0",
      diagram: "moon_tidal_lock",
    },
    {
      at: 0.49,
      until: 0.617,
      tag: "OCEAN TIDES",
      stat: "2 High Tides / Day",
      title: "Gravitational Ocean Pull",
      detail: "Lunar gravity stretches Earth's oceans into twin rhythmic bulges",
      accent: "#7dd3fc",
      diagram: "tides",
    },
    {
      at: 0.617,
      until: 0.716,
      tag: "CLIMATE ANCHOR",
      stat: "23.4° Steady Tilt",
      title: "Earth's Cosmic Gyroscope",
      detail: "Keeps Earth's axial tilt from wobbling wildly over millennia",
      accent: "#93c5fd",
      diagram: "moon_tilt_lock",
    },
    {
      at: 0.716,
      until: 1.0,
      tag: "APOLLO LEGACY",
      stat: "12 Astronauts",
      title: "Apollo 11–17 (1969–1972)",
      detail: "Walked across ancient volcanic maria & highlands, returning 382 kg",
      accent: "#fde68a",
      diagram: "moon_apollo",
    },
  ],
  // ── 9 REMAINING MOONS ──
  phobos: expandCues([
    [0.00, 0.22, "INNER MARS MOON", "22 km Wide", "Tiny Captured-Like World", "Larger and closer of Mars's two rugged moons", "#c8b7a6", "mercury_size"],
    [0.22, 0.44, "ULTRA-LOW ORBIT", "6,000 km High", "Skims Martian Skies", "Closest moon to its planet in the entire Solar System", "#e0a96d", "orbit_earth"],
    [0.44, 0.62, "FASTEST LAP", "7.6 hr Orbit", "Rises in the West", "Orbits Mars faster than the Red Planet itself rotates", "#fb923c", "mercury_orbit"],
    [0.62, 0.80, "STICKNEY CRATER", "9 km Crater", "Giant Impact Scar", "Massive impact crater spans nearly half of Phobos", "#d6a77a", "mercury_iron_core"],
    [0.80, 1.00, "INWARD SPIRAL", "Future Ring", "Doomed Martian Moon", "Spiraling inward to shatter into a planetary ring", "#f08c5c", "ring_plane"],
  ]),
  deimos: expandCues([
    [0.00, 0.28, "OUTER MARS MOON", "12 km Across", "Smaller Martian Moon", "Dim, potato-shaped outer companion of Mars", "#b8b0a8", "mercury_size"],
    [0.28, 0.54, "SMOOTH REGOLITH", "Carbon-Rich", "Blanketed in Fine Dust", "Thick dusty layer softens its ancient crater rims", "#cbd5e1", "mars_rust_dust"],
    [0.54, 0.76, "GENTLE GRAVITY", "30 hr Orbit", "Higher Quiet Path", "Orbits far outside Phobos's fast low-altitude lane", "#94a3b8", "orbit_earth"],
    [0.76, 1.00, "OUTWARD DRIFT", "Escaping Mars", "Slowly Drifting Away", "Tidal forces gradually push Deimos farther into space", "#a5f3fc", "moon_distance"],
  ]),
  io: expandCues([
    [0.00, 0.24, "INNERMOST GALILEAN", "Most Volcanic", "Fiery Jovian Moon", "Most volcanically active world in the Solar System", "#facc15", "moon_volcano"],
    [0.24, 0.48, "TIDAL FLEXING", "100m Land Tides", "Squeezed by Jupiter", "Relentless gravitational flexing melts Io's interior", "#fb923c", "tides"],
    [0.48, 0.70, "400+ VOLCANOES", "Active Eruptions", "Constant Resurfacing", "Over 400 vents erase craters with fresh lava flows", "#f97316", "moon_volcano"],
    [0.70, 0.85, "SULFUR PLAINS", "Yellow-Orange", "Silicate & Sulfur", "Bright sulfur frost & molten silicate coat its crust", "#fde047", "solar_granulation"],
    [0.85, 1.00, "SPACE PLUMES", "300+ km High", "Umbrella Eruptions", "Volcanic geysers blast material hundreds of km up", "#ff8c42", "moon_volcano"],
  ]),
  europa: expandCues([
    [0.00, 0.22, "ICY GALILEAN", "Fractured Ice", "Smooth Frozen Shell", "Criss-crossed by reddish tectonic ice ridges", "#bae6fd", "saturn_ice_particles"],
    [0.22, 0.48, "SUBSURFACE SEA", "Global Ocean", "Salty Liquid Water", "Vast hidden ocean flows beneath its icy crust", "#38bdf8", "moon_subsurface_ocean"],
    [0.48, 0.68, "TIDAL WARMTH", "Heated Below", "Jupiter's Tidal Engine", "Orbital flexing keeps the deep ocean liquid & warm", "#60a5fa", "tides"],
    [0.68, 0.84, "WATER VOLUME", "2× Earth Oceans", "More Water Than Earth", "Holds over twice all of Earth's liquid ocean volume", "#0ea5e9", "earth_oceans"],
    [0.84, 1.00, "ASTROBIOLOGY", "Life Candidate", "Prime Search Target", "Water, heat & chemistry make it a top target for life", "#4ade80", "earth_biosphere"],
  ]),
  ganymede: expandCues([
    [0.00, 0.26, "LARGEST MOON", "5,268 km Ø", "Bigger Than Mercury", "Largest moon in the entire Solar System", "#cbd5e1", "mercury_size"],
    [0.26, 0.46, "JOVIAN ORBIT", "7-Day Lap", "Galilean Giant", "Locked in a 1:2:4 resonance with Europa and Io", "#94a3b8", "orbit_earth"],
    [0.46, 0.68, "LUNAR DYNAMO", "Own Magnetosphere", "Only Magnetic Moon", "Generates its own intrinsic magnetic shield", "#38bdf8", "magnetosphere"],
    [0.68, 0.84, "POLAR AURORAS", "Glowing Ribbons", "Shifting Auroral Oval", "Magnetic field creates glowing UV auroras at its poles", "#818cf8", "jupiter_metallic_h"],
    [0.84, 1.00, "DUAL TERRAIN", "Grooved Ice", "Dark & Bright Plains", "Ancient cratered regions beside bright tectonic grooves", "#e2e8f0", "moon_subsurface_ocean"],
  ]),
  callisto: expandCues([
    [0.00, 0.22, "OUTER GALILEAN", "4,821 km Ø", "Farthest Galilean Moon", "Nearly the size of Mercury in Jupiter's outer system", "#94a3b8", "orbit_earth"],
    [0.22, 0.48, "ANCIENT CRUST", "4B+ Years Old", "Most Cratered World", "Oldest, most impact-scarred surface in the Solar System", "#cbd5e1", "mercury_iron_core"],
    [0.48, 0.72, "VALHALLA BASIN", "3,800 km Rings", "Multi-Ring Impact Scar", "Colossal concentric shock ripples frozen in ancient ice", "#a5f3fc", "moon_binary_orbit"],
    [0.72, 0.86, "SAFE HAVEN", "Low Radiation", "Outside Radiation Belts", "Far from Jupiter's lethal belt — ideal for future bases", "#60a5fa", "magnetosphere"],
    [0.86, 1.00, "DEEP OCEAN", "Subsurface Sea", "Possible Salty Layer", "Magnetic readings hint at a deep salty ocean below", "#38bdf8", "moon_subsurface_ocean"],
  ]),
  titan: expandCues([
    [0.00, 0.24, "SATURN'S LARGEST", "5,150 km Ø", "Shrouded Giant Moon", "Larger than Mercury and wrapped in thick golden haze", "#f5c77e", "venus_pressure"],
    [0.24, 0.48, "DENSE SKY", "Nitrogen Haze", "Only Moon With Air", "Thick golden nitrogen atmosphere 1.5× Earth's pressure", "#eab308", "earth_atmosphere"],
    [0.48, 0.68, "DEEP FREEZE", "−179 °C", "Cryogenic Water Rock", "So cold that solid water ice acts as hard bedrock", "#7dd3fc", "temp_swing"],
    [0.68, 0.84, "METHANE RAIN", "Liquid Fuel Sky", "Hydrocarbon Weather", "Liquid methane & ethane fall as slow, heavy rain", "#fbbf24", "moon_methane_rain"],
    [0.84, 1.00, "LIQUID SEAS", "Rivers & Lakes", "Hydrocarbon Oceans", "Carved river deltas feed vast seas like Kraken Mare", "#f59e0b", "moon_methane_rain"],
  ]),
  triton: expandCues([
    [0.00, 0.24, "NEPTUNE'S LARGEST", "2,707 km Ø", "Frozen Outer Giant", "Dominates Neptune's entire satellite system", "#93c5fd", "neptune_distance"],
    [0.24, 0.50, "RETROGRADE ORBIT", "Backward Spin", "Orbits Opposite Neptune", "Only large moon orbiting backward around its planet", "#60a5fa", "neptune_triton"],
    [0.50, 0.68, "CAPTURED KBO", "Kuiper Origin", "Stolen Dwarf World", "Strong evidence Triton was captured from the Kuiper Belt", "#818cf8", "probe_flyby_slingshot"],
    [0.68, 0.84, "CANTALOUPE ICE", "−235 °C", "Dimpled Frozen Crust", "One of the coldest measured surfaces in the Solar System", "#bae6fd", "temp_swing"],
    [0.84, 1.00, "CRYO-GEYSERS", "Nitrogen Plumes", "8 km Dark Geysers", "Pressurized nitrogen jets erupt into its tenuous sky", "#7dd3fc", "moon_volcano"],
  ]),
  charon: expandCues([
    [0.00, 0.24, "PLUTO'S PARTNER", "Half Pluto Ø", "Colossal Companion", "1,212 km wide — unusually huge next to Pluto", "#cbd5e1", "venus_twin_size"],
    [0.24, 0.50, "BINARY SYSTEM", "Empty Center", "Shared Barycenter", "Both worlds orbit a gravity point in empty space", "#93c5fd", "moon_binary_orbit"],
    [0.50, 0.68, "MUTUAL LOCK", "Face to Face", "Double Tidal Lock", "Pluto and Charon show the same face to each other", "#e2e8f0", "moon_tidal_lock"],
    [0.68, 0.84, "CRUSTAL RIFT", "1,000 km Canyon", "Serenity Chasma Belt", "Deep icy canyon belt wraps across Charon's equator", "#f08c5c", "mars_canyon"],
    [0.84, 1.00, "MORDOR MACULA", "Red Polar Cap", "Escaped Pluto Gas", "Trapped methane from Pluto stains its north pole red", "#e86a42", "mars_rust_dust"],
  ]),

  // ── 11 SPACE TELESCOPES & ISS ──
  iss: expandCues([
    [0.00, 0.24, "ORBITAL OUTPOST", "400 km High", "Microgravity Laboratory", "Humanity's permanent research home in low Earth orbit", "#38bdf8", "orbit_earth"],
    [0.24, 0.48, "ORBITAL SPEED", "27,600 km/h", "7.66 km Every Second", "Laps Earth once every 90 minutes in continuous freefall", "#7dd3fc", "supersonic_wind"],
    [0.48, 0.68, "FAST DAY-NIGHT", "16 Sunrises/Day", "16 Sunsets Every Day", "Astronauts see a new sunrise every 90 minutes", "#fde047", "venus_retrograde"],
    [0.68, 0.84, "CONTINUOUS CREW", "Since Nov 2000", "25+ Years Inhabited", "Unbroken human presence in space for over two decades", "#60a5fa", "deep_probe"],
    [0.84, 1.00, "GLOBAL SCIENCE", "5 Agencies", "International Unity", "NASA, Roscosmos, ESA, JAXA & CSA working in orbit", "#4ade80", "earth_biosphere"],
  ]),
  hubble: expandCues([
    [0.00, 0.22, "ORBITAL EYE", "Since 1990", "Above Atmospheric Blur", "Orbits 540 km up for razor-sharp deep-space views", "#60a5fa", "orbit_earth"],
    [0.22, 0.48, "PRIMARY OPTICS", "2.4m Mirror", "UV · Visible · Near-IR", "Ultra-polished mirror captures crystal-clear starlight", "#93c5fd", "scope_mirror_focus"],
    [0.48, 0.68, "COSMIC CLOCK", "13.8B Years", "Pinpointed Cosmic Age", "Measured expansion rate to nail the universe's age", "#fde68a", "scope_all_sky_scan"],
    [0.68, 0.84, "DARK GIANTS", "Black Holes", "Supermassive Cores", "Proved monster black holes sit inside most galaxies", "#f5b971", "event_horizon"],
    [0.84, 1.00, "ICONIC VIEWS", "Pillars of Creation", "Cosmic Masterpieces", "Revealed star-forming nebulae & deep-field galaxies", "#a5f3fc", "light_beam"],
  ]),
  jwst: expandCues([
    [0.00, 0.26, "L2 HALO ORBIT", "1.5M km Out", "Sun-Earth L2 Point", "Stationed in deep cold far beyond the Moon's orbit", "#facc15", "scope_lagrange_l2"],
    [0.26, 0.48, "GOLD OPTICS", "6.5m Mirror", "18 Gold Hex Segments", "Gold-coated beryllium mirror collects 6× Hubble's light", "#fde047", "scope_mirror_focus"],
    [0.48, 0.68, "THERMAL ARMOR", "5-Layer Shield", "Tennis-Court Sunshield", "Blocks solar heat so optics stay at −233 °C", "#fbbf24", "saturn_razor_thin"],
    [0.68, 0.84, "DEEP INFRARED", "First Galaxies", "Cosmic Time Machine", "Peers through dust to light from 13.5B years ago", "#fb923c", "light_beam"],
    [0.84, 1.00, "EXOPLANET AIR", "Spectroscopy", "Reads Alien Skies", "Detects water, CO₂ & methane in distant atmospheres", "#34d399", "scope_transit_dip"],
  ]),
  kepler: expandCues([
    [0.00, 0.26, "SOLAR ORBIT", "Earth-Trailing", "Steady Star-Watcher", "Trailed Earth around the Sun for vibration-free views", "#60a5fa", "orbit_earth"],
    [0.26, 0.50, "STAR FIELD", "150,000+ Stars", "Unblinking Gaze", "Monitored brightness of over 150,000 stars at once", "#fde047", "scope_all_sky_scan"],
    [0.50, 0.74, "TRANSIT METHOD", "Starlight Dips", "Shadow Planet Hunter", "Spotted tiny periodic dips as planets crossed stars", "#38bdf8", "scope_transit_dip"],
    [0.74, 1.00, "EXOPLANET BOOM", "2,600+ Worlds", "More Planets Than Stars", "Proved planets outnumber stars across the Milky Way", "#4ade80", "earth_goldilocks"],
  ]),
  chandra: expandCues([
    [0.00, 0.28, "HIGH ELLIPSE", "1/3 to Moon", "High X-Ray Orbit", "Climbs 139,000 km up — clear of Earth's radiation", "#818cf8", "orbit_earth"],
    [0.28, 0.54, "X-RAY OPTICS", "4 Nested Mirrors", "Grazing-Incidence Focus", "Smoothest mirrors ever made skim high-energy X-rays", "#a78bfa", "scope_mirror_focus"],
    [0.54, 0.78, "EXTREME GRAVITY", "Black Hole Disks", "Pulsars & Supernovas", "Images superheated plasma spiraling into singularities", "#f5b971", "event_horizon"],
    [0.78, 1.00, "HOT COSMOS", "Galaxy Clusters", "Million-Degree Gas", "Maps invisible superheated gas binding cosmic clusters", "#38bdf8", "starquake"],
  ]),
  spitzer: expandCues([
    [0.00, 0.28, "CRYO-COOLED", "Near 0 Kelvin", "Liquid Helium Chill", "Cooled near absolute zero to detect faint heat glow", "#fb7185", "temp_swing"],
    [0.28, 0.52, "DUST PIERCER", "Infrared Vision", "Sees Through Nebulae", "Infrared light cuts straight through opaque dust clouds", "#fb923c", "scope_mirror_focus"],
    [0.52, 0.76, "MILKY WAY MAP", "Star Nurseries", "Spiral Arm Cartographer", "Revealed newborn stars & mapped our galaxy's arms", "#f59e0b", "scope_all_sky_scan"],
    [0.76, 1.00, "TRAPPIST-1", "7 Earth Worlds", "Compact Alien System", "Helped discover 7 Earth-sized planets around one star", "#34d399", "scope_transit_dip"],
  ]),
  fermi: expandCues([
    [0.00, 0.26, "ALL-SKY SWEEP", "Every 3 Hours", "Full Gamma Sky Scan", "Continuously surveys the entire sky from low Earth orbit", "#c084fc", "scope_all_sky_scan"],
    [0.26, 0.52, "COSMIC FURY", "Gamma Bursts", "Most Violent Events", "Tracks titanic star collapses & colliding neutron stars", "#f472b6", "starquake"],
    [0.52, 0.76, "RELATIVISTIC", "Blazars & Pulsars", "Cosmic Particle Jets", "Watches spinning pulsars & supermassive blazar beams", "#9bb8ff", "pulsar_beams"],
    [0.76, 1.00, "FERMI BUBBLES", "50,000 ly Tall", "Galactic Core Lobes", "Discovered colossal gamma bubbles above Milky Way core", "#e879f9", "event_horizon"],
  ]),
  roman: expandCues([
    [0.00, 0.28, "SHARP OPTICS", "2.4m Mirror", "Hubble-Grade Clarity", "Matches Hubble's resolution in crisp infrared vision", "#38bdf8", "scope_mirror_focus"],
    [0.28, 0.52, "PANORAMIC VIEW", "100× Wider", "Giant Cosmic Camera", "Captures 100× more sky per snapshot than Hubble", "#7dd3fc", "scope_all_sky_scan"],
    [0.52, 0.76, "L2 SURVEYOR", "Billions of Galaxies", "Deep L2 Observatory", "Maps cosmic structure from the Sun-Earth L2 point", "#818cf8", "scope_lagrange_l2"],
    [0.76, 1.00, "DARK UNIVERSE", "Dark Energy", "Matter & Rogue Worlds", "Probes cosmic acceleration & free-floating exoplanets", "#a78bfa", "scope_transit_dip"],
  ]),
  soho: expandCues([
    [0.00, 0.28, "L1 SENTINEL", "1.5M km Sunward", "Sun-Earth L1 Point", "Balanced between Earth and Sun for non-stop solar view", "#ffb347", "scope_lagrange_l2"],
    [0.28, 0.52, "HELIOSEISMOLOGY", "Solar Quakes", "Watches Sun Vibrate", "Listens to acoustic waves revealing the Sun's interior", "#ff9234", "solar_layers"],
    [0.52, 0.76, "SPACE WEATHER", "Corona & CMEs", "Tracks Solar Storms", "Spots coronal mass ejections heading toward Earth", "#ffd27d", "solar_corona_loops"],
    [0.76, 1.00, "COMET HUNTER", "5,000+ Comets", "Sungrazing Discoveries", "Most prolific comet-discovering observatory in history", "#38bdf8", "comet_tails"],
  ]),
  tess: expandCues([
    [0.00, 0.28, "LUNAR RESONANCE", "2:1 Moon Orbit", "Ultra-Stable Path", "Two orbits per lunar month for uninterrupted viewing", "#7dd3fc", "orbit_earth"],
    [0.28, 0.52, "4 WIDE CAMERAS", "All-Sky Survey", "Scans Nearly Full Sky", "Stares at huge sky sectors to catch nearby transits", "#60a5fa", "scope_all_sky_scan"],
    [0.52, 0.76, "BRIGHT STARS", "Nearby Worlds", "Rocky Exoplanet Hunt", "Finds small planets around bright, close solar neighbors", "#34d399", "scope_transit_dip"],
    [0.76, 1.00, "JWST FEEDER", "Prime Targets", "Hand-Off to Webb", "Pins down the best nearby atmospheres for Webb to scan", "#facc15", "scope_mirror_focus"],
  ]),
  wmap: expandCues([
    [0.00, 0.26, "L2 PROBE", "Sun-Earth L2", "Deep Microwave Eye", "Shielded from Earth & Sun noise at the L2 point", "#93c5fd", "scope_lagrange_l2"],
    [0.26, 0.52, "ANCIENT GLOW", "Big Bang Echo", "Cosmic Microwave Map", "Captured the oldest light in the universe (380k yr old)", "#fbbf24", "scope_all_sky_scan"],
    [0.52, 0.76, "TINY RIPPLES", "μK Fluctuations", "Seeds of Galaxies", "Measured tiny temperature ripples that grew into galaxies", "#60a5fa", "solar_granulation"],
    [0.76, 1.00, "COSMIC AGE", "13.8B Years", "Precision Cosmology", "Pinned down the age & flat geometry of our universe", "#fde68a", "light_beam"],
  ]),

  // ── 6 DEEP SPACE PROBES ──
  voyager: expandCues([
    [0.00, 0.22, "LAUNCHED 1977", "Grand Tour", "Iconic Twin Explorer", "Nearly five decades of continuous deep-space telemetry", "#fbbf24", "deep_probe"],
    [0.22, 0.44, "DISTANCE RECORD", "24B+ km Away", "Farthest Human Craft", "Over 22 light-hours away from Mission Control on Earth", "#fde68a", "neptune_distance"],
    [0.44, 0.64, "INTERSTELLAR", "Past Heliopause", "Between the Stars", "First spacecraft to cross beyond the Sun's solar bubble", "#38bdf8", "probe_flyby_slingshot"],
    [0.64, 0.82, "GOLDEN RECORD", "Cosmic Message", "Music & Greetings", "Gold phonograph carries Earth's sounds for eternity", "#facc15", "ring_plane"],
    [0.82, 1.00, "PALE BLUE DOT", "6B km Portrait", "Fragile Home World", "Turned back to snap Earth as a single pixel in a sunbeam", "#60a5fa", "light_beam"],
  ]),
  cassini: expandCues([
    [0.00, 0.22, "SATURN ORBITER", "13 Years", "Epic Ringed Mission", "Completed 294 orbits unveiling the Saturnian system", "#e8d29c", "ring_plane"],
    [0.22, 0.42, "RING DYNAMICS", "Waves & Moons", "Sculpted Ice Disks", "Revealed propeller gaps, spokes & shepherd moons", "#bae6fd", "saturn_ice_particles"],
    [0.42, 0.62, "ENCELADUS", "Water Geysers", "Hidden Ocean Plumes", "Discovered icy saltwater jets spraying from its south pole", "#38bdf8", "moon_volcano"],
    [0.62, 0.82, "HUYGENS LANDER", "Titan Touchdown", "Hydrocarbon Shores", "First landing in the outer Solar System on hazy Titan", "#f59e0b", "moon_methane_rain"],
    [0.82, 1.00, "GRAND FINALE", "Ring-Gap Dive", "Plunge Into Saturn", "Dived 22 times between rings & planet before vaporizing", "#fb923c", "probe_flyby_slingshot"],
  ]),
  juno: expandCues([
    [0.00, 0.22, "SOLAR AT 5 AU", "3 Giant Arrays", "Farthest Solar Craft", "Three 9-meter wings harvest dim sunlight 750M km out", "#fbbf24", "deep_probe"],
    [0.22, 0.44, "POLAR LOOPS", "Close Dives", "Skims Cloud Tops", "Elliptical polar orbit dodges Jupiter's worst radiation", "#e0a96d", "probe_solar_dive"],
    [0.44, 0.66, "DEEP SENSORS", "Microwave Eyes", "Peers Below Clouds", "Measures deep water abundance & gravity anomalies", "#7dd3fc", "jupiter_metallic_h"],
    [0.66, 0.84, "POLAR STORMS", "Cyclone Clusters", "Geometric Vortexes", "Discovered 8 cyclones encircling Jupiter's north pole", "#f97316", "storm_spot"],
    [0.84, 1.00, "FUZZY CORE", "UV Auroras", "Dilute Core & Glow", "Revealed a dissolved core & dazzling polar auroras", "#818cf8", "magnetosphere"],
  ]),
  newhorizons: expandCues([
    [0.00, 0.22, "SPEED RECORD", "Fastest Launch", "58,000 km/h Escape", "Passed the Moon's orbit in just 9 hours after launch", "#facc15", "supersonic_wind"],
    [0.22, 0.44, "2015 FLYBY", "5B km Sprint", "Pluto & Charon Unveiled", "First spacecraft to explore the distant Pluto system", "#d6b89c", "probe_flyby_slingshot"],
    [0.44, 0.64, "SPUTNIK PLANITIA", "N₂ Glacier", "Heart-Shaped Basin", "Convecting nitrogen ice sheet resurfaces Pluto's heart", "#93c5fd", "moon_subsurface_ocean"],
    [0.64, 0.82, "ICE MOUNTAINS", "Water-Ice Peaks", "Rock-Hard Frozen Range", "Towering 3.5 km water-ice mountains frozen like granite", "#bae6fd", "volcano_scale"],
    [0.82, 1.00, "ARROKOTH", "Kuiper Relic", "Contact Binary World", "Farthest object ever visited — two joined icy lobes", "#f08c5c", "moon_binary_orbit"],
  ]),
  parker: expandCues([
    [0.00, 0.24, "CARBON ARMOR", "1,300 °C Shield", "Thermal Protection", "11.4 cm carbon-foam shield keeps instruments at room temp", "#fb923c", "probe_solar_dive"],
    [0.24, 0.48, "TOUCHING SOL", "Inside Corona", "Dives Into Plasma Halo", "First spacecraft to fly directly through the solar corona", "#ff7b29", "solar_corona_loops"],
    [0.48, 0.72, "FASTEST CRAFT", "700,000 km/h", "All-Time Speed Record", "Fast enough to fly from New York to Tokyo in 1 minute", "#fde047", "supersonic_wind"],
    [0.72, 0.86, "SOLAR WIND", "Plasma Mystery", "Acceleration Secrets", "Solves how magnetic switchbacks superheat solar wind", "#ffb347", "core_fusion"],
    [0.86, 1.00, "VENUS ASSISTS", "7 Gravity Dives", "Tightening Solar Loops", "Uses Venus flybys to spiral ever closer to the Sun", "#fdba74", "probe_flyby_slingshot"],
  ]),
  galileo: expandCues([
    [0.00, 0.24, "JOVIAN PIONEER", "First Orbiter", "8 Years at Jupiter", "First spacecraft to orbit an outer giant planet", "#e0a96d", "orbit_earth"],
    [0.24, 0.44, "ENTRY PROBE", "Cloud Plunge", "Direct Atmospheric Dive", "Dropped a titanium probe straight into Jupiter's storms", "#fb923c", "probe_flyby_slingshot"],
    [0.44, 0.66, "EUROPA OCEAN", "Salty Sea", "Magnetic Ocean Proof", "Detected induced fields from Europa's global salt ocean", "#38bdf8", "moon_subsurface_ocean"],
    [0.66, 0.84, "GANYMEDE FIELD", "Lunar Dynamo", "First Magnetic Moon", "Discovered Ganymede's own intrinsic magnetosphere", "#818cf8", "magnetosphere"],
    [0.84, 1.00, "IO VOLCANISM", "Silicate Lava", "Superheated Eruptions", "Tracked lava hotter than any volcano on modern Earth", "#facc15", "moon_volcano"],
  ]),
  ceres: expandCues([
    [0.00, 0.22, "INNER DWARF", "Asteroid Belt", "Between Mars & Jupiter", "Only dwarf planet orbiting inside the inner Solar System", "#c8c2b8", "orbit_earth"],
    [0.22, 0.44, "BELT HEAVYWEIGHT", "~1/3 Belt Mass", "940 km Wide World", "Accounts for nearly a third of the entire asteroid belt's mass", "#d6cfc2", "mercury_size"],
    [0.44, 0.68, "DAWN MISSION", "Occator Crater", "Bright Salt Deposits", "NASA's Dawn mapped glowing sodium carbonate salt flats", "#bae6fd", "probe_flyby_slingshot"],
    [0.68, 1.00, "BRINY INTERIOR", "Cryovolcanism", "Ancient Subsurface Brine", "Salty liquid reservoirs once flowed beneath its icy crust", "#38bdf8", "moon_subsurface_ocean"],
  ]),
  haumea: expandCues([
    [0.00, 0.24, "HYPER-SPINNER", "< 4 Hour Day", "Fastest Large Rotator", "Completes a full spin in under 4 hours out in the Kuiper Belt", "#e2e8f0", "jupiter_spin"],
    [0.24, 0.50, "COSMIC RUGBY BALL", "Ellipsoid Shape", "Centrifugal Stretch", "Rapid spin stretches Haumea into a sleek, elongated oval", "#cbd5e1", "axial_tilt"],
    [0.50, 0.74, "CRYSTAL ICE SHELL", "Bright Albedo", "Crystalline Water Ice", "Coated in dazzling, freshly annealed frozen water ice", "#bae6fd", "saturn_ice_particles"],
    [0.74, 1.00, "RINGED DWARF", "Slender Ring + 2 Moons", "Mini Ring System", "Encircled by its own narrow ice ring and moons Hi'iaka & Namaka", "#93c5fd", "ring_plane"],
  ]),
  makemake: expandCues([
    [0.00, 0.25, "KUIPER BEACON", "2nd Brightest", "Rapa Nui Namesake", "Second-brightest Kuiper Belt world after Pluto", "#e0a96d", "neptune_distance"],
    [0.25, 0.50, "LONG ORBIT", "306 Earth Years", "Distant Solar Loop", "Takes more than three centuries to circle the Sun once", "#f59e0b", "uranus_orbit_84"],
    [0.50, 0.76, "FROZEN PELLETS", "CH₄ & C₂H₆ Ice", "Reddish-Brown Frost", "Blanketed in tholin-tinted pellets of methane & ethane ice", "#fb923c", "mars_rust_dust"],
    [0.76, 1.00, "DEEP FREEZE", "−240 °C", "Cryogenic Twilight", "Plummets near absolute zero in the outer Kuiper Belt", "#7dd3fc", "temp_swing"],
  ]),
  eris: expandCues([
    [0.00, 0.25, "SCATTERED DISK", "Up to 14B km", "Far Reaches of Sol", "Orbits deep in the scattered disk, far beyond Pluto's path", "#cbd5e1", "neptune_distance"],
    [0.25, 0.50, "DENSE HEAVYWEIGHT", "27% More Massive", "Rocky-Icy Twin", "Rivals Pluto in size yet packs far more dense rock inside", "#94a3b8", "mercury_iron_core"],
    [0.50, 0.76, "FRESH SNOW GLOW", "96% Reflective", "Frozen N₂ & CH₄", "Collapsed atmosphere coats Eris in mirror-bright frost", "#e0f2fe", "temp_swing"],
    [0.76, 1.00, "559-YEAR ORBIT", "Moon Dysnomia", "Slow Outer Voyage", "Completes one vast solar loop every 559 Earth years", "#bae6fd", "moon_binary_orbit"],
  ]),
  oumuamua: expandCues([
    [0.00, 0.25, "INTERSTELLAR FIRST", "Scout From Afar", "Visitor From Another Star", "First confirmed interstellar object ever seen in our system", "#f59e0b", "deep_probe"],
    [0.25, 0.52, "HYPERBOLIC PATH", "Unbound Escape", "Too Fast To Capture", "Whipped around the Sun on an open trajectory back to deep space", "#fb923c", "probe_flyby_slingshot"],
    [0.52, 0.76, "TUMBLING SCOUT", "Elongated Red", "End-Over-End Spin", "Reddish, stretched silhouette tumbling every ~7.3 hours", "#f97316", "axial_tilt"],
    [0.76, 1.00, "NON-GRAVITY PUSH", "Subtle Boost", "Outbound Acceleration", "Accelerated gently on exit as it vanished into interstellar dark", "#38bdf8", "comet_tails"],
  ]),
  pluto: [
    { at: 0.05, until: 0.48, tag: "KUIPER BELT", stat: "6B km Out", title: "Active Icy Geology", detail: "Unveiled by New Horizons in 2015", accent: "#d6b89c", diagram: "orbit_earth" },
    { at: 0.49, until: 1.00, tag: "SPUTNIK PLANITIA", stat: "N₂ Glacier", title: "Heart-Shaped Basin", detail: "Convecting nitrogen ice & ice mountains", accent: "#93c5fd", diagram: "temp_swing" },
  ],
  halley: [
    { at: 0.05, until: 0.48, tag: "SHORT-PERIOD COMET", stat: "Every 76 yrs", title: "Primordial Ice & Dust", detail: "Relic from the birth of our Solar System", accent: "#7dd3fc", diagram: "orbit_earth" },
    { at: 0.49, until: 1.00, tag: "DUAL TAILS", stat: "Dust + Ion", title: "Sculpted by Solar Wind", detail: "Curved white dust tail & straight blue ion tail", accent: "#38bdf8", diagram: "comet_tails" },
  ],
  "deep:blackhole": [
    { at: 0.05, until: 0.36, tag: "EVENT HORIZON", stat: "No Escape", title: "Spacetime Singularity", detail: "Gravity traps even photons beyond the horizon", accent: "#f5b971", diagram: "event_horizon" },
    { at: 0.37, until: 0.72, tag: "GRAVITATIONAL LENSING", stat: "Relativistic", title: "Warped Accretion Disk", detail: "Light bends so front and back appear at once", accent: "#fb923c", diagram: "event_horizon" },
    { at: 0.73, until: 1.00, tag: "PHOTON SPHERE", stat: "Unstable Orbit", title: "Light Ring Halo", detail: "Photons loop tightly before plunging inward", accent: "#fde68a", diagram: "light_beam" },
  ],
  "deep:magnetar": [
    { at: 0.05, until: 0.48, tag: "ULTRA-DENSE REMNANT", stat: "10¹⁵ Gauss", title: "20 km Neutron Star", detail: "Quadrillion× Earth's magnetic field", accent: "#38d9ff", diagram: "magnetosphere" },
    { at: 0.49, until: 1.00, tag: "CRUST STARQUAKE", stat: "Gamma Burst", title: "Outshines a Galaxy", detail: "Twisting flux tubes fracture its iron crust", accent: "#67e8f9", diagram: "starquake" },
  ],
  "deep:pulsar": [
    { at: 0.05, until: 0.48, tag: "COSMIC LIGHTHOUSE", stat: "100s Hz Spin", title: "Twin Polar Beams", detail: "Electromagnetic jets sweep across space", accent: "#9bb8ff", diagram: "pulsar_beams" },
    { at: 0.49, until: 1.00, tag: "ATOMIC PRECISION", stat: "Wind Nebula", title: "Radio Timing Beacon", detail: "Flashes past Earth like an atomic clock", accent: "#bfdbfe", diagram: "pulsar_beams" },
  ],
  /* ---------- 3D Size Comparison Flashcards (100% Size & Mind-Boggling Facts) ---------- */
  "compare:sun": [
    { at: 0.0, until: 0.34, tag: "DIAMETER · 109× EARTH", stat: "1,391,400 km", title: "109 Earths Side by Side", detail: "Line up 109 Earths straight across the Sun's blazing face", accent: "#ffb347", diagram: "solar_mass_share" },
    { at: 0.34, until: 0.65, tag: "VOLUME · FIT INSIDE", stat: "1,300,000 Earths", title: "Nearly 1,000 Jupiters Fit", detail: "1.3M Earths (or ~965k rigid packed spheres) fill the Sun", accent: "#ff8c42", diagram: "jupiter_size" },
    { at: 0.65, until: 1.0, tag: "MIND-BOGGLING FACT", stat: "700× Heavier", title: "99.86% of All Solar Mass", detail: "Outweighs all 8 planets, moons & asteroids combined 700× over", accent: "#ffd57e", diagram: "solar_mass_share" },
  ],
  "compare:jupiter": [
    { at: 0.0, until: 0.35, tag: "DIAMETER · 11.2× EARTH", stat: "142,984 km", title: "11 Earths Across Its Waist", detail: "Widest planet in the Solar System — dwarfing all rocky worlds", accent: "#e8b882", diagram: "jupiter_size" },
    { at: 0.35, until: 0.65, tag: "VOLUME · FIT INSIDE", stat: "1,321 Earths", title: "978 Rigid Earths Packed", detail: "1,321 melted Earths fit inside Jupiter's colossal volume", accent: "#f59e0b", diagram: "jupiter_mass" },
    { at: 0.65, until: 1.0, tag: "MIND-BOGGLING FACT", stat: "9,276 km Bulge", title: "Earth-Wide Equatorial Bulge", detail: "Fast 9.9h spin flattens Jupiter's middle by almost 1 full Earth!", accent: "#fbbf24", diagram: "jupiter_spin" },
  ],
  "compare:saturn": [
    { at: 0.0, until: 0.36, tag: "DIAMETER · 9.45× EARTH", stat: "120,536 km", title: "764 Earths Fit Inside", detail: "Nearly 9.5× Earth's width — the most oblate planet in Sol", accent: "#f0d49a", diagram: "ring_plane" },
    { at: 0.36, until: 0.68, tag: "RING SPAN · 22× EARTH", stat: "282,000 km", title: "73% Distance to the Moon", detail: "Main rings stretch 22 Earths wide across space", accent: "#fde68a", diagram: "saturn_razor_thin" },
    { at: 0.68, until: 1.0, tag: "MIND-BOGGLING FACT", stat: "10–30 m Thin", title: "Thinner Than a 3-Story House", detail: "282,000 km wide yet razor-thin — 10,000,000× wider than thick!", accent: "#fef08a", diagram: "saturn_float_water" },
  ],
  "compare:uranus": [
    { at: 0.0, until: 0.36, tag: "DIAMETER · 4.0× EARTH", stat: "51,118 km", title: "63 Earths Fit Inside", detail: "Four Earths line up cleanly across Uranus's equator", accent: "#7dd3fc", diagram: "axial_tilt" },
    { at: 0.36, until: 0.68, tag: "ICE GIANT DUEL", stat: "+1,590 km Wider", title: "Wider Than Neptune", detail: "3rd largest planet by diameter — beating Neptune by 1,590 km", accent: "#67e8f9", diagram: "uranus_methane" },
    { at: 0.68, until: 1.0, tag: "MIND-BOGGLING FACT", stat: "Lighter Yet Bigger", title: "Puffier Ice Giant Twin", detail: "Wider than Neptune yet 15% lighter — lowest density ice giant", accent: "#a5f3fc", diagram: "uranus_rings_moons" },
  ],
  "compare:neptune": [
    { at: 0.0, until: 0.36, tag: "DIAMETER · 3.88× EARTH", stat: "49,528 km", title: "58 Earths Fit Inside", detail: "Nearly 4 Earths span Neptune's deep azure waist", accent: "#60a5fa", diagram: "neptune_distance" },
    { at: 0.36, until: 0.66, tag: "MASS VS SIZE", stat: "17.1× Earth Mass", title: "18% Heavier Than Uranus", detail: "Slightly narrower than Uranus yet packs far more mass", accent: "#3b82f6", diagram: "neptune_internal_heat" },
    { at: 0.66, until: 1.0, tag: "MIND-BOGGLING FACT", stat: "1,638 kg/m³", title: "Densest Giant Planet", detail: "Strongest gravity-compressed core among all 4 giant worlds", accent: "#93c5fd", diagram: "supersonic_wind" },
  ],
  "compare:earth": [
    { at: 0.0, until: 0.36, tag: "BENCHMARK · 1.00× SCALE", stat: "12,756 km", title: "Largest Rocky Planet", detail: "Our cosmic ruler — bigger than Venus, Mars & Mercury", accent: "#38bdf8", diagram: "earth_oceans" },
    { at: 0.36, until: 0.65, tag: "DENSITY CHAMPION", stat: "5,513 kg/m³", title: "Densest Planet in Sol", detail: "Compact iron-nickel core makes Earth the densest world", accent: "#60a5fa", diagram: "earth_biosphere" },
    { at: 0.65, until: 1.0, tag: "MIND-BOGGLING FACT", stat: "Billiard Ball", title: "Smoother Than Sandpaper", detail: "At pool-ball scale, Everest & Mariana Trench are 0.15% relief!", accent: "#7dd3fc", diagram: "earth_atmosphere" },
  ],
  "compare:venus": [
    { at: 0.0, until: 0.36, tag: "DIAMETER · 0.95× EARTH", stat: "12,104 km", title: "Earth's Size Twin", detail: "95% of Earth's width — only 652 km narrower than home", accent: "#fbbf24", diagram: "venus_twin_size" },
    { at: 0.36, until: 0.66, tag: "VOLUME MATCH", stat: "85.7% Earth", title: "Nearly Equal Volume", detail: "Surface gravity is 90.4% of Earth's — almost identical feel", accent: "#f59e0b", diagram: "venus_pressure" },
    { at: 0.66, until: 1.0, tag: "MIND-BOGGLING FACT", stat: "0.0000 Flat", title: "Most Perfect Sphere", detail: "Ultra-slow spin leaves zero bulge — roundest planet in Sol!", accent: "#fde68a", diagram: "venus_retrograde" },
  ],
  "compare:mars": [
    { at: 0.0, until: 0.35, tag: "DIAMETER · 0.53× EARTH", stat: "6,792 km", title: "6.6 Marses Fit in Earth", detail: "Just over half Earth's width and only 15% of Earth's volume", accent: "#f97316", diagram: "mars_rust_dust" },
    { at: 0.35, until: 0.67, tag: "SURFACE AREA PARADOX", stat: "144M km² Land", title: "Equals All Earth's Continents", detail: "With zero oceans, Mars has as much dry land as Earth!", accent: "#fb923c", diagram: "mars_canyon" },
    { at: 0.67, until: 1.0, tag: "MIND-BOGGLING FACT", stat: "21.9 km Tall", title: "Volcano 2.5× Mount Everest", detail: "Olympus Mons is the width of France on a half-sized planet!", accent: "#fdba74", diagram: "volcano_scale" },
  ],
  "compare:mercury": [
    { at: 0.0, until: 0.35, tag: "DIAMETER · 0.38× EARTH", stat: "4,881 km", title: "18 Mercuries Fit in Earth", detail: "Smallest major planet — only 38% of Earth's diameter", accent: "#cbd5e1", diagram: "mercury_size" },
    { at: 0.35, until: 0.66, tag: "OUTSIZED BY MOONS", stat: "Smaller Than 2", title: "Smaller Than Ganymede & Titan", detail: "Two moons in our Solar System are physically wider than Mercury", accent: "#94a3b8", diagram: "mercury_iron_core" },
    { at: 0.66, until: 1.0, tag: "MIND-BOGGLING FACT", stat: "2.2× Heavier", title: "Giant Iron Core Ball", detail: "Smaller than Ganymede yet over twice as heavy (85% iron core)!", accent: "#e2e8f0", diagram: "mercury_day_year" },
  ],
  "compare:moon": [
    { at: 0.0, until: 0.35, tag: "DIAMETER · 0.27× EARTH", stat: "3,476 km", title: "49 Moons Fit in Earth", detail: "Just over one-quarter Earth's width — roughly Australia wide", accent: "#e2e8f0", diagram: "moon_distance" },
    { at: 0.35, until: 0.66, tag: "PLANET-MOON RATIO", stat: "27% Host Width", title: "Giant Relative to Earth", detail: "Largest moon compared to its host of any major planet", accent: "#cbd5e1", diagram: "moon_tidal_lock" },
    { at: 0.66, until: 1.0, tag: "MIND-BOGGLING FACT", stat: "384,400 km Gap", title: "All 7 Planets Fit Between Us!", detail: "Mercury through Neptune fit side-by-side in the Earth–Moon gap", accent: "#f8fafc", diagram: "moon_apollo" },
  ],
  "compare:ganymede": [
    { at: 0.0, until: 0.36, tag: "LARGEST MOON · 0.41× EARTH", stat: "5,262 km", title: "8% Wider Than Mercury", detail: "King of all moons — 51% wider than Earth's Moon", accent: "#d6d3d1", diagram: "mercury_size" },
    { at: 0.36, until: 0.68, tag: "VOLUME · FIT INSIDE", stat: "14.2 Fit in Earth", title: "Planet-Sized Satellite", detail: "Bigger than Mercury and over twice Pluto's width", accent: "#a8a29e", diagram: "moon_subsurface_ocean" },
    { at: 0.68, until: 1.0, tag: "MIND-BOGGLING FACT", stat: "Would Be a Planet", title: "Only Moon With Own Magnetosphere", detail: "If it orbited the Sun directly, it would be a full planet!", accent: "#e7e5e4", diagram: "magnetosphere" },
  ],
  "compare:titan": [
    { at: 0.0, until: 0.36, tag: "2ND LARGEST MOON · 0.40× EARTH", stat: "5,149 km", title: "Wider Than Mercury", detail: "96% of all the mass orbiting Saturn is packed in Titan", accent: "#f59e0b", diagram: "moon_methane_rain" },
    { at: 0.36, until: 0.68, tag: "VOLUME · FIT INSIDE", stat: "15.2 Fit in Earth", title: "Giant Golden Moon", detail: "48% wider than our Moon with liquid hydrocarbon seas", accent: "#fbbf24", diagram: "mercury_size" },
    { at: 0.68, until: 1.0, tag: "MIND-BOGGLING FACT", stat: "10× Taller Sky", title: "Puffy 600 km Atmosphere", detail: "Low gravity lets Titan's golden haze puff 10× higher than Earth's!", accent: "#fde68a", diagram: "earth_atmosphere" },
  ],
  "compare:callisto": [
    { at: 0.0, until: 0.36, tag: "3RD LARGEST MOON · 0.38× EARTH", stat: "4,821 km", title: "99% Width of Mercury", detail: "Virtually Mercury's size twin — yet only 1/3 as heavy", accent: "#a8a29e", diagram: "mercury_size" },
    { at: 0.36, until: 0.68, tag: "VOLUME · FIT INSIDE", stat: "18.5 Fit in Earth", title: "Half Rock, Half Ice", detail: "Low density makes Callisto puffy compared to iron-rich Mercury", accent: "#d6d3d1", diagram: "moon_subsurface_ocean" },
    { at: 0.68, until: 1.0, tag: "MIND-BOGGLING FACT", stat: "3,800 km Crater", title: "Valhalla Wider Than Our Moon", detail: "Its multi-ring impact basin is wider than Earth's entire Moon!", accent: "#e7e5e4", diagram: "moon_distance" },
  ],
  "compare:io": [
    { at: 0.0, until: 0.36, tag: "DIAMETER · 0.29× EARTH", stat: "3,643 km", title: "5% Wider Than Our Moon", detail: "43 Ios fit inside Earth — densest moon in the Solar System", accent: "#facc15", diagram: "moon_volcano" },
    { at: 0.36, until: 0.68, tag: "TIDAL FLEXING", stat: "100 m Tides", title: "Solid Rock Tides", detail: "Jupiter's gravity flexes Io's solid crust up & down by 100 m", accent: "#fde047", diagram: "tides" },
    { at: 0.68, until: 1.0, tag: "MIND-BOGGLING FACT", stat: "500 km Plumes", title: "1/7th Moon-Width Eruptions", detail: "Volcanic plumes shoot 500 km into space above a 3,643 km moon!", accent: "#fef08a", diagram: "moon_volcano" },
  ],
  "compare:europa": [
    { at: 0.0, until: 0.36, tag: "DIAMETER · 0.24× EARTH", stat: "3,122 km", title: "68 Europas Fit in Earth", detail: "10% smaller than Earth's Moon — smooth fractured ice shell", accent: "#bae6fd", diagram: "moon_subsurface_ocean" },
    { at: 0.36, until: 0.68, tag: "OCEAN DEPTH", stat: "100 km Deep", title: "10× Deeper Than Mariana Trench", detail: "Global salty ocean beneath a 15–25 km ice crust", accent: "#7dd3fc", diagram: "earth_oceans" },
    { at: 0.68, until: 1.0, tag: "MIND-BOGGLING FACT", stat: "2× Earth's Water", title: "Tiny Moon, Twice the Oceans", detail: "Just 1/4 Earth's width yet holds 2× all of Earth's liquid water!", accent: "#e0f2fe", diagram: "moon_subsurface_ocean" },
  ],
  "compare:triton": [
    { at: 0.0, until: 0.36, tag: "DIAMETER · 0.21× EARTH", stat: "2,707 km", title: "14% Wider Than Pluto", detail: "Over 104 Tritons fit inside Earth — 7th largest moon in Sol", accent: "#cbd5e1", diagram: "neptune_triton" },
    { at: 0.36, until: 0.68, tag: "NEPTUNE DOMINANCE", stat: "99.5% Moon Mass", title: "Dwarfs All Other Neptune Moons", detail: "Captured Kuiper Belt giant orbiting backward around Neptune", accent: "#94a3b8", diagram: "neptune_triton" },
    { at: 0.68, until: 1.0, tag: "MIND-BOGGLING FACT", stat: "Bigger Than Pluto", title: "Captured Dwarf Planet", detail: "Larger than Pluto and orbits in reverse — a stolen icy world!", accent: "#e2e8f0", diagram: "neptune_distance" },
  ],
  "compare:pluto": [
    { at: 0.0, until: 0.36, tag: "DIAMETER · 0.19× EARTH", stat: "2,377 km", title: "154 Plutos Fit in Earth", detail: "Only 18.6% of Earth's width — smaller than Earth's Moon", accent: "#e2c8b0", diagram: "moon_binary_orbit" },
    { at: 0.36, until: 0.68, tag: "CONTINENT SCALE", stat: "Half the USA", title: "Smaller Than Russia's Area", detail: "Total surface area is 17.7M km² — slightly less than Russia", accent: "#d6b89c", diagram: "mercury_size" },
    { at: 0.68, until: 1.0, tag: "MIND-BOGGLING FACT", stat: "1,600 km Heart", title: "Texas-Sized Nitrogen Glacier", detail: "Sputnik Planitia covers a huge fraction of Pluto's entire face!", accent: "#f3dec9", diagram: "moon_binary_orbit" },
  ],
  "compare:eris": [
    { at: 0.0, until: 0.36, tag: "DIAMETER · 0.18× EARTH", stat: "2,326 km", title: "Pluto's Exact Size Twin", detail: "Just 51 km narrower than Pluto — 165 Erises fit inside Earth", accent: "#e2e8f0", diagram: "mercury_size" },
    { at: 0.36, until: 0.68, tag: "MASS CHAMPION", stat: "+27% Heavier", title: "Heaviest Dwarf Planet", detail: "Outweighs Pluto by 27% despite being slightly narrower", accent: "#cbd5e1", diagram: "jupiter_mass" },
    { at: 0.68, until: 1.0, tag: "MIND-BOGGLING FACT", stat: "Rewrote Astronomy", title: "Triggered Dwarf Planet Class", detail: "Discovering this massive twin reshaped our Solar System map!", accent: "#f8fafc", diagram: "mercury_size" },
  ],
  "compare:haumea": [
    { at: 0.0, until: 0.36, tag: "TRIAXIAL · EGG WORLD", stat: "2,100 × 1,074 km", title: "Cosmic Rugby Ball", detail: "Stretched into an oval by a blistering 3.9-hour spin", accent: "#cbd5e1", diagram: "jupiter_spin" },
    { at: 0.36, until: 0.68, tag: "EXTREME RATIO", stat: "2:1 Length/Height", title: "Twice as Long as Tall", detail: "Most elongated large world in the entire Solar System", accent: "#94a3b8", diagram: "ring_plane" },
    { at: 0.68, until: 1.0, tag: "MIND-BOGGLING FACT", stat: "Has Its Own Ring", title: "Spinning Egg With Rings", detail: "One of the smallest worlds ever found with a ring system!", accent: "#e2e8f0", diagram: "ring_plane" },
  ],
  "compare:makemake": [
    { at: 0.0, until: 0.36, tag: "DIAMETER · 0.11× EARTH", stat: "1,430 km", title: "700+ Fit Inside Earth", detail: "About 60% of Pluto's diameter — distant Kuiper Belt world", accent: "#f5b085", diagram: "mercury_size" },
    { at: 0.36, until: 0.68, tag: "KUIPER GIANT", stat: "2nd Brightest KBO", title: "Icy Methane Mirror", detail: "Reflects 81% of sunlight despite being tiny and 45 AU away", accent: "#fb923c", diagram: "light_beam" },
    { at: 0.68, until: 1.0, tag: "MIND-BOGGLING FACT", stat: "11% Earth Width", title: "Compact Icy Dwarf", detail: "Smaller than the distance from New York to Miami!", accent: "#fdba74", diagram: "mercury_size" },
  ],
  "compare:charon": [
    { at: 0.0, until: 0.36, tag: "DIAMETER · 0.095× EARTH", stat: "1,212 km", title: "Half of Pluto's Width", detail: "1,160 Charons fit inside Earth — huge relative to Pluto", accent: "#cbd5e1", diagram: "moon_binary_orbit" },
    { at: 0.36, until: 0.68, tag: "DOUBLE PLANET", stat: "12% Pluto Mass", title: "Orbits Empty Space", detail: "Shared center of mass sits outside Pluto's surface!", accent: "#94a3b8", diagram: "moon_binary_orbit" },
    { at: 0.68, until: 1.0, tag: "MIND-BOGGLING FACT", stat: "1,000 km Canyon", title: "Grand Canyon Across a Mini World", detail: "A canyon 4× deeper than Grand Canyon wraps around its belly!", accent: "#e2e8f0", diagram: "mars_canyon" },
  ],
  "compare:ceres": [
    { at: 0.0, until: 0.36, tag: "DIAMETER · 0.074× EARTH", stat: "939 km", title: "About the Width of Texas", detail: "2,400 Cereses fit inside Earth — smallest dwarf planet", accent: "#a8a29e", diagram: "mercury_size" },
    { at: 0.36, until: 0.68, tag: "ASTEROID BELT KING", stat: "1/3 of Belt Mass", title: "Dominates the Asteroid Belt", detail: "Holds ~30% of the mass of millions of asteroids combined", accent: "#d6d3d1", diagram: "solar_mass_share" },
    { at: 0.68, until: 1.0, tag: "MIND-BOGGLING FACT", stat: "Tiny Yet Round", title: "Gravity Pulls It Spherical", detail: "Smallest known world with enough gravity to pull into a sphere!", accent: "#e7e5e4", diagram: "mercury_size" },
  ],
  "compare:phobos": [
    { at: 0.0, until: 0.36, tag: "DIAMETER · 22 km", stat: "22.5 km Wide", title: "15-Minute Highway Drive", detail: "190 million Phoboses could fit inside Earth!", accent: "#a8a29e", diagram: "mercury_size" },
    { at: 0.36, until: 0.68, tag: "MICRO-GRAVITY", stat: "0.0057 m/s²", title: "Jump Over a Skyscraper", detail: "Gravity is 1,700× weaker than Earth — a jump takes minutes!", accent: "#d6d3d1", diagram: "moon_distance" },
    { at: 0.68, until: 1.0, tag: "MIND-BOGGLING FACT", stat: "9 km Crater", title: "Crater Half Its Own Size", detail: "Stickney Crater nearly shattered Phobos apart on impact!", accent: "#e7e5e4", diagram: "moon_distance" },
  ],
  "compare:deimos": [
    { at: 0.0, until: 0.36, tag: "DIAMETER · 12 km", stat: "12.4 km Wide", title: "Smaller Than One City", detail: "Over 1 billion Deimoses could fit inside Earth!", accent: "#94a3b8", diagram: "mercury_size" },
    { at: 0.36, until: 0.68, tag: "FEATHER GRAVITY", stat: "0.003 m/s²", title: "Weigh Grams Not Kilograms", detail: "A 50 kg person weighs only 15 grams on Deimos!", accent: "#cbd5e1", diagram: "moon_distance" },
    { at: 0.68, until: 1.0, tag: "MIND-BOGGLING FACT", stat: "20 km/h Escape", title: "Launch Into Space on a Bike", detail: "Pedaling a bicycle fast enough launches you off Deimos forever!", accent: "#e2e8f0", diagram: "light_beam" },
  ],
};

/**
 * Large, crisp, self-explanatory 148x92 animated 2D visual infographics (SMIL + SVG)
 * designed so every scientific phenomenon is immediately understood at a glance.
 */
const ExplainerAnimation = memo(function ExplainerAnimation({
  kind,
  accent,
}: {
  kind: DiagramKind;
  accent: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const svg = wrapRef.current?.querySelector("svg") as (SVGSVGElement & {
      unpauseAnimations?: () => void;
      setCurrentTime?: (t: number) => void;
    }) | null;
    if (!svg) return;
    try {
      svg.unpauseAnimations?.();
      svg.setCurrentTime?.(0);
    } catch {
      // ignore browsers without SMIL control methods
    }
  }, [kind, accent]);

  const lbl = "fill-white/75 font-mono text-[7.5px] uppercase tracking-[0.11em]";
  const renderSvg = () => {
    switch (kind) {
    /* ── SUN CARD 1: Spectral Classification O-B-A-F-[G]-K-M ── */
    case "solar_spectral": {
      const stars: { cls: string; x: number; r: number; fill: string; isSol?: boolean }[] = [
        { cls: "O", x: 16, r: 8.5, fill: "#60a5fa" },
        { cls: "B", x: 35, r: 7.5, fill: "#93c5fd" },
        { cls: "A", x: 54, r: 6.8, fill: "#e0f2fe" },
        { cls: "F", x: 73, r: 6.2, fill: "#fef9c3" },
        { cls: "G", x: 93, r: 6.8, fill: "#ffd56b", isSol: true },
        { cls: "K", x: 113, r: 5.4, fill: "#fb923c" },
        { cls: "M", x: 132, r: 4.4, fill: "#ef4444" },
      ];
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <line x1="12" y1="45" x2="136" y2="45" stroke="rgba(255,255,255,0.22)" strokeWidth="1" strokeDasharray="2 3" />
          {/* Pulsing lock reticle on G2V Sol */}
          <circle cx="93" cy="45" r="13" fill="none" stroke={accent} strokeWidth="1.3" strokeDasharray="4 3">
            <animateTransform attributeName="transform" type="rotate" from="0 93 45" to="360 93 45" dur="7s" repeatCount="indefinite" />
          </circle>
          <circle cx="93" cy="45" r="10" fill={accent} fillOpacity="0.24">
            <animate attributeName="r" values="9;13;9" dur="2s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.35;0.1;0.35" dur="2s" repeatCount="indefinite" />
          </circle>
          {/* Pointer tag above G */}
          <polygon points="93,26 89,19 97,19" fill={accent}>
            <animateTransform attributeName="transform" type="translate" values="0 0;0 2.5;0 0" dur="1.5s" repeatCount="indefinite" />
          </polygon>
          <text x="93" y="14" textAnchor="middle" className="fill-amber-200 font-mono text-[8px] font-bold tracking-wider">SOL · G2V</text>
          {stars.map((s) => (
            <g key={s.cls}>
              <circle
                cx={s.x}
                cy="45"
                r={s.r}
                fill={s.fill}
                fillOpacity={s.isSol ? 1 : 0.72}
                stroke={s.isSol ? "#fff" : "none"}
                strokeWidth={s.isSol ? 1.3 : 0}
              />
              <text
                x={s.x}
                y="67"
                textAnchor="middle"
                className={s.isSol ? "fill-amber-200 font-mono text-[8.5px] font-bold" : "fill-white/55 font-mono text-[7.5px]"}
              >
                {s.cls}
              </text>
            </g>
          ))}
          <text x="74" y="84" textAnchor="middle" className={lbl}>HOT BLUE ← SPECTRAL → COOL RED</text>
        </svg>
      );
    }

    /* ── SUN CARD 2: 99.86% Solar System Mass Share ── */
    case "solar_mass_share":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Glowing Sun disc on left */}
          <circle cx="42" cy="34" r="24" fill={accent} fillOpacity="0.2">
            <animate attributeName="r" values="23;26;23" dur="2.6s" repeatCount="indefinite" />
          </circle>
          <circle cx="42" cy="34" r="18" fill={accent} fillOpacity="0.88" stroke="#fff3c4" strokeWidth="1.2" />
          <text x="42" y="36.5" textAnchor="middle" className="fill-black/90 font-mono text-[8px] font-bold">SOL</text>
          {/* Tiny 0.14% planets cluster on right */}
          <text x="114" y="21" textAnchor="middle" className="fill-sky-200 font-mono text-[7.5px]">ALL 8 PLANETS</text>
          <circle cx="94" cy="35" r="1.4" fill="#94a3b8" />
          <circle cx="101" cy="35" r="1.8" fill="#38bdf8" />
          <circle cx="111" cy="35" r="3.6" fill="#e0a96d" stroke="#fde68a" strokeWidth="0.7" />
          <circle cx="122" cy="35" r="2.8" fill="#e8d29c" />
          <ellipse cx="122" cy="35" rx="5.5" ry="1.4" fill="none" stroke="#e8d29c" strokeWidth="0.8" />
          <circle cx="132" cy="35" r="2.0" fill="#60a5fa" />
          <text x="114" y="48" textAnchor="middle" className="fill-white/75 font-mono text-[7.5px] font-bold">0.14%</text>
          {/* Animated mass proportion bar */}
          <rect x="12" y="61" width="124" height="10" rx="5" fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.22)" strokeWidth="0.9" />
          <rect x="12" y="61" width="120" height="10" rx="5" fill={accent}>
            <animate attributeName="width" values="102;120;102" dur="2.6s" repeatCount="indefinite" />
          </rect>
          <rect x="133" y="62.5" width="2.5" height="7" rx="1" fill="#38bdf8" />
          <text x="74" y="84" textAnchor="middle" className={lbl}>SUN 99.86% · PLANETS 0.14%</text>
        </svg>
      );

    /* ── SUN CARD 3: 15M K Nuclear Core Cutaway ── */
    case "solar_layers":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Outer Convective Shell */}
          <circle cx="52" cy="44" r="30" fill="#ea580c" fillOpacity="0.45" stroke="#fdba74" strokeWidth="1.4" />
          {/* Middle Radiative Zone */}
          <circle cx="52" cy="44" r="20" fill="#f97316" fillOpacity="0.6" stroke="#fde047" strokeWidth="1.1" strokeDasharray="3 2">
            <animateTransform attributeName="transform" type="rotate" from="0 52 44" to="360 52 44" dur="12s" repeatCount="indefinite" />
          </circle>
          {/* White-hot 15M K Core */}
          <circle cx="52" cy="44" r="10.5" fill="#fffbeb" stroke="#fff" strokeWidth="1.5">
            <animate attributeName="r" values="9.5;11.5;9.5" dur="1.7s" repeatCount="indefinite" />
          </circle>
          {/* Expanding thermal pulse from core */}
          <circle cx="52" cy="44" r="10" fill="none" stroke="#fff" strokeWidth="1.2">
            <animate attributeName="r" values="10;29" dur="2.1s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.85;0" dur="2.1s" repeatCount="indefinite" />
          </circle>
          {/* Clean right-hand layer pointers */}
          <line x1="63" y1="44" x2="94" y2="24" stroke="#fff" strokeWidth="1" opacity="0.85" />
          <text x="97" y="26" className="fill-white font-mono text-[7.5px] font-bold">CORE · 15M K</text>
          <line x1="70" y1="46" x2="94" y2="45" stroke="#fde047" strokeWidth="1" opacity="0.8" />
          <text x="97" y="47" className="fill-amber-200 font-mono text-[7px]">RADIATIVE</text>
          <line x1="78" y1="56" x2="94" y2="64" stroke="#fb923c" strokeWidth="1" opacity="0.8" />
          <text x="97" y="66" className="fill-orange-200 font-mono text-[7px]">CONVECTIVE</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>SOLAR INTERIOR LAYERS</text>
        </svg>
      );

    /* ── SUN CARD 4: Hydrogen Fusion Engine (600M t/s) ── */
    case "core_fusion":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Gamma-ray energy burst rings */}
          <circle cx="74" cy="42" r="10" fill="none" stroke="#fff7d6" strokeWidth="1.6">
            <animate attributeName="r" values="10;33;10" dur="2s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.9;0;0.9" dur="2s" repeatCount="indefinite" />
          </circle>
          <circle cx="74" cy="42" r="10" fill="none" stroke={accent} strokeWidth="1.3">
            <animate attributeName="r" values="10;26;10" dur="2s" begin="0.35s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.85;0;0.85" dur="2s" begin="0.35s" repeatCount="indefinite" />
          </circle>
          {/* Left H nucleus colliding */}
          <g>
            <animateTransform attributeName="transform" type="translate" values="0 0;36 0;0 0" dur="2s" repeatCount="indefinite" />
            <circle cx="26" cy="42" r="9.5" fill="#38bdf8" fillOpacity="0.32" stroke="#7dd3fc" strokeWidth="1.5" />
            <text x="26" y="45" textAnchor="middle" className="fill-sky-100 font-mono text-[9px] font-bold">H</text>
          </g>
          {/* Right H nucleus colliding */}
          <g>
            <animateTransform attributeName="transform" type="translate" values="0 0;-36 0;0 0" dur="2s" repeatCount="indefinite" />
            <circle cx="122" cy="42" r="9.5" fill="#38bdf8" fillOpacity="0.32" stroke="#7dd3fc" strokeWidth="1.5" />
            <text x="122" y="45" textAnchor="middle" className="fill-sky-100 font-mono text-[9px] font-bold">H</text>
          </g>
          {/* Central fused Helium core */}
          <circle cx="74" cy="42" r="13.5" fill={accent} fillOpacity="0.4" stroke="#fff" strokeWidth="1.6">
            <animate attributeName="r" values="11.5;15;11.5" dur="2s" repeatCount="indefinite" />
          </circle>
          <text x="74" y="45.5" textAnchor="middle" className="fill-white font-mono text-[10px] font-bold">He</text>
          <text x="74" y="15" textAnchor="middle" className="fill-amber-200 font-mono text-[7.5px] font-bold">600M TONS / SEC</text>
          <text x="74" y="84" textAnchor="middle" className={lbl}>H + H → He + PHOTONS</text>
        </svg>
      );

    /* ── SUN CARD 5: Boiling Photosphere Granulation (5,772 K) ── */
    case "solar_granulation":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Boiling convection plasma granules */}
          <ellipse cx="32" cy="46" rx="18" ry="12" fill="#f59e0b" fillOpacity="0.45" stroke="#fde68a" strokeWidth="1.2">
            <animate attributeName="ry" values="11;13.5;11" dur="2.1s" repeatCount="indefinite" />
          </ellipse>
          <ellipse cx="74" cy="48" rx="22" ry="14" fill="#fb923c" fillOpacity="0.52" stroke="#fef08a" strokeWidth="1.3">
            <animate attributeName="ry" values="14;11.5;14" dur="1.9s" repeatCount="indefinite" />
          </ellipse>
          <ellipse cx="116" cy="46" rx="18" ry="12" fill="#f59e0b" fillOpacity="0.45" stroke="#fde68a" strokeWidth="1.2">
            <animate attributeName="ry" values="12;14;12" dur="2.3s" repeatCount="indefinite" />
          </ellipse>
          {/* Dark magnetic sunspot umbra */}
          <ellipse cx="116" cy="46" rx="7" ry="4.5" fill="#1c0d04" stroke="#fb923c" strokeWidth="1.1" />
          <text x="116" y="66" textAnchor="middle" className="fill-orange-200 font-mono text-[6.8px]">SUNSPOT</text>
          {/* Rising heat convection plumes */}
          <g stroke="#fff7d6" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M32 34 L32 18 M28 22 L32 18 L36 22">
              <animateTransform attributeName="transform" type="translate" values="0 4;0 -3;0 4" dur="1.6s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="0.35;1;0.35" dur="1.6s" repeatCount="indefinite" />
            </path>
            <path d="M74 34 L74 16 M70 20 L74 16 L78 20">
              <animateTransform attributeName="transform" type="translate" values="0 5;0 -3;0 5" dur="1.4s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="1;0.35;1" dur="1.4s" repeatCount="indefinite" />
            </path>
          </g>
          <text x="54" y="13" textAnchor="middle" className="fill-amber-100 font-mono text-[7.5px] font-bold">5,772 K SURFACE</text>
          <text x="74" y="84" textAnchor="middle" className={lbl}>BOILING PLASMA GRANULES</text>
        </svg>
      );

    /* ── SUN CARD 6: Superheated Magnetic Loops & Million-Degree Corona ── */
    case "solar_corona_loops":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Outer corona glow halo */}
          <path d="M8 70 Q74 36 140 70" fill="none" stroke="#ff9234" strokeWidth="14" opacity="0.16" />
          {/* Tall magnetic prominence arch #1 */}
          <path d="M30 62 C26 16, 86 12, 84 56" fill="none" stroke="#ff7b29" strokeWidth="4.5" opacity="0.38" strokeLinecap="round" />
          <path d="M30 62 C26 16, 86 12, 84 56" fill="none" stroke="#fff3c4" strokeWidth="1.8" strokeDasharray="7 5" strokeLinecap="round">
            <animate attributeName="stroke-dashoffset" values="24;0" dur="1.2s" repeatCount="indefinite" />
          </path>
          {/* Secondary magnetic prominence arch #2 */}
          <path d="M76 58 C84 22, 126 24, 122 64" fill="none" stroke={accent} strokeWidth="3.8" opacity="0.38" strokeLinecap="round" />
          <path d="M76 58 C84 22, 126 24, 122 64" fill="none" stroke="#fde047" strokeWidth="1.5" strokeDasharray="6 5" strokeLinecap="round">
            <animate attributeName="stroke-dashoffset" values="0;22" dur="1.35s" repeatCount="indefinite" />
          </path>
          {/* Curved glowing solar limb */}
          <path d="M10 72 Q74 44 138 72 L138 78 L10 78 Z" fill={accent} fillOpacity="0.82" stroke="#fff3c4" strokeWidth="1.4" />
          <text x="58" y="16" textAnchor="middle" className="fill-amber-200 font-mono text-[7.5px] font-bold">1,000,000 K CORONA</text>
          <text x="74" y="86" textAnchor="middle" className={lbl}>MAGNETIC PLASMA LOOPS</text>
        </svg>
      );

    /* ── SUN CARD 7: Light Travel 150M km in 8m 20s ── */
    case "light_beam":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Sun */}
          <circle cx="23" cy="42" r="16" fill={accent} fillOpacity="0.24">
            <animate attributeName="r" values="15;17.5;15" dur="2.2s" repeatCount="indefinite" />
          </circle>
          <circle cx="23" cy="42" r="10.5" fill={accent} stroke="#fff7d6" strokeWidth="1" />
          <text x="23" y="70" textAnchor="middle" className={lbl}>SUN</text>
          {/* Earth + tiny Moon */}
          <circle cx="126" cy="42" r="7.5" fill="#38bdf8" stroke="#bae6fd" strokeWidth="1.2" />
          <circle cx="136" cy="33" r="1.8" fill="#e2e8f0" />
          <text x="126" y="70" textAnchor="middle" className={lbl}>EARTH</text>
          {/* Dashed 1 AU light path */}
          <line x1="38" y1="42" x2="115" y2="42" stroke={accent} strokeWidth="1.2" strokeDasharray="3 3" opacity="0.55" />
          {/* Racing golden photon packet */}
          <g>
            <animateTransform attributeName="transform" type="translate" values="0 0;76 0" dur="1.7s" repeatCount="indefinite" />
            <line x1="34" y1="42" x2="47" y2="42" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="47" cy="42" r="3.4" fill="#fff" />
            <circle cx="47" cy="42" r="6.5" fill={accent} fillOpacity="0.35" />
          </g>
          <text x="75" y="21" textAnchor="middle" className="fill-amber-200 font-mono text-[8px] font-bold tracking-wider">150M km · 1 AU</text>
          <text x="75" y="84" textAnchor="middle" className={lbl}>299,792 km/s · 8m 20s</text>
        </svg>
      );

    /* ── MERCURY CARD 1: Size Comparison (Earth vs Mercury vs Moon) ── */
    case "mercury_size":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <line x1="12" y1="64" x2="136" y2="64" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
          {/* Earth reference */}
          <circle cx="34" cy="40" r="24" fill="#2563eb" fillOpacity="0.45" stroke="#7dd3fc" strokeWidth="1.2" />
          <text x="34" y="42" textAnchor="middle" className="fill-sky-100 font-mono text-[7.5px]">EARTH</text>
          <text x="34" y="74" textAnchor="middle" className="fill-white/55 font-mono text-[6.8px]">100%</text>
          {/* Mercury highlighted with pulsing scan ring */}
          <circle cx="86" cy="54.5" r="13" fill="none" stroke={accent} strokeWidth="1.2" strokeDasharray="3 2.5">
            <animateTransform attributeName="transform" type="rotate" from="0 86 54.5" to="360 86 54.5" dur="7s" repeatCount="indefinite" />
          </circle>
          <circle cx="86" cy="54.5" r="9.2" fill={accent} fillOpacity="0.88" stroke="#fff" strokeWidth="1.2" />
          <circle cx="83" cy="52" r="1.5" fill="rgba(0,0,0,0.28)" />
          <circle cx="89" cy="56.5" r="1.8" fill="rgba(0,0,0,0.25)" />
          <polygon points="86,36 82.5,30 89.5,30" fill={accent}>
            <animateTransform attributeName="transform" type="translate" values="0 0;0 2.5;0 0" dur="1.5s" repeatCount="indefinite" />
          </polygon>
          <text x="86" y="25" textAnchor="middle" className="fill-white font-mono text-[7.5px] font-bold">MERCURY</text>
          <text x="86" y="74" textAnchor="middle" className="fill-amber-200 font-mono text-[7.2px] font-bold">38%</text>
          {/* Moon reference */}
          <circle cx="122" cy="57.5" r="6.5" fill="#94a3b8" fillOpacity="0.55" stroke="#cbd5e1" strokeWidth="1" />
          <text x="122" y="45" textAnchor="middle" className="fill-white/55 font-mono text-[6.8px]">MOON</text>
          <text x="122" y="74" textAnchor="middle" className="fill-white/55 font-mono text-[6.8px]">27%</text>
          <text x="74" y="86" textAnchor="middle" className={lbl}>SMALLEST PLANET SCALE</text>
        </svg>
      );

    /* ── MERCURY CARD 2: Tight 58M km Inner Orbit Hugging the Sun ── */
    case "mercury_orbit":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Outer Earth orbit arc for perspective */}
          <ellipse cx="44" cy="43" rx="88" ry="30" fill="none" stroke="rgba(125,211,252,0.22)" strokeWidth="1" strokeDasharray="3 3" />
          <circle cx="131" cy="43" r="3.5" fill="#38bdf8" />
          <text x="131" y="55" textAnchor="middle" className="fill-sky-300/75 font-mono text-[6.5px]">EARTH</text>
          {/* Tight Mercury orbit */}
          <ellipse cx="52" cy="43" rx="34" ry="18" fill="none" stroke={accent} strokeWidth="1.4" strokeDasharray="4 3" opacity="0.85" />
          {/* Blazing Sun at focus */}
          <circle cx="42" cy="43" r="14" fill="#ffb347" fillOpacity="0.25">
            <animate attributeName="r" values="13;15.5;13" dur="2s" repeatCount="indefinite" />
          </circle>
          <circle cx="42" cy="43" r="9.5" fill="#ffb347" stroke="#fff7d6" strokeWidth="1" />
          {/* Fast-orbiting Mercury */}
          <g>
            <animateMotion dur="2.1s" repeatCount="indefinite" path="M 86,43 A 34,18 0 1,1 18,43 A 34,18 0 1,1 86,43" />
            <circle r="4.2" fill="#e2e8f0" stroke="#fff" strokeWidth="1" />
          </g>
          {/* 58M km caliper */}
          <line x1="53" y1="43" x2="84" y2="43" stroke="#fff" strokeWidth="1" strokeDasharray="2 2" opacity="0.8" />
          <text x="74" y="16" textAnchor="middle" className="fill-amber-200 font-mono text-[8px] font-bold">58M km · 0.39 AU</text>
          <text x="74" y="84" textAnchor="middle" className={lbl}>FAST INNERMOST ORBIT</text>
        </svg>
      );

    /* ── MERCURY CARD 3: No Atmosphere / Heat Escaping to Vacuum ── */
    case "mercury_exosphere":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Bare rocky cratered horizon */}
          <path d="M12 68 Q74 48 136 68 L136 74 L12 74 Z" fill="#64748b" fillOpacity="0.52" stroke="#cbd5e1" strokeWidth="1.3" />
          {/* Dashed empty sky marker */}
          <path d="M18 40 Q74 22 130 40" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1" strokeDasharray="3 4" />
          <text x="74" y="17" textAnchor="middle" className="fill-slate-200 font-mono text-[7.5px] font-bold">VACUUM · NO AIR BLANKET</text>
          {/* Incoming sunbeam */}
          <line x1="30" y1="22" x2="50" y2="57" stroke="#fde047" strokeWidth="1.8" strokeDasharray="4 3">
            <animate attributeName="stroke-dashoffset" values="14;0" dur="1.3s" repeatCount="indefinite" />
          </line>
          {/* Escaping IR heat straight out to space */}
          <g stroke="#fb7185" strokeWidth="1.7" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M68 55 L68 25 M64 29 L68 25 L72 29">
              <animateTransform attributeName="transform" type="translate" values="0 5;0 -4;0 5" dur="1.5s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="0.3;1;0.3" dur="1.5s" repeatCount="indefinite" />
            </path>
            <path d="M96 57 L106 27 M101 29 L106 27 L108 32">
              <animateTransform attributeName="transform" type="translate" values="0 4;0 -4;0 4" dur="1.5s" begin="0.4s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="0.3;1;0.3" dur="1.5s" begin="0.4s" repeatCount="indefinite" />
            </path>
          </g>
          <text x="74" y="85" textAnchor="middle" className={lbl}>HEAT ESCAPES STRAIGHT OUT</text>
        </svg>
      );

    /* ── MERCURY CARD 4: Giant 85% Iron Core & Cratered Crust ── */
    case "mercury_iron_core":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Thin cratered rocky silicate crust */}
          <circle cx="52" cy="43" r="29" fill="#64748b" fillOpacity="0.58" stroke="#cbd5e1" strokeWidth="1.5" />
          {/* Surface craters on rim */}
          <circle cx="30" cy="28" r="2.2" fill="#1e293b" stroke="#94a3b8" strokeWidth="0.7" />
          <circle cx="26" cy="46" r="2.6" fill="#1e293b" stroke="#94a3b8" strokeWidth="0.7" />
          <circle cx="38" cy="64" r="2" fill="#1e293b" stroke="#94a3b8" strokeWidth="0.7" />
          {/* Giant 85% metallic iron core */}
          <circle cx="52" cy="43" r="23" fill="#d97706" fillOpacity="0.55" stroke="#fcd34d" strokeWidth="1.4" />
          <circle cx="52" cy="43" r="14" fill="#fbbf24" fillOpacity="0.72" stroke="#fffbeb" strokeWidth="1.2">
            <animate attributeName="r" values="13;15;13" dur="2.1s" repeatCount="indefinite" />
          </circle>
          <text x="52" y="45.5" textAnchor="middle" className="fill-black/90 font-mono text-[8.5px] font-bold">Fe</text>
          {/* Callout pointers */}
          <line x1="69" y1="35" x2="94" y2="25" stroke="#fcd34d" strokeWidth="1" />
          <text x="97" y="27" className="fill-amber-200 font-mono text-[7.5px] font-bold">IRON CORE</text>
          <text x="97" y="36" className="fill-white/70 font-mono text-[7px]">~85% RADIUS</text>
          <line x1="79" y1="53" x2="94" y2="57" stroke="#cbd5e1" strokeWidth="1" />
          <text x="97" y="59" className="fill-slate-200 font-mono text-[7px]">THIN CRUST</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>CRATERED IRON-RICH WORLD</text>
        </svg>
      );

    /* ── MERCURY CARD 6: 176-Day Solar Day vs 88-Day Year (2:1) ── */
    case "mercury_day_year":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Row 1: 1 Year = 88 Earth Days (2 segments = 176d) */}
          <text x="12" y="21" className="fill-sky-200 font-mono text-[7.5px] font-bold">1 YEAR = 88d</text>
          <text x="136" y="21" textAnchor="end" className="fill-white/55 font-mono text-[7px]">2 ORBITS</text>
          <rect x="12" y="26" width="60" height="10" rx="4" fill="#38bdf8" fillOpacity="0.35" stroke="#7dd3fc" strokeWidth="1" />
          <rect x="76" y="26" width="60" height="10" rx="4" fill="#38bdf8" fillOpacity="0.22" stroke="#7dd3fc" strokeWidth="1" strokeDasharray="3 2" />
          <rect x="12" y="26" width="60" height="10" rx="4" fill="#38bdf8" fillOpacity="0.85">
            <animate attributeName="width" values="10;60;10" dur="3.2s" repeatCount="indefinite" />
          </rect>
          <rect x="76" y="26" width="0" height="10" rx="4" fill="#38bdf8" fillOpacity="0.85">
            <animate attributeName="width" values="10;60;10" dur="3.2s" begin="1.6s" repeatCount="indefinite" />
          </rect>
          {/* Row 2: 1 Solar Day = 176 Earth Days */}
          <text x="12" y="53" className="fill-amber-200 font-mono text-[7.5px] font-bold">1 SOLAR DAY = 176d</text>
          <text x="136" y="53" textAnchor="end" className="fill-amber-200 font-mono text-[7.5px] font-bold">2× YEAR</text>
          <rect x="12" y="58" width="124" height="11" rx="5" fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.25)" strokeWidth="1" />
          <rect x="12" y="58" width="124" height="11" rx="5" fill="#fbbf24">
            <animate attributeName="width" values="6;124" dur="3.6s" repeatCount="indefinite" />
          </rect>
          <text x="74" y="84" textAnchor="middle" className={lbl}>3 SPINS EVERY 2 ORBITS (3:2)</text>
        </svg>
      );

    /* ── VENUS CARD 1: Earth's Twin Size Comparison (95%) ── */
    case "venus_twin_size":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <line x1="14" y1="64" x2="134" y2="64" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
          {/* Earth */}
          <circle cx="44" cy="41" r="22" fill="#2563eb" fillOpacity="0.48" stroke="#7dd3fc" strokeWidth="1.3" />
          <text x="44" y="43.5" textAnchor="middle" className="fill-sky-100 font-mono text-[7.5px] font-bold">EARTH</text>
          <text x="44" y="74" textAnchor="middle" className="fill-white/60 font-mono text-[6.8px]">12,742 km</text>
          {/* Venus (95% identical) */}
          <circle cx="104" cy="42" r="21" fill={accent} fillOpacity="0.52" stroke="#fff3c4" strokeWidth="1.4">
            <animate attributeName="r" values="20.5;21.6;20.5" dur="2.2s" repeatCount="indefinite" />
          </circle>
          <text x="104" y="44.5" textAnchor="middle" className="fill-amber-50 font-mono text-[7.5px] font-bold">VENUS</text>
          <text x="104" y="74" textAnchor="middle" className="fill-amber-200 font-mono text-[6.8px] font-bold">12,104 km</text>
          {/* Pulsing equality bridge */}
          <line x1="68" y1="41" x2="81" y2="41" stroke="#fff" strokeWidth="1.4" strokeDasharray="3 2">
            <animate attributeName="stroke-dashoffset" values="10;0" dur="1.2s" repeatCount="indefinite" />
          </line>
          <text x="74" y="15" textAnchor="middle" className="fill-amber-200 font-mono text-[8px] font-bold">95% SIZE MATCH</text>
          <text x="74" y="86" textAnchor="middle" className={lbl}>PLANETARY TWIN SCALE</text>
        </svg>
      );

    /* ── VENUS CARD 3: 92× Crushing CO₂ & Sulfuric Acid Pressure ── */
    case "venus_pressure":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Thick yellow sulfuric acid cloud canopy */}
          <path d="M10 22 Q42 12 74 22 T138 22" fill="none" stroke="#facc15" strokeWidth="5.5" strokeLinecap="round" opacity="0.6" />
          <path d="M14 29 Q46 21 78 29 T134 29" fill="none" stroke="#fde047" strokeWidth="2.5" strokeDasharray="10 6" opacity="0.8">
            <animate attributeName="stroke-dashoffset" values="32;0" dur="2.2s" repeatCount="indefinite" />
          </path>
          {/* Crushing downward pressure arrows */}
          <g stroke="#fb923c" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M36 34 L36 58 M32 54 L36 58 L40 54">
              <animateTransform attributeName="transform" type="translate" values="0 -4;0 4;0 -4" dur="1.4s" repeatCount="indefinite" />
            </path>
            <path d="M74 34 L74 58 M70 54 L74 58 L78 54">
              <animateTransform attributeName="transform" type="translate" values="0 -4;0 4;0 -4" dur="1.4s" begin="0.25s" repeatCount="indefinite" />
            </path>
            <path d="M112 34 L112 58 M108 54 L112 58 L116 54">
              <animateTransform attributeName="transform" type="translate" values="0 -4;0 4;0 -4" dur="1.4s" begin="0.5s" repeatCount="indefinite" />
            </path>
          </g>
          {/* Ground slab under pressure */}
          <rect x="14" y="64" width="120" height="8" rx="3" fill="#92400e" fillOpacity="0.7" stroke="#fbbf24" strokeWidth="1.1" />
          <text x="74" y="13" textAnchor="middle" className="fill-yellow-200 font-mono text-[7.5px] font-bold">H₂SO₄ CLOUDS · 96% CO₂</text>
          <text x="74" y="84" textAnchor="middle" className={lbl}>92 BAR CRUSHING PRESSURE</text>
        </svg>
      );

    /* ── VENUS CARD 4: 465 °C — Hot Enough to Melt Lead (327 °C) ── */
    case "venus_melt_lead":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Thermometer column on left */}
          <rect x="26" y="14" width="10" height="48" rx="5" fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.4)" strokeWidth="1.1" />
          <circle cx="31" cy="64" r="7.5" fill="#f97316" stroke="#fed7aa" strokeWidth="1.1" />
          <rect x="28" y="18" width="6" height="44" rx="3" fill="#f97316">
            <animate attributeName="y" values="36;18;36" dur="2.4s" repeatCount="indefinite" />
            <animate attributeName="height" values="26;44;26" dur="2.4s" repeatCount="indefinite" />
          </rect>
          {/* Lead melt threshold line */}
          <line x1="38" y1="36" x2="64" y2="36" stroke="#94a3b8" strokeWidth="1" strokeDasharray="2 2" />
          <text x="66" y="38.5" className="fill-slate-200 font-mono text-[6.8px]">327° LEAD MELTS</text>
          <line x1="38" y1="20" x2="64" y2="20" stroke="#fb923c" strokeWidth="1.1" />
          <text x="66" y="22.5" className="fill-orange-200 font-mono text-[7.5px] font-bold">465°C VENUS</text>
          {/* Dripping molten lead bar */}
          <rect x="74" y="48" width="44" height="9" rx="2" fill="#94a3b8" stroke="#e2e8f0" strokeWidth="1" />
          <text x="96" y="55" textAnchor="middle" className="fill-black/90 font-mono text-[6.8px] font-bold">LEAD (Pb)</text>
          <circle cx="88" cy="62" r="2.2" fill="#fdba74">
            <animate attributeName="cy" values="58;71;58" dur="1.5s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="1;0.15;1" dur="1.5s" repeatCount="indefinite" />
          </circle>
          <circle cx="106" cy="62" r="2" fill="#fb923c">
            <animate attributeName="cy" values="58;71;58" dur="1.5s" begin="0.7s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="1;0.15;1" dur="1.5s" begin="0.7s" repeatCount="indefinite" />
          </circle>
          <text x="74" y="85" textAnchor="middle" className={lbl}>MELTS SOLID LEAD ON CONTACT</text>
        </svg>
      );

    /* ── VENUS CARD 5: Retrograde Spin — Sun Rises in West ── */
    case "venus_retrograde":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Horizon */}
          <path d="M12 68 Q74 56 136 68" fill={accent} fillOpacity="0.25" stroke={accent} strokeWidth="1.4" />
          <text x="20" y="75" className="fill-amber-200 font-mono text-[7.5px] font-bold">WEST ↑</text>
          <text x="128" y="75" textAnchor="end" className="fill-white/60 font-mono text-[7.5px]">↓ EAST</text>
          {/* Dashed backward Sun arc from West (left) to East (right) */}
          <path d="M24 58 Q74 10 124 58" fill="none" stroke="#fde047" strokeWidth="1.3" strokeDasharray="4 3" opacity="0.65" />
          <g>
            <animateMotion dur="3s" repeatCount="indefinite" path="M 24,58 Q 74,10 124,58" />
            <circle r="7.5" fill="#fde047" fillOpacity="0.3" />
            <circle r="4.5" fill="#fff7d6" stroke="#fbbf24" strokeWidth="1" />
          </g>
          {/* Clockwise retrograde spin badge */}
          <circle cx="74" cy="48" r="10" fill="none" stroke="#fde68a" strokeWidth="1.4" strokeDasharray="16 8">
            <animateTransform attributeName="transform" type="rotate" from="0 74 48" to="360 74 48" dur="3.6s" repeatCount="indefinite" />
          </circle>
          <text x="74" y="50.5" textAnchor="middle" className="fill-amber-100 font-mono text-[7px] font-bold">CW</text>
          <text x="74" y="86" textAnchor="middle" className={lbl}>RETROGRADE BACKWARD SPIN</text>
        </svg>
      );

    /* ── EARTH CARD 1: Goldilocks Habitable Zone (3rd Planet) ── */
    case "earth_goldilocks":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Hot inner, Habitable Green, Cold outer bands */}
          <rect x="34" y="22" width="28" height="40" rx="4" fill="#ef4444" fillOpacity="0.18" />
          <rect x="64" y="22" width="38" height="40" rx="4" fill="#22c55e" fillOpacity="0.24" stroke="#4ade80" strokeWidth="1.2" />
          <rect x="104" y="22" width="32" height="40" rx="4" fill="#3b82f6" fillOpacity="0.18" />
          {/* Sun on left */}
          <circle cx="16" cy="42" r="13" fill="#ffb347" stroke="#fff3c4" strokeWidth="1.1" />
          {/* Mercury, Venus, Earth (pulsing), Mars */}
          <circle cx="42" cy="42" r="2.2" fill="#cbd5e1" />
          <circle cx="54" cy="42" r="3.2" fill="#f5c77e" />
          <circle cx="83" cy="42" r="9.5" fill="none" stroke="#4ade80" strokeWidth="1.2">
            <animate attributeName="r" values="7;11.5;7" dur="2s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.9;0.15;0.9" dur="2s" repeatCount="indefinite" />
          </circle>
          <circle cx="83" cy="42" r="5.5" fill="#38bdf8" stroke="#fff" strokeWidth="1.2" />
          <circle cx="118" cy="42" r="3" fill="#e86a42" />
          <text x="48" y="17" textAnchor="middle" className="fill-orange-200/80 font-mono text-[6.5px]">HOT</text>
          <text x="83" y="17" textAnchor="middle" className="fill-emerald-200 font-mono text-[7px] font-bold">JUST RIGHT</text>
          <text x="120" y="17" textAnchor="middle" className="fill-sky-200/80 font-mono text-[6.5px]">COLD</text>
          <text x="83" y="72" textAnchor="middle" className="fill-white font-mono text-[7px] font-bold">EARTH · #3</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>HABITABLE GOLDILOCKS ZONE</text>
        </svg>
      );

    /* ── EARTH CARD 2: Living Biosphere Pulse ── */
    case "earth_biosphere":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Expanding biosphere life rings */}
          <circle cx="74" cy="42" r="22" fill="none" stroke="#4ade80" strokeWidth="1.4">
            <animate attributeName="r" values="20;33;20" dur="2.6s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.85;0.08;0.85" dur="2.6s" repeatCount="indefinite" />
          </circle>
          <circle cx="74" cy="42" r="19" fill="#1d4ed8" stroke="#7dd3fc" strokeWidth="1.5" />
          {/* Lush green continents */}
          <path d="M62 34 Q70 28 76 35 Q72 44 64 42 Z" fill="#22c55e" fillOpacity="0.9" />
          <path d="M77 44 Q86 40 89 49 Q82 56 75 51 Z" fill="#4ade80" fillOpacity="0.88" />
          {/* Orbiting life-pulse dots */}
          <g>
            <animateTransform attributeName="transform" type="rotate" from="0 74 42" to="360 74 42" dur="6s" repeatCount="indefinite" />
            <circle cx="74" cy="14" r="2.6" fill="#4ade80" />
            <circle cx="102" cy="42" r="2.2" fill="#38bdf8" />
            <circle cx="74" cy="70" r="2.4" fill="#a7f3d0" />
          </g>
          <text x="74" y="85" textAnchor="middle" className={lbl}>ONLY KNOWN LIVING WORLD</text>
        </svg>
      );

    /* ── EARTH CARD 3: 71% Liquid Ocean World ── */
    case "earth_oceans":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Animated rolling ocean waves */}
          <path d="M12 40 Q28 32 44 40 T76 40 T108 40 T136 40 L136 56 L12 56 Z" fill="#0284c7" fillOpacity="0.55" stroke="#7dd3fc" strokeWidth="1.3">
            <animateTransform attributeName="transform" type="translate" values="-6 0;6 0;-6 0" dur="2.8s" repeatCount="indefinite" />
          </path>
          <path d="M12 48 Q30 41 48 48 T84 48 T120 48 T136 48 L136 56 L12 56 Z" fill="#38bdf8" fillOpacity="0.45">
            <animateTransform attributeName="transform" type="translate" values="6 0;-6 0;6 0" dur="2.2s" repeatCount="indefinite" />
          </path>
          {/* 71% Water vs 29% Land bar */}
          <rect x="14" y="61" width="120" height="10" rx="5" fill="#22c55e" fillOpacity="0.65" stroke="rgba(255,255,255,0.25)" strokeWidth="0.9" />
          <rect x="14" y="61" width="85" height="10" rx="5" fill="#38bdf8">
            <animate attributeName="width" values="76;86;76" dur="2.8s" repeatCount="indefinite" />
          </rect>
          <text x="56" y="24" textAnchor="middle" className="fill-sky-200 font-mono text-[8.5px] font-bold">71% OCEAN</text>
          <text x="116" y="24" textAnchor="middle" className="fill-emerald-200 font-mono text-[7.5px]">29% LAND</text>
          <text x="74" y="84" textAnchor="middle" className={lbl}>LIQUID WATER SURFACE</text>
        </svg>
      );

    /* ── EARTH CARD 4: Nitrogen-Oxygen Atmosphere & Ozone Shield ── */
    case "earth_atmosphere":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Curved Earth surface */}
          <path d="M10 74 Q74 48 138 74 L138 78 L10 78 Z" fill="#1d4ed8" fillOpacity="0.7" stroke="#60a5fa" strokeWidth="1.2" />
          {/* Glowing blue atmosphere dome */}
          <path d="M12 58 Q74 26 136 58" fill="none" stroke="#38bdf8" strokeWidth="7" opacity="0.28" strokeLinecap="round" />
          <path d="M12 58 Q74 26 136 58" fill="none" stroke="#7dd3fc" strokeWidth="1.5" strokeDasharray="6 4">
            <animate attributeName="stroke-dashoffset" values="20;0" dur="2.2s" repeatCount="indefinite" />
          </path>
          {/* Incoming meteoroid burning up safely in upper air */}
          <line x1="26" y1="14" x2="54" y2="38" stroke="#fde047" strokeWidth="2" strokeLinecap="round" strokeDasharray="12 24">
            <animate attributeName="stroke-dashoffset" values="36;0" dur="1.7s" repeatCount="indefinite" />
          </line>
          <text x="96" y="22" textAnchor="middle" className="fill-sky-200 font-mono text-[8px] font-bold">78% N₂ · 21% O₂</text>
          <text x="96" y="33" textAnchor="middle" className="fill-cyan-200/80 font-mono text-[6.8px]">OZONE UV SHIELD</text>
          <text x="74" y="86" textAnchor="middle" className={lbl}>BREATHABLE ATMOSPHERE</text>
        </svg>
      );

    /* ── EARTH CARD 6: 365.25-Day Orbit & Steady 23.4° Tilt ── */
    case "earth_orbit_365":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <ellipse cx="74" cy="43" rx="52" ry="20" fill="none" stroke="rgba(147,197,253,0.45)" strokeWidth="1.3" strokeDasharray="4 3" />
          <circle cx="74" cy="43" r="11" fill="#ffb347" stroke="#fff3c4" strokeWidth="1" />
          {/* Orbiting Earth + Moon */}
          <g>
            <animateMotion dur="3.6s" repeatCount="indefinite" path="M 126,43 A 52,20 0 1,1 22,43 A 52,20 0 1,1 126,43" />
            <line x1="-4" y1="-9" x2="4" y2="9" stroke="#fff" strokeWidth="1.2" />
            <circle r="5.5" fill="#38bdf8" stroke="#fff" strokeWidth="1" />
            <circle cx="9" cy="-4" r="2.2" fill="#e2e8f0" />
          </g>
          <text x="74" y="16" textAnchor="middle" className="fill-sky-200 font-mono text-[8px] font-bold">365.25 DAYS · 23.4° TILT</text>
          <text x="74" y="84" textAnchor="middle" className={lbl}>STEADY SOLAR ORBIT</text>
        </svg>
      );

    /* ── MOON CARD 1: 384,000 km Earth-Moon Distance ── */
    case "moon_distance":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Earth */}
          <circle cx="24" cy="43" r="12" fill="#2563eb" stroke="#7dd3fc" strokeWidth="1.3" />
          <text x="24" y="69" textAnchor="middle" className={lbl}>EARTH</text>
          {/* Moon */}
          <circle cx="126" cy="43" r="7" fill="#cbd5e1" stroke="#fff" strokeWidth="1.1" />
          <circle cx="124" cy="41" r="1.4" fill="rgba(0,0,0,0.28)" />
          <text x="126" y="69" textAnchor="middle" className={lbl}>MOON</text>
          {/* Laser/light bounce pulse across 384,000 km */}
          <line x1="39" y1="43" x2="116" y2="43" stroke="rgba(255,255,255,0.35)" strokeWidth="1.2" strokeDasharray="3 3" />
          <circle cx="40" cy="43" r="3" fill="#7dd3fc">
            <animate attributeName="cx" values="40;115;40" dur="2.2s" repeatCount="indefinite" />
          </circle>
          <text x="75" y="23" textAnchor="middle" className="fill-slate-100 font-mono text-[8px] font-bold">384,000 km</text>
          <text x="75" y="34" textAnchor="middle" className="fill-sky-200/80 font-mono text-[6.8px]">1.28 LIGHT-SECONDS</text>
          <text x="74" y="84" textAnchor="middle" className={lbl}>EARTH'S NATURAL SATELLITE</text>
        </svg>
      );

    /* ── MOON CARD 2: Tidally Locked 1:1 Synchronous Orbit ── */
    case "moon_tidal_lock":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <circle cx="74" cy="42" r="26" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="1.2" strokeDasharray="3 3" />
          <circle cx="74" cy="42" r="10" fill="#2563eb" stroke="#7dd3fc" strokeWidth="1.3" />
          {/* Orbiting Moon with bright NEAR FACE continuously locked toward Earth */}
          <g>
            <animateTransform attributeName="transform" type="rotate" from="0 74 42" to="360 74 42" dur="4.4s" repeatCount="indefinite" />
            <line x1="84" y1="42" x2="94" y2="42" stroke="#fde047" strokeWidth="1.2" strokeDasharray="2 2" />
            <circle cx="100" cy="42" r="6.5" fill="#94a3b8" stroke="#e2e8f0" strokeWidth="1" />
            {/* Highlighted near-side arc always facing Earth */}
            <path d="M100 35.5 A6.5 6.5 0 0 0 100 48.5" fill="none" stroke="#fde047" strokeWidth="2.4" strokeLinecap="round" />
          </g>
          <text x="74" y="84" textAnchor="middle" className={lbl}>SAME FACE ALWAYS POINTS IN</text>
        </svg>
      );

    /* ── MOON CARD 4: Axial Tilt Stabilizer (23.4° Gyroscope) ── */
    case "moon_tilt_lock":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Vertical 0° guide */}
          <line x1="54" y1="12" x2="54" y2="70" stroke="rgba(255,255,255,0.22)" strokeWidth="1" strokeDasharray="3 3" />
          {/* Earth + steady 23.4° spin axis */}
          <circle cx="54" cy="43" r="15" fill="#2563eb" fillOpacity="0.65" stroke="#7dd3fc" strokeWidth="1.3" />
          <line x1="43" y1="18" x2="65" y2="68" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
          <text x="70" y="21" className="fill-sky-200 font-mono text-[8px] font-bold">23.4° LOCK</text>
          {/* Gravitational stabilizer lines from Moon */}
          <line x1="72" y1="43" x2="112" y2="43" stroke="#93c5fd" strokeWidth="1.3" strokeDasharray="4 3">
            <animate attributeName="stroke-dashoffset" values="14;0" dur="1.4s" repeatCount="indefinite" />
          </line>
          <circle cx="122" cy="43" r="8" fill="#cbd5e1" stroke="#fff" strokeWidth="1.1">
            <animate attributeName="r" values="7.5;8.5;7.5" dur="2.2s" repeatCount="indefinite" />
          </circle>
          <text x="122" y="61" textAnchor="middle" className={lbl}>MOON</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>STABILIZES EARTH'S SEASONS</text>
        </svg>
      );

    /* ── MOON CARD 5: Apollo Legacy (1969–1972 · Maria & Highlands) ── */
    case "moon_apollo":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Bright lunar highlands on left + dark volcanic maria plain on right */}
          <path d="M10 68 L28 48 L44 58 L62 45 L80 62 L138 62 L138 74 L10 74 Z" fill="#94a3b8" fillOpacity="0.45" stroke="#e2e8f0" strokeWidth="1.2" />
          <rect x="76" y="62" width="62" height="12" fill="#334155" fillOpacity="0.72" />
          <text x="40" y="38" textAnchor="middle" className="fill-slate-200 font-mono text-[6.8px]">HIGHLANDS</text>
          <text x="116" y="70" textAnchor="middle" className="fill-slate-300 font-mono text-[6.5px]">MARIA</text>
          {/* Apollo Lunar Module silhouette & pulsing beacon */}
          <circle cx="102" cy="47" r="10" fill="none" stroke="#fde047" strokeWidth="1.1">
            <animate attributeName="r" values="6;15;6" dur="2.2s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.9;0.1;0.9" dur="2.2s" repeatCount="indefinite" />
          </circle>
          <polygon points="96,52 108,52 105,44 99,44" fill="#fde047" stroke="#fff" strokeWidth="1" />
          <line x1="97" y1="52" x2="93" y2="61" stroke="#e2e8f0" strokeWidth="1.3" />
          <line x1="107" y1="52" x2="111" y2="61" stroke="#e2e8f0" strokeWidth="1.3" />
          <text x="102" y="21" textAnchor="middle" className="fill-amber-200 font-mono text-[7.5px] font-bold">APOLLO 11–17</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>12 ASTRONAUTS · 1969–1972</text>
        </svg>
      );

    /* ── MARS CARD 1: Iron-Oxide Rust Dust & Basaltic Plains ── */
    case "mars_rust_dust":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Dark basaltic plains horizon */}
          <path d="M10 66 Q48 54 88 60 T138 58 L138 74 L10 74 Z" fill="#9a3412" fillOpacity="0.65" stroke="#fb923c" strokeWidth="1.2" />
          {/* Drifting iron-oxide dust streams */}
          <path d="M14 34 Q52 24 94 34 T136 30" fill="none" stroke="#fdba74" strokeWidth="1.8" strokeDasharray="14 10" strokeLinecap="round">
            <animate attributeName="stroke-dashoffset" values="24;0" dur="1.5s" repeatCount="indefinite" />
          </path>
          <path d="M10 47 Q56 38 100 47 T138 44" fill="none" stroke="#e86a42" strokeWidth="2.2" strokeDasharray="18 12" strokeLinecap="round">
            <animate attributeName="stroke-dashoffset" values="30;0" dur="1.2s" repeatCount="indefinite" />
          </path>
          <circle cx="48" cy="24" r="2.2" fill="#fed7aa">
            <animate attributeName="cx" values="22;126" dur="2.4s" repeatCount="indefinite" />
          </circle>
          <text x="74" y="16" textAnchor="middle" className="fill-orange-200 font-mono text-[8px] font-bold">Fe₂O₃ IRON OXIDE</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>RUST DUST OVER BASALT</text>
        </svg>
      );

    /* ── MARS CARD 3: Valles Marineris 4,000 km Canyon ── */
    case "mars_canyon":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Deep rift cutaway */}
          <path d="M10 38 L34 38 L48 64 L100 64 L114 38 L138 38 L138 74 L10 74 Z" fill="#9a3412" fillOpacity="0.6" stroke="#f08c5c" strokeWidth="1.3" />
          {/* Pulsing canyon span caliper */}
          <line x1="16" y1="24" x2="132" y2="24" stroke="#fed7aa" strokeWidth="1.4" strokeDasharray="5 3">
            <animate attributeName="stroke-dashoffset" values="16;0" dur="1.6s" repeatCount="indefinite" />
          </line>
          <line x1="16" y1="20" x2="16" y2="28" stroke="#fed7aa" strokeWidth="1.3" />
          <line x1="132" y1="20" x2="132" y2="28" stroke="#fed7aa" strokeWidth="1.3" />
          <text x="74" y="16" textAnchor="middle" className="fill-orange-200 font-mono text-[8px] font-bold">4,000 km · 7 km DEEP</text>
          {/* Tiny Grand Canyon comparison bar */}
          <rect x="65" y="54" width="18" height="4" rx="2" fill="#7dd3fc" />
          <text x="74" y="49" textAnchor="middle" className="fill-sky-200 font-mono text-[6.4px]">GRAND CANYON (446km)</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>CONTINENT-WIDE RIFT</text>
        </svg>
      );

    /* ── MARS CARD 4: Ancient Dry Riverbeds & Polar Ice Caps ── */
    case "mars_riverbeds":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Polar ice cap dome at top */}
          <path d="M44 16 Q74 8 104 16 Q74 26 44 16 Z" fill="#e0f2fe" fillOpacity="0.82" stroke="#fff" strokeWidth="1" />
          <text x="74" y="17.5" textAnchor="middle" className="fill-slate-900 font-mono text-[6.5px] font-bold">POLAR ICE</text>
          {/* Winding ancient carved river delta */}
          <path d="M74 24 C66 36, 92 42, 72 52 C52 60, 42 66, 26 70" fill="none" stroke="#c2410c" strokeWidth="5" strokeLinecap="round" opacity="0.55" />
          <path d="M74 24 C66 36, 92 42, 72 52 C88 60, 104 65, 122 70" fill="none" stroke="#c2410c" strokeWidth="4.5" strokeLinecap="round" opacity="0.5" />
          {/* Ghost ancient water flow pulse */}
          <path d="M74 24 C66 36, 92 42, 72 52 C52 60, 42 66, 26 70" fill="none" stroke="#38bdf8" strokeWidth="1.8" strokeDasharray="8 6" strokeLinecap="round">
            <animate attributeName="stroke-dashoffset" values="28;0" dur="1.7s" repeatCount="indefinite" />
          </path>
          <path d="M74 24 C66 36, 92 42, 72 52 C88 60, 104 65, 122 70" fill="none" stroke="#7dd3fc" strokeWidth="1.6" strokeDasharray="8 6" strokeLinecap="round">
            <animate attributeName="stroke-dashoffset" values="28;0" dur="1.7s" begin="0.3s" repeatCount="indefinite" />
          </path>
          <text x="74" y="85" textAnchor="middle" className={lbl}>DRY DELTAS & ICE CAPS</text>
        </svg>
      );

    /* ── MARS CARD 5: 3.8B Yrs Ago Wet Past vs Arid Today ── */
    case "mars_ancient_past":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Wet ancient Mars half (left) */}
          <path d="M74 16 A26 26 0 0 0 74 68 Z" fill="#1d4ed8" fillOpacity="0.68" stroke="#7dd3fc" strokeWidth="1.3" />
          {/* Dry rusty Mars half (right) */}
          <path d="M74 16 A26 26 0 0 1 74 68 Z" fill="#c2410c" fillOpacity="0.72" stroke="#fdba74" strokeWidth="1.3" />
          {/* Animated timeline divider */}
          <line x1="74" y1="12" x2="74" y2="72" stroke="#fff" strokeWidth="1.5" strokeDasharray="3 2">
            <animate attributeName="opacity" values="0.45;1;0.45" dur="1.8s" repeatCount="indefinite" />
          </line>
          <text x="28" y="39" textAnchor="middle" className="fill-sky-200 font-mono text-[7.2px] font-bold">3.8B YR</text>
          <text x="28" y="49" textAnchor="middle" className="fill-sky-200/80 font-mono text-[6.8px]">OCEANS</text>
          <text x="120" y="39" textAnchor="middle" className="fill-orange-200 font-mono text-[7.2px] font-bold">TODAY</text>
          <text x="120" y="49" textAnchor="middle" className="fill-orange-200/80 font-mono text-[6.8px]">DESERT</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>WARMER, WETTER PAST</text>
        </svg>
      );

    /* ── JUPITER CARD 1: 11× Earth Diameter Scale ── */
    case "jupiter_size":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Colossal banded Jupiter disc */}
          <circle cx="74" cy="42" r="30" fill={accent} fillOpacity="0.34" stroke={accent} strokeWidth="1.5" />
          <line x1="48" y1="30" x2="100" y2="30" stroke="#e06d53" strokeWidth="2.5" opacity="0.45" />
          <line x1="46" y1="54" x2="102" y2="54" stroke="#f5c284" strokeWidth="2.5" opacity="0.45" />
          {/* Row of 11 tiny Earth dots spanning Jupiter's diameter */}
          {Array.from({ length: 11 }).map((_, i) => (
            <circle key={i} cx={47 + i * 5.4} cy="42" r="2.2" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="0.6">
              <animate attributeName="opacity" values="0.45;1;0.45" dur="2.2s" begin={`${(i * 0.14).toFixed(2)}s`} repeatCount="indefinite" />
            </circle>
          ))}
          <text x="74" y="21" textAnchor="middle" className="fill-amber-100 font-mono text-[7.5px] font-bold">11 EARTHS WIDE</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>1,300 EARTHS FIT INSIDE</text>
        </svg>
      );

    /* ── JUPITER CARD 2: 2.5× Mass Balance vs All 7 Other Planets ── */
    case "jupiter_mass":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Fulcrum triangle */}
          <polygon points="74,56 66,70 82,70" fill="rgba(255,255,255,0.22)" stroke="rgba(255,255,255,0.5)" strokeWidth="1" />
          {/* Tilting balance beam heavily weighted to Jupiter */}
          <g>
            <animateTransform attributeName="transform" type="rotate" values="-11 74 56;-15 74 56;-11 74 56" dur="2.6s" repeatCount="indefinite" />
            <line x1="20" y1="56" x2="128" y2="56" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
            {/* Heavy Jupiter left */}
            <circle cx="32" cy="40" r="14" fill={accent} fillOpacity="0.88" stroke="#fef3c7" strokeWidth="1.2" />
            <text x="32" y="42.5" textAnchor="middle" className="fill-black/90 font-mono text-[7px] font-bold">JUPITER</text>
            {/* All 7 other planets right */}
            <circle cx="106" cy="49" r="5" fill="#e8d29c" />
            <circle cx="116" cy="50" r="3.4" fill="#60a5fa" />
            <circle cx="123" cy="51" r="2.8" fill="#7ee8fa" />
            <circle cx="98" cy="52" r="2" fill="#38bdf8" />
            <text x="112" y="39" textAnchor="middle" className="fill-sky-200 font-mono text-[6.8px]">OTHER 7</text>
          </g>
          <text x="74" y="15" textAnchor="middle" className="fill-amber-200 font-mono text-[8px] font-bold">2.5× ALL PLANETS COMBINED</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>PLANETARY MASS KING</text>
        </svg>
      );

    /* ── JUPITER CARD 3: Rapid 10-Hour Spin & Equatorial Bulge ── */
    case "jupiter_spin":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <line x1="74" y1="12" x2="74" y2="72" stroke="rgba(255,255,255,0.35)" strokeWidth="1.1" strokeDasharray="3 3" />
          {/* Slightly oblate spinning Jupiter */}
          <ellipse cx="74" cy="42" rx="28" ry="23" fill={accent} fillOpacity="0.4" stroke={accent} strokeWidth="1.5" />
          {/* High-speed rotation belt dashes */}
          <ellipse cx="74" cy="42" rx="40" ry="11" fill="none" stroke="#fde047" strokeWidth="1.8" strokeDasharray="16 10">
            <animate attributeName="stroke-dashoffset" values="52;0" dur="0.9s" repeatCount="indefinite" />
          </ellipse>
          <text x="74" y="45" textAnchor="middle" className="fill-white font-mono text-[9px] font-bold">10 HR</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>FASTEST SPIN · 45,000 km/h</text>
        </svg>
      );

    /* ── JUPITER CARD 6: Liquid Metallic Hydrogen Dynamo ── */
    case "jupiter_metallic_h":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Outer magnetic dynamo loops */}
          <ellipse cx="74" cy="43" rx="54" ry="26" fill="none" stroke="#38bdf8" strokeWidth="1.3" strokeDasharray="6 4">
            <animate attributeName="stroke-dashoffset" values="20;0" dur="1.5s" repeatCount="indefinite" />
          </ellipse>
          <ellipse cx="74" cy="43" rx="42" ry="20" fill="none" stroke="#7dd3fc" strokeWidth="1.1" opacity="0.65" />
          {/* Jupiter gas outer shell */}
          <circle cx="74" cy="43" r="24" fill="#d97706" fillOpacity="0.45" stroke="#fbbf24" strokeWidth="1.2" />
          {/* Glowing electric-cyan Liquid Metallic Hydrogen interior */}
          <circle cx="74" cy="43" r="16" fill="#0ea5e9" fillOpacity="0.72" stroke="#e0f2fe" strokeWidth="1.4">
            <animate attributeName="r" values="14.5;17;14.5" dur="1.8s" repeatCount="indefinite" />
          </circle>
          <text x="74" y="45.5" textAnchor="middle" className="fill-white font-mono text-[8px] font-bold">H₂ METAL</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>STRONGEST PLANETARY FIELD</text>
        </svg>
      );

    /* ── SATURN CARD 2: Razor-Thin Edge-On Ring Plane (~20 m) ── */
    case "saturn_razor_thin":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Saturn globe seen edge-on */}
          <circle cx="74" cy="43" r="17" fill={accent} fillOpacity="0.72" stroke="#fef3c7" strokeWidth="1.2" />
          {/* Razor-thin glowing hairline ring */}
          <line x1="10" y1="43" x2="138" y2="43" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="10" y1="43" x2="138" y2="43" stroke={accent} strokeWidth="5" opacity="0.22">
            <animate attributeName="opacity" values="0.14;0.38;0.14" dur="1.8s" repeatCount="indefinite" />
          </line>
          {/* Thickness zoom callout on right */}
          <circle cx="114" cy="43" r="10" fill="none" stroke="#fde047" strokeWidth="1.2" strokeDasharray="3 2" />
          <text x="114" y="25" textAnchor="middle" className="fill-amber-200 font-mono text-[7.5px] font-bold">~20 m THICK</text>
          <text x="74" y="70" textAnchor="middle" className="fill-white/70 font-mono text-[7px]">280,000 km ACROSS</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>RAZOR-THIN RING PLANE</text>
        </svg>
      );

    /* ── SATURN CARD 3: Billions of Crystalline Water-Ice Particles ── */
    case "saturn_ice_particles":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <line x1="10" y1="28" x2="138" y2="28" stroke="rgba(186,230,253,0.22)" strokeWidth="1" />
          <line x1="10" y1="46" x2="138" y2="46" stroke="rgba(186,230,253,0.28)" strokeWidth="1" />
          <line x1="10" y1="64" x2="138" y2="64" stroke="rgba(186,230,253,0.22)" strokeWidth="1" />
          {/* Orbiting glittering ice crystal lanes */}
          <g>
            <animateTransform attributeName="transform" type="translate" values="-28 0;128 0" dur="2.6s" repeatCount="indefinite" />
            <polygon points="24,22 29,25 29,31 24,34 19,31 19,25" fill="#e0f2fe" stroke="#7dd3fc" strokeWidth="1" />
            <circle cx="52" cy="28" r="2.2" fill="#fff" />
          </g>
          <g>
            <animateTransform attributeName="transform" type="translate" values="-20 0;136 0" dur="2.1s" repeatCount="indefinite" />
            <polygon points="18,39 24,42.5 24,49.5 18,53 12,49.5 12,42.5" fill="#bae6fd" stroke="#fff" strokeWidth="1.2" />
            <circle cx="44" cy="46" r="2.8" fill="#e0f2fe" />
          </g>
          <g>
            <animateTransform attributeName="transform" type="translate" values="-36 0;120 0" dur="3s" repeatCount="indefinite" />
            <polygon points="32,59 36,61.5 36,66.5 32,69 28,66.5 28,61.5" fill="#7dd3fc" stroke="#fff" strokeWidth="1" />
            <circle cx="60" cy="64" r="2" fill="#fff" />
          </g>
          <text x="74" y="15" textAnchor="middle" className="fill-sky-200 font-mono text-[7.5px] font-bold">99% CRYSTALLINE H₂O ICE</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>BILLIONS OF ICE SHARDS</text>
        </svg>
      );

    /* ── SATURN CARD 4: 0.69 g/cm³ — Lighter Than Water ── */
    case "saturn_float_water":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Bobbing ringed Saturn floating on water */}
          <g>
            <animateTransform attributeName="transform" type="translate" values="0 -2.5;0 2.5;0 -2.5" dur="2.4s" repeatCount="indefinite" />
            <ellipse cx="74" cy="42" rx="34" ry="8" transform="rotate(-8 74 42)" fill="none" stroke={accent} strokeWidth="2.8" opacity="0.85" />
            <circle cx="74" cy="42" r="14" fill={accent} fillOpacity="0.9" stroke="#fef3c7" strokeWidth="1.1" />
          </g>
          {/* Animated ocean water level */}
          <path d="M10 50 Q28 45 46 50 T82 50 T118 50 T138 50 L138 72 L10 72 Z" fill="#0284c7" fillOpacity="0.58" stroke="#7dd3fc" strokeWidth="1.3">
            <animateTransform attributeName="transform" type="translate" values="-4 0;4 0;-4 0" dur="2.4s" repeatCount="indefinite" />
          </path>
          <text x="74" y="16" textAnchor="middle" className="fill-amber-200 font-mono text-[7.5px] font-bold">SATURN 0.69 &lt; WATER 1.00</text>
          <text x="74" y="65" textAnchor="middle" className="fill-sky-100 font-mono text-[7px] font-bold">LIQUID WATER</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>LOWEST PLANETARY DENSITY</text>
        </svg>
      );

    /* ── SATURN CARD 5: Six-Sided North Pole Hexagonal Jet Stream ── */
    case "saturn_hexagon":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Outer atmospheric swirl */}
          <circle cx="74" cy="43" r="30" fill="#1e3a8a" fillOpacity="0.32" stroke="rgba(147,197,253,0.35)" strokeWidth="1" />
          {/* Rotating 6-sided hexagonal jet stream */}
          <g>
            <animateTransform attributeName="transform" type="rotate" from="0 74 43" to="360 74 43" dur="10s" repeatCount="indefinite" />
            <polygon points="74,17 97,30 97,56 74,69 51,56 51,30" fill="#38bdf8" fillOpacity="0.22" stroke="#93c5fd" strokeWidth="2.4" strokeLinejoin="round" />
            <polygon points="74,23 91,33 91,53 74,63 57,53 57,33" fill="none" stroke="#fde68a" strokeWidth="1.3" strokeDasharray="6 4" strokeLinejoin="round" />
          </g>
          {/* Central polar vortex eye */}
          <circle cx="74" cy="43" r="6.5" fill="#fde68a" fillOpacity="0.82" stroke="#fff" strokeWidth="1.1">
            <animate attributeName="r" values="5.8;7.2;5.8" dur="1.9s" repeatCount="indefinite" />
          </circle>
          <text x="74" y="85" textAnchor="middle" className={lbl}>6-SIDED POLAR JET · 29,000 km</text>
        </svg>
      );

    /* ── URANUS CARD 1: Methane Spectral Filtering (Pale Cyan) ── */
    case "uranus_methane":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Pale cyan Uranus haze */}
          <circle cx="96" cy="44" r="24" fill="#22d3ee" fillOpacity="0.34" stroke="#a5f3fc" strokeWidth="1.5" />
          <text x="96" y="46.5" textAnchor="middle" className="fill-cyan-100 font-mono text-[8px] font-bold">CH₄ HAZE</text>
          {/* Incoming white/red sunlight ray */}
          <line x1="12" y1="26" x2="72" y2="38" stroke="#fef08a" strokeWidth="2" strokeDasharray="5 3">
            <animate attributeName="stroke-dashoffset" values="16;0" dur="1.3s" repeatCount="indefinite" />
          </line>
          <text x="38" y="21" textAnchor="middle" className="fill-amber-200 font-mono text-[6.8px]">SUNLIGHT</text>
          {/* Red absorbed inside */}
          <line x1="72" y1="38" x2="86" y2="41" stroke="#f87171" strokeWidth="1.8" opacity="0.7" />
          {/* Bright cyan reflected out */}
          <line x1="72" y1="38" x2="18" y2="60" stroke="#67e8f9" strokeWidth="2.2" strokeDasharray="6 3">
            <animate attributeName="stroke-dashoffset" values="18;0" dur="1.2s" repeatCount="indefinite" />
          </line>
          <text x="38" y="69" textAnchor="middle" className="fill-cyan-200 font-mono text-[7px] font-bold">CYAN REFLECTED</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>METHANE ABSORBS RED LIGHT</text>
        </svg>
      );

    /* ── URANUS CARD 3: 84-Year Outer Orbit (19.2 AU) ── */
    case "uranus_orbit_84":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <ellipse cx="74" cy="43" rx="54" ry="20" fill="none" stroke="rgba(126,232,250,0.5)" strokeWidth="1.4" strokeDasharray="4 3" />
          <circle cx="74" cy="43" r="6" fill="#ffb347" stroke="#fff3c4" strokeWidth="1" />
          <g>
            <animateMotion dur="4.2s" repeatCount="indefinite" path="M 128,43 A 54,20 0 1,1 20,43 A 54,20 0 1,1 128,43" />
            <circle r="5.5" fill="#7ee8fa" stroke="#fff" strokeWidth="1.1" />
            <ellipse rx="2" ry="9" fill="none" stroke="#a5f3fc" strokeWidth="1" />
          </g>
          <text x="74" y="16" textAnchor="middle" className="fill-cyan-200 font-mono text-[8px] font-bold">84 EARTH YEARS · 19.2 AU</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>2.9 BILLION km FROM SOL</text>
        </svg>
      );

    /* ── URANUS CARD 4: 42-Year Continuous Polar Day & Night ── */
    case "uranus_seasons":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Incoming sun rays from left */}
          <line x1="10" y1="30" x2="40" y2="30" stroke="#fde047" strokeWidth="1.5" strokeDasharray="5 3">
            <animate attributeName="stroke-dashoffset" values="16;0" dur="1.2s" repeatCount="indefinite" />
          </line>
          <line x1="10" y1="43" x2="40" y2="43" stroke="#fde047" strokeWidth="1.5" strokeDasharray="5 3">
            <animate attributeName="stroke-dashoffset" values="16;0" dur="1.2s" repeatCount="indefinite" />
          </line>
          <line x1="10" y1="56" x2="40" y2="56" stroke="#fde047" strokeWidth="1.5" strokeDasharray="5 3">
            <animate attributeName="stroke-dashoffset" values="16;0" dur="1.2s" repeatCount="indefinite" />
          </line>
          {/* Sideways Uranus: sunlit pole left, dark pole right */}
          <path d="M76 19 A24 24 0 0 0 76 67 Z" fill="#67e8f9" fillOpacity="0.72" stroke="#fde68a" strokeWidth="1.3" />
          <path d="M76 19 A24 24 0 0 1 76 67 Z" fill="#0f172a" fillOpacity="0.82" stroke="#38bdf8" strokeWidth="1.3" />
          {/* Horizontal 98° pole axis */}
          <line x1="44" y1="43" x2="108" y2="43" stroke="#fff" strokeWidth="1.4" strokeDasharray="3 2" />
          <text x="26" y="18" textAnchor="middle" className="fill-amber-200 font-mono text-[7.2px] font-bold">42 YR SUN</text>
          <text x="122" y="18" textAnchor="middle" className="fill-sky-300 font-mono text-[7.2px] font-bold">42 YR DARK</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>EXTREME POLAR SEASONS</text>
        </svg>
      );

    /* ── URANUS CARD 5: Faint Dark Vertical Rings & 28 Moons ── */
    case "uranus_rings_moons":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Vertical dark concentric rings */}
          <ellipse cx="74" cy="43" rx="10" ry="30" fill="none" stroke="rgba(203,213,225,0.45)" strokeWidth="1.2" />
          <ellipse cx="74" cy="43" rx="15" ry="33" fill="none" stroke="rgba(148,163,184,0.38)" strokeWidth="1" strokeDasharray="4 3" />
          <circle cx="74" cy="43" r="14" fill="#67e8f9" fillOpacity="0.72" stroke="#cffafe" strokeWidth="1.2" />
          {/* Orbiting icy moons around vertical plane */}
          <g>
            <animateMotion dur="3s" repeatCount="indefinite" path="M 89,43 A 15,33 0 1,1 59,43 A 15,33 0 1,1 89,43" />
            <circle r="2.8" fill="#fff" />
          </g>
          <g>
            <animateMotion dur="4.4s" repeatCount="indefinite" path="M 54,43 A 20,30 0 1,0 94,43 A 20,30 0 1,0 54,43" />
            <circle r="2.4" fill="#a5f3fc" />
          </g>
          <text x="24" y="39" textAnchor="middle" className="fill-slate-200 font-mono text-[7px] font-bold">13 DARK</text>
          <text x="24" y="49" textAnchor="middle" className="fill-slate-300/80 font-mono text-[7px]">RINGS</text>
          <text x="124" y="39" textAnchor="middle" className="fill-cyan-200 font-mono text-[7.2px] font-bold">28 ICY</text>
          <text x="124" y="49" textAnchor="middle" className="fill-cyan-200/80 font-mono text-[7px]">MOONS</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>VERTICAL RING SYSTEM</text>
        </svg>
      );

    /* ── NEPTUNE CARD 1: 4.5B km · 30 AU Outermost Major Planet ── */
    case "neptune_distance":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Tiny distant Sun on far left */}
          <circle cx="14" cy="43" r="6" fill="#ffb347" />
          {/* Earth reference tick at 1 AU */}
          <circle cx="26" cy="43" r="2.3" fill="#38bdf8" />
          <text x="26" y="57" textAnchor="middle" className="fill-sky-300/75 font-mono text-[6.5px]">1 AU</text>
          {/* Vast 30 AU span */}
          <line x1="32" y1="43" x2="112" y2="43" stroke="#60a5fa" strokeWidth="1.3" strokeDasharray="4 3">
            <animate attributeName="stroke-dashoffset" values="14;0" dur="1.5s" repeatCount="indefinite" />
          </line>
          {/* Deep azure Neptune */}
          <circle cx="126" cy="43" r="11" fill="#2563eb" stroke="#93c5fd" strokeWidth="1.4">
            <animate attributeName="r" values="10.5;11.8;10.5" dur="2.2s" repeatCount="indefinite" />
          </circle>
          <text x="74" y="22" textAnchor="middle" className="fill-blue-200 font-mono text-[8px] font-bold">4.5 BILLION km · 30 AU</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>OUTERMOST MAJOR PLANET</text>
        </svg>
      );

    /* ── NEPTUNE CARD 2: Internal Planetary Heat Engine (2.6×) ── */
    case "neptune_internal_heat":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Deep azure outer shell */}
          <circle cx="74" cy="43" r="28" fill="#1d4ed8" fillOpacity="0.62" stroke="#60a5fa" strokeWidth="1.4" />
          {/* Pulsing warm internal core */}
          <circle cx="74" cy="43" r="11" fill="#fb923c" fillOpacity="0.82" stroke="#fef08a" strokeWidth="1.3">
            <animate attributeName="r" values="9.5;12;9.5" dur="1.8s" repeatCount="indefinite" />
          </circle>
          {/* Expanding outward heat wave */}
          <circle cx="74" cy="43" r="12" fill="none" stroke="#fdba74" strokeWidth="1.4">
            <animate attributeName="r" values="11;27" dur="2s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.9;0" dur="2s" repeatCount="indefinite" />
          </circle>
          <text x="74" y="45.5" textAnchor="middle" className="fill-white font-mono text-[7.5px] font-bold">HEAT</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>RADIATES 2.6× SOLAR INPUT</text>
        </svg>
      );

    /* ── NEPTUNE CARD 4: 165-Year Orbit (1846 → 2011) ── */
    case "neptune_orbit_165":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <ellipse cx="74" cy="43" rx="54" ry="20" fill="none" stroke="rgba(129,140,248,0.55)" strokeWidth="1.4" strokeDasharray="4 3" />
          <circle cx="74" cy="43" r="6" fill="#ffb347" />
          {/* Discovery milestone tick */}
          <line x1="128" y1="36" x2="128" y2="50" stroke="#fde047" strokeWidth="1.4" />
          <text x="128" y="31" textAnchor="middle" className="fill-amber-200 font-mono text-[6.5px] font-bold">1846 / 2011</text>
          <g>
            <animateMotion dur="4.8s" repeatCount="indefinite" path="M 128,43 A 54,20 0 1,1 20,43 A 54,20 0 1,1 128,43" />
            <circle r="5.5" fill="#3b82f6" stroke="#bfdbfe" strokeWidth="1.2" />
          </g>
          <text x="74" y="16" textAnchor="middle" className="fill-indigo-200 font-mono text-[8px] font-bold">165 EARTH YEARS / LAP</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>LONGEST MAJOR ORBIT</text>
        </svg>
      );

    /* ── NEPTUNE CARD 5: Retrograde Moon Triton ── */
    case "neptune_triton":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Neptune spinning counter-clockwise */}
          <circle cx="74" cy="43" r="14" fill="#2563eb" stroke="#93c5fd" strokeWidth="1.4" />
          <circle cx="74" cy="43" r="9" fill="none" stroke="#bfdbfe" strokeWidth="1.2" strokeDasharray="12 8">
            <animateTransform attributeName="transform" type="rotate" from="360 74 43" to="0 74 43" dur="2.8s" repeatCount="indefinite" />
          </circle>
          {/* Triton's retrograde (clockwise) orbit */}
          <ellipse cx="74" cy="43" rx="46" ry="20" fill="none" stroke="rgba(147,197,253,0.48)" strokeWidth="1.3" strokeDasharray="4 3" />
          <g>
            <animateMotion dur="3.2s" repeatCount="indefinite" path="M 120,43 A 46,20 0 1,0 28,43 A 46,20 0 1,0 120,43" />
            <circle r="4.5" fill="#e2e8f0" stroke="#93c5fd" strokeWidth="1.1" />
          </g>
          <text x="74" y="15" textAnchor="middle" className="fill-sky-200 font-mono text-[7.5px] font-bold">NEPTUNE ↺ · TRITON ↻</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>BACKWARD RETROGRADE MOON</text>
        </svg>
      );

    /* ── MOON/PROBE: Active Volcano / Cryo-Geyser Plume ── */
    case "moon_volcano":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Curved moon surface + volcanic cone */}
          <path d="M10 72 Q74 56 138 72 L138 78 L10 78 Z" fill={accent} fillOpacity="0.32" stroke={accent} strokeWidth="1.3" />
          <polygon points="56,64 70,46 78,46 92,64" fill={accent} fillOpacity="0.55" stroke="#fff3c4" strokeWidth="1.2" />
          {/* Rising umbrella eruption plume */}
          <path d="M74 46 L74 18" stroke="#fff" strokeWidth="2.4" strokeDasharray="5 4" strokeLinecap="round">
            <animate attributeName="stroke-dashoffset" values="18;0" dur="0.9s" repeatCount="indefinite" />
          </path>
          <path d="M74 20 Q46 14 34 38" fill="none" stroke={accent} strokeWidth="1.8" strokeDasharray="6 4">
            <animate attributeName="stroke-dashoffset" values="20;0" dur="1.3s" repeatCount="indefinite" />
          </path>
          <path d="M74 20 Q102 14 114 38" fill="none" stroke={accent} strokeWidth="1.8" strokeDasharray="6 4">
            <animate attributeName="stroke-dashoffset" values="20;0" dur="1.3s" repeatCount="indefinite" />
          </path>
          <text x="74" y="86" textAnchor="middle" className={lbl}>ACTIVE SPACE PLUME</text>
        </svg>
      );

    /* ── MOON: Fractured Ice Crust Over Global Subsurface Ocean ── */
    case "moon_subsurface_ocean":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Fractured icy shell top */}
          <rect x="12" y="18" width="124" height="14" rx="4" fill="#e0f2fe" fillOpacity="0.65" stroke="#fff" strokeWidth="1.1" />
          <path d="M44 18 L50 26 L46 32 M94 18 L89 25 L96 32" stroke="#38bdf8" strokeWidth="1.1" fill="none" />
          <text x="74" y="27.5" textAnchor="middle" className="fill-slate-900 font-mono text-[6.8px] font-bold">ICE CRUST</text>
          {/* Deep salty subsurface ocean */}
          <rect x="12" y="34" width="124" height="24" rx="3" fill="#0284c7" fillOpacity="0.62" stroke="#38bdf8" strokeWidth="1" />
          <path d="M16 46 Q42 40 68 46 T120 46 T134 46" fill="none" stroke="#bae6fd" strokeWidth="1.5">
            <animateTransform attributeName="transform" type="translate" values="-5 0;5 0;-5 0" dur="2.4s" repeatCount="indefinite" />
          </path>
          <text x="74" y="51" textAnchor="middle" className="fill-sky-100 font-mono text-[7px] font-bold">SALTY OCEAN</text>
          {/* Warm tidal rocky core */}
          <rect x="12" y="60" width="124" height="12" rx="3" fill="#9a3412" fillOpacity="0.65" stroke="#fb923c" strokeWidth="1" />
          <text x="74" y="68.5" textAnchor="middle" className="fill-orange-200 font-mono text-[6.5px] font-bold">WARM TIDAL CORE</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>HIDDEN GLOBAL OCEAN</text>
        </svg>
      );

    /* ── MOON: Mutual Binary Barycenter Orbit (Pluto–Charon) ── */
    case "moon_binary_orbit":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <circle cx="74" cy="42" r="24" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="1.2" strokeDasharray="3 3" />
          {/* Shared barycenter cross in empty space */}
          <line x1="70" y1="42" x2="78" y2="42" stroke="#fde047" strokeWidth="1.4" />
          <line x1="74" y1="38" x2="74" y2="46" stroke="#fde047" strokeWidth="1.4" />
          {/* Orbiting binary pair */}
          <g>
            <animateTransform attributeName="transform" type="rotate" from="0 74 42" to="360 74 42" dur="4.2s" repeatCount="indefinite" />
            <line x1="56" y1="42" x2="98" y2="42" stroke="rgba(255,255,255,0.35)" strokeWidth="1" strokeDasharray="2 2" />
            <circle cx="56" cy="42" r="8.5" fill="#d6b89c" stroke="#fff" strokeWidth="1.1" />
            <circle cx="98" cy="42" r="5" fill={accent} stroke="#fff" strokeWidth="1" />
          </g>
          <text x="74" y="13" textAnchor="middle" className="fill-amber-200 font-mono text-[7px] font-bold">EMPTY-SPACE BARYCENTER</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>MUTUAL BINARY ORBIT</text>
        </svg>
      );

    /* ── MOON: Titan Golden Haze & Liquid Methane Rain ── */
    case "moon_methane_rain":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Thick golden nitrogen cloud deck */}
          <path d="M12 24 Q44 14 74 24 T136 24" fill="none" stroke="#f59e0b" strokeWidth="6" strokeLinecap="round" opacity="0.6" />
          <text x="74" y="14" textAnchor="middle" className="fill-amber-200 font-mono text-[7.2px] font-bold">GOLDEN N₂ CLOUDS</text>
          {/* Falling methane droplets */}
          {[36, 62, 88, 112].map((x, i) => (
            <line key={x} x1={x} y1="28" x2={x - 3} y2="37" stroke="#fde047" strokeWidth="1.8" strokeLinecap="round">
              <animateTransform attributeName="transform" type="translate" values="0 0;-4 24" dur="1.2s" begin={`${(i * 0.28).toFixed(2)}s`} repeatCount="indefinite" />
              <animate attributeName="opacity" values="0;1;0" dur="1.2s" begin={`${(i * 0.28).toFixed(2)}s`} repeatCount="indefinite" />
            </line>
          ))}
          {/* Hydrocarbon sea */}
          <rect x="12" y="58" width="124" height="14" rx="4" fill="#78350f" fillOpacity="0.72" stroke="#f59e0b" strokeWidth="1.2" />
          <text x="74" y="67.5" textAnchor="middle" className="fill-amber-200 font-mono text-[6.8px] font-bold">METHANE / ETHANE SEA</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>LIQUID HYDROCARBON CYCLE</text>
        </svg>
      );

    /* ── TELESCOPE: Primary Mirror Optical Focus ── */
    case "scope_mirror_focus":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Incoming parallel starlight rays */}
          <line x1="12" y1="24" x2="104" y2="24" stroke={accent} strokeWidth="1.4" strokeDasharray="6 4">
            <animate attributeName="stroke-dashoffset" values="20;0" dur="1.2s" repeatCount="indefinite" />
          </line>
          <line x1="12" y1="60" x2="104" y2="60" stroke={accent} strokeWidth="1.4" strokeDasharray="6 4">
            <animate attributeName="stroke-dashoffset" values="20;0" dur="1.2s" repeatCount="indefinite" />
          </line>
          {/* Curved primary mirror on right */}
          <path d="M100 18 Q116 42 100 66" fill="none" stroke="#fde047" strokeWidth="4" strokeLinecap="round" />
          {/* Converging focus rays to detector */}
          <line x1="104" y1="24" x2="54" y2="42" stroke="#fff" strokeWidth="1.5" opacity="0.85" />
          <line x1="104" y1="60" x2="54" y2="42" stroke="#fff" strokeWidth="1.5" opacity="0.85" />
          <circle cx="54" cy="42" r="6" fill={accent} stroke="#fff" strokeWidth="1.2">
            <animate attributeName="r" values="5;7.5;5" dur="1.8s" repeatCount="indefinite" />
          </circle>
          <text x="54" y="56" textAnchor="middle" className="fill-white/80 font-mono text-[6.5px]">SENSOR</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>SPACE MIRROR OPTICS</text>
        </svg>
      );

    /* ── TELESCOPE: Exoplanet Transit Light-Curve Dip (Kepler / TESS) ── */
    case "scope_transit_dip":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Bright host star */}
          <circle cx="42" cy="34" r="15" fill="#fde047" fillOpacity="0.85" stroke="#fff7d6" strokeWidth="1.2" />
          {/* Transiting exoplanet crossing star face */}
          <circle cx="22" cy="34" r="4.2" fill="#0f172a" stroke="#7dd3fc" strokeWidth="1">
            <animate attributeName="cx" values="20;64;20" dur="2.8s" repeatCount="indefinite" />
          </circle>
          {/* Live brightness dip light-curve on right */}
          <polyline points="74,26 92,26 98,46 112,46 118,26 136,26" fill="none" stroke="#38bdf8" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="105" cy="46" r="3" fill="#fff">
            <animate attributeName="opacity" values="0.25;1;0.25" dur="1.4s" repeatCount="indefinite" />
          </circle>
          <text x="105" y="61" textAnchor="middle" className="fill-sky-200 font-mono text-[7px] font-bold">BRIGHTNESS DIP</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>TRANSIT PLANET DETECTOR</text>
        </svg>
      );

    /* ── TELESCOPE: Sun–Earth L1 / L2 Lagrange Point Halo ── */
    case "scope_lagrange_l2":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <line x1="18" y1="43" x2="128" y2="43" stroke="rgba(255,255,255,0.28)" strokeWidth="1.1" strokeDasharray="3 3" />
          {/* Sun left, Earth center */}
          <circle cx="22" cy="43" r="11" fill="#ffb347" stroke="#fff3c4" strokeWidth="1" />
          <text x="22" y="64" textAnchor="middle" className={lbl}>SUN</text>
          <circle cx="72" cy="43" r="7" fill="#2563eb" stroke="#7dd3fc" strokeWidth="1.2" />
          <text x="72" y="64" textAnchor="middle" className={lbl}>EARTH</text>
          {/* Halo orbit around L-point */}
          <ellipse cx="116" cy="43" rx="14" ry="18" fill="none" stroke={accent} strokeWidth="1.4" strokeDasharray="4 3" />
          <g>
            <animateMotion dur="2.8s" repeatCount="indefinite" path="M 130,43 A 14,18 0 1,1 102,43 A 14,18 0 1,1 130,43" />
            <circle r="3.8" fill="#fff" stroke={accent} strokeWidth="1.2" />
          </g>
          <text x="116" y="18" textAnchor="middle" className="fill-amber-200 font-mono text-[7.5px] font-bold">1.5M km</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>LAGRANGE HALO STATION</text>
        </svg>
      );

    /* ── TELESCOPE: All-Sky 360° Cosmic Survey Sweep ── */
    case "scope_all_sky_scan":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <ellipse cx="74" cy="42" rx="52" ry="26" fill={accent} fillOpacity="0.14" stroke={accent} strokeWidth="1.3" />
          {/* Radar sweep sector */}
          <g>
            <animateTransform attributeName="transform" type="rotate" from="0 74 42" to="360 74 42" dur="3.6s" repeatCount="indefinite" />
            <path d="M74 42 L100 22 A34 26 0 0 1 108 42 Z" fill={accent} fillOpacity="0.42" />
          </g>
          {/* Detected cosmic beacons */}
          <circle cx="48" cy="34" r="2.2" fill="#fff" />
          <circle cx="96" cy="32" r="2.6" fill="#fde047" />
          <circle cx="88" cy="54" r="2.2" fill="#7dd3fc" />
          <circle cx="56" cy="52" r="2" fill="#f472b6" />
          <text x="74" y="85" textAnchor="middle" className={lbl}>360° ALL-SKY SURVEY</text>
        </svg>
      );

    /* ── PROBE: Deep-Space Flyby & Slingshot Trajectory ── */
    case "probe_flyby_slingshot":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <circle cx="74" cy="46" r="14" fill={accent} fillOpacity="0.5" stroke={accent} strokeWidth="1.4" />
          {/* Hyperbolic flyby curve */}
          <path d="M12 62 Q74 8 136 44" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1.4" strokeDasharray="4 3" />
          <g>
            <animateMotion dur="2.6s" repeatCount="indefinite" path="M 12,62 Q 74,8 136,44" />
            <circle r="4.5" fill="#fff" stroke={accent} strokeWidth="1.3" />
            <circle r="8.5" fill={accent} fillOpacity="0.28" />
          </g>
          <text x="74" y="85" textAnchor="middle" className={lbl}>DEEP SPACE TRAJECTORY</text>
        </svg>
      );

    /* ── PROBE: Parker Solar Corona Heat-Shield Dive ── */
    case "probe_solar_dive":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          {/* Blazing Sun limb left */}
          <path d="M10 14 Q36 43 10 72 Z" fill="#ffb347" stroke="#fff3c4" strokeWidth="1.4" />
          {/* Fierce solar plasma rays hitting heat shield */}
          <line x1="26" y1="28" x2="72" y2="28" stroke="#fb923c" strokeWidth="1.8" strokeDasharray="8 5">
            <animate attributeName="stroke-dashoffset" values="26;0" dur="0.7s" repeatCount="indefinite" />
          </line>
          <line x1="30" y1="43" x2="72" y2="43" stroke="#fde047" strokeWidth="2" strokeDasharray="10 5">
            <animate attributeName="stroke-dashoffset" values="30;0" dur="0.6s" repeatCount="indefinite" />
          </line>
          <line x1="26" y1="58" x2="72" y2="58" stroke="#fb923c" strokeWidth="1.8" strokeDasharray="8 5">
            <animate attributeName="stroke-dashoffset" values="26;0" dur="0.7s" repeatCount="indefinite" />
          </line>
          {/* Carbon-composite heat shield + cool shaded spacecraft behind */}
          <rect x="74" y="22" width="6" height="42" rx="2" fill="#f97316" stroke="#fff7d6" strokeWidth="1.2" />
          <rect x="82" y="34" width="26" height="18" rx="3" fill="#1e293b" stroke="#7dd3fc" strokeWidth="1.2" />
          <text x="95" y="45.5" textAnchor="middle" className="fill-sky-200 font-mono text-[6.5px] font-bold">COOL</text>
          <text x="116" y="24" textAnchor="middle" className="fill-amber-200 font-mono text-[7px] font-bold">1,300 °C</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>CARBON HEAT-SHIELD DIVE</text>
        </svg>
      );

    case "temp_swing":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <path d="M74 16 A26 26 0 0 0 74 68 Z" fill="#ff7b29" fillOpacity="0.65" stroke="#fdba74" strokeWidth="1.3" />
          <path d="M74 16 A26 26 0 0 1 74 68 Z" fill="#1e3a8a" fillOpacity="0.7" stroke="#7dd3fc" strokeWidth="1.3" />
          <path d="M24 30 Q29 26 34 30 T44 30" fill="none" stroke="#fb923c" strokeWidth="1.5" strokeLinecap="round">
            <animate attributeName="opacity" values="0.3;1;0.3" dur="1.6s" repeatCount="indefinite" />
          </path>
          <path d="M22 44 Q27 40 32 44 T42 44" fill="none" stroke="#fdba74" strokeWidth="1.5" strokeLinecap="round">
            <animate attributeName="opacity" values="1;0.3;1" dur="1.6s" repeatCount="indefinite" />
          </path>
          <circle cx="114" cy="34" r="2.2" fill="#bae6fd">
            <animate attributeName="opacity" values="0.3;1;0.3" dur="2s" repeatCount="indefinite" />
          </circle>
          <circle cx="122" cy="48" r="1.8" fill="#7dd3fc">
            <animate attributeName="opacity" values="1;0.2;1" dur="2s" repeatCount="indefinite" />
          </circle>
          <text x="34" y="64" textAnchor="middle" className="fill-orange-200 font-mono text-[8px]">HOT DAY</text>
          <text x="116" y="64" textAnchor="middle" className="fill-sky-200 font-mono text-[8px]">ICE NIGHT</text>
          <text x="74" y="84" textAnchor="middle" className={lbl}>EXTREME THERMAL SWING</text>
        </svg>
      );

    case "greenhouse":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <path d="M20 72 Q74 52 128 72" fill={accent} fillOpacity="0.32" stroke={accent} strokeWidth="1.6" />
          <path d="M18 32 Q74 18 130 32" fill="none" stroke="#fde68a" strokeWidth="4" strokeLinecap="round" opacity="0.55" />
          <text x="74" y="16" textAnchor="middle" className="fill-amber-200 font-mono text-[8px]">DENSE CO₂ CLOUDS</text>
          <line x1="36" y1="22" x2="54" y2="58" stroke="#fef08a" strokeWidth="1.8" strokeDasharray="4 3">
            <animate attributeName="stroke-dashoffset" values="14;0" dur="1.4s" repeatCount="indefinite" />
          </line>
          <polyline points="54,58 76,30 98,58 114,34" fill="none" stroke="#fb7185" strokeWidth="2" strokeDasharray="5 3">
            <animate attributeName="stroke-dashoffset" values="16;0" dur="1.2s" repeatCount="indefinite" />
          </polyline>
          <text x="74" y="85" textAnchor="middle" className={lbl}>TRAPPED INFRARED HEAT</text>
        </svg>
      );

    case "magnetosphere":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <path d="M10 24 Q48 24 66 12 T134 14" fill="none" stroke="#fb923c" strokeWidth="1.4" strokeDasharray="5 4">
            <animate attributeName="stroke-dashoffset" values="18;0" dur="1.1s" repeatCount="indefinite" />
          </path>
          <path d="M10 60 Q48 60 66 72 T134 70" fill="none" stroke="#fb923c" strokeWidth="1.4" strokeDasharray="5 4">
            <animate attributeName="stroke-dashoffset" values="18;0" dur="1.1s" repeatCount="indefinite" />
          </path>
          <path d="M52 16 Q28 42 52 68" fill="none" stroke="#38bdf8" strokeWidth="2.2" opacity="0.9">
            <animate attributeName="opacity" values="0.5;1;0.5" dur="1.8s" repeatCount="indefinite" />
          </path>
          <ellipse cx="86" cy="42" rx="26" ry="20" fill="none" stroke="#7dd3fc" strokeWidth="1.1" strokeDasharray="3 3" opacity="0.65" />
          <circle cx="84" cy="42" r="11" fill={accent} stroke="#e0f2fe" strokeWidth="1.3" />
          <text x="24" y="45" textAnchor="middle" className="fill-orange-200 font-mono text-[7px]">WIND</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>MAGNETIC SHIELD DEFLECTION</text>
        </svg>
      );

    case "volcano_scale":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <line x1="12" y1="68" x2="136" y2="68" stroke="rgba(255,255,255,0.4)" strokeWidth="1.2" />
          <polygon points="22,68 36,46 50,68" fill="rgba(148,163,184,0.45)" stroke="#cbd5e1" strokeWidth="1.2" />
          <text x="36" y="41" textAnchor="middle" className="fill-slate-200 font-mono text-[7.5px]">8.8 km</text>
          <text x="36" y="80" textAnchor="middle" className={lbl}>EVEREST</text>
          <polygon points="62,68 94,16 106,16 136,68" fill={accent} fillOpacity="0.38" stroke={accent} strokeWidth="1.6" />
          <line x1="94" y1="16" x2="106" y2="16" stroke="#fff" strokeWidth="2">
            <animate attributeName="opacity" values="0.4;1;0.4" dur="1.8s" repeatCount="indefinite" />
          </line>
          <text x="100" y="12" textAnchor="middle" className="fill-orange-200 font-mono text-[8px] font-bold">21.9 km (3×)</text>
          <text x="100" y="80" textAnchor="middle" className={lbl}>OLYMPUS MONS</text>
        </svg>
      );

    case "storm_spot":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <line x1="10" y1="22" x2="138" y2="22" stroke={accent} strokeWidth="2" opacity="0.25" />
          <line x1="10" y1="62" x2="138" y2="62" stroke={accent} strokeWidth="2" opacity="0.25" />
          <ellipse cx="74" cy="42" rx="44" ry="22" fill={accent} fillOpacity="0.25" stroke={accent} strokeWidth="1.8" />
          <ellipse cx="74" cy="42" rx="31" ry="14" fill="none" stroke="#fed7aa" strokeWidth="1.3" strokeDasharray="8 5">
            <animateTransform attributeName="transform" type="rotate" from="0 74 42" to="-360 74 42" dur="7s" repeatCount="indefinite" />
          </ellipse>
          <circle cx="74" cy="42" r="9.5" fill="#38bdf8" stroke="#fff" strokeWidth="1.3">
            <animate attributeName="r" values="9;10;9" dur="2.2s" repeatCount="indefinite" />
          </circle>
          <text x="74" y="44.5" textAnchor="middle" className="fill-white font-mono text-[6.5px] font-bold">EARTH</text>
          <text x="74" y="84" textAnchor="middle" className={lbl}>STORM WIDER THAN EARTH</text>
        </svg>
      );

    case "ring_plane":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <ellipse cx="74" cy="44" rx="58" ry="15" transform="rotate(-11 74 44)" fill="none" stroke={accent} strokeWidth="4.5" opacity="0.55" />
          <ellipse cx="74" cy="44" rx="46" ry="11.5" transform="rotate(-11 74 44)" fill="none" stroke="#fff" strokeWidth="1.2" strokeDasharray="6 4" opacity="0.8">
            <animate attributeName="stroke-dashoffset" values="20;0" dur="2.6s" repeatCount="indefinite" />
          </ellipse>
          <circle cx="74" cy="44" r="16" fill={accent} fillOpacity="0.85" stroke="#fef3c7" strokeWidth="1.2" />
          <line x1="16" y1="70" x2="132" y2="70" stroke="rgba(255,255,255,0.5)" strokeWidth="1" />
          <line x1="16" y1="66" x2="16" y2="74" stroke="rgba(255,255,255,0.5)" strokeWidth="1" />
          <line x1="132" y1="66" x2="132" y2="74" stroke="rgba(255,255,255,0.5)" strokeWidth="1" />
          <text x="74" y="84" textAnchor="middle" className={lbl}>280,000 km WIDE · ~20m THICK</text>
        </svg>
      );

    case "axial_tilt":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <line x1="74" y1="10" x2="74" y2="72" stroke="rgba(255,255,255,0.3)" strokeWidth="1.1" strokeDasharray="3 3" />
          <text x="79" y="16" className="fill-white/50 font-mono text-[7px]">0°</text>
          <circle cx="74" cy="42" r="18" fill={accent} fillOpacity="0.32" stroke={accent} strokeWidth="1.6" />
          <line x1="34" y1="47" x2="114" y2="37" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
          <circle cx="34" cy="47" r="2.5" fill={accent} />
          <circle cx="114" cy="37" r="2.5" fill={accent} />
          <ellipse cx="74" cy="42" rx="6" ry="27" transform="rotate(7 74 42)" fill="none" stroke={accent} strokeWidth="1.4" strokeDasharray="5 3">
            <animate attributeName="stroke-dashoffset" values="16;0" dur="1.8s" repeatCount="indefinite" />
          </ellipse>
          <text x="116" y="28" className="fill-cyan-200 font-mono text-[8.5px] font-bold">98°</text>
          <text x="74" y="84" textAnchor="middle" className={lbl}>ROLLING AXIAL TILT</text>
        </svg>
      );

    case "supersonic_wind":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <circle cx="74" cy="42" r="22" fill={accent} fillOpacity="0.22" stroke={accent} strokeWidth="1.2" />
          <line x1="12" y1="28" x2="136" y2="28" stroke={accent} strokeWidth="2.2" strokeLinecap="round" strokeDasharray="24 18">
            <animate attributeName="stroke-dashoffset" values="42;0" dur="0.7s" repeatCount="indefinite" />
          </line>
          <line x1="8" y1="42" x2="140" y2="42" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeDasharray="30 20">
            <animate attributeName="stroke-dashoffset" values="50;0" dur="0.55s" repeatCount="indefinite" />
          </line>
          <line x1="16" y1="56" x2="132" y2="56" stroke={accent} strokeWidth="2" strokeLinecap="round" strokeDasharray="20 18">
            <animate attributeName="stroke-dashoffset" values="38;0" dur="0.8s" repeatCount="indefinite" />
          </line>
          <text x="74" y="84" textAnchor="middle" className={lbl}>SUPERSONIC JET STREAMS</text>
        </svg>
      );

    case "tides":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <ellipse cx="52" cy="42" rx="28" ry="17" fill="#38bdf8" fillOpacity="0.25" stroke="#7dd3fc" strokeWidth="1.5">
            <animate attributeName="rx" values="26;30;26" dur="2.2s" repeatCount="indefinite" />
          </ellipse>
          <circle cx="52" cy="42" r="13" fill="#2563eb" stroke="#93c5fd" strokeWidth="1.3" />
          <line x1="82" y1="42" x2="112" y2="42" stroke="#fff" strokeWidth="1.3" strokeDasharray="3 3" opacity="0.7">
            <animate attributeName="stroke-dashoffset" values="0;12" dur="1.2s" repeatCount="indefinite" />
          </line>
          <circle cx="122" cy="42" r="8" fill={accent} stroke="#fff" strokeWidth="1.1" />
          <text x="52" y="70" textAnchor="middle" className={lbl}>TIDAL BULGE</text>
          <text x="122" y="70" textAnchor="middle" className={lbl}>MOON</text>
          <text x="74" y="84" textAnchor="middle" className={lbl}>GRAVITATIONAL LOCK</text>
        </svg>
      );

    case "event_horizon":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <circle cx="74" cy="42" r="24" fill="none" stroke={accent} strokeWidth="2.4" opacity="0.7">
            <animate attributeName="opacity" values="0.5;0.95;0.5" dur="2s" repeatCount="indefinite" />
          </circle>
          <ellipse cx="74" cy="42" rx="54" ry="11" fill="none" stroke={accent} strokeWidth="3.5" opacity="0.85" />
          <ellipse cx="74" cy="42" rx="46" ry="8.5" fill="none" stroke="#fff" strokeWidth="1.2" strokeDasharray="12 8">
            <animate attributeName="stroke-dashoffset" values="40;0" dur="1.5s" repeatCount="indefinite" />
          </ellipse>
          <circle cx="74" cy="42" r="16" fill="#000" stroke="#fde68a" strokeWidth="1.4" />
          <text x="74" y="84" textAnchor="middle" className={lbl}>GRAVITATIONAL LENSING</text>
        </svg>
      );

    case "pulsar_beams":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <g>
            <animateTransform attributeName="transform" type="rotate" from="0 52 42" to="360 52 42" dur="2.2s" repeatCount="indefinite" />
            <polygon points="52,42 18,12 34,6" fill={accent} fillOpacity="0.65" />
            <polygon points="52,42 86,72 70,78" fill={accent} fillOpacity="0.65" />
          </g>
          <circle cx="52" cy="42" r="8" fill="#fff" />
          <polyline points="94,48 104,48 108,24 113,54 117,48 138,48" fill="none" stroke="#93c5fd" strokeWidth="1.8" strokeLinejoin="round">
            <animate attributeName="opacity" values="0.35;1;0.35" dur="1.1s" repeatCount="indefinite" />
          </polyline>
          <text x="116" y="66" textAnchor="middle" className={lbl}>PULSE</text>
          <text x="74" y="84" textAnchor="middle" className={lbl}>COSMIC LIGHTHOUSE BEAM</text>
        </svg>
      );

    case "comet_tails":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <circle cx="14" cy="46" r="9" fill="#ffb347" />
          <line x1="48" y1="46" x2="136" y2="26" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" opacity="0.9">
            <animate attributeName="opacity" values="0.6;1;0.6" dur="1.6s" repeatCount="indefinite" />
          </line>
          <path d="M48 46 Q92 48 136 58" fill="none" stroke="#e2e8f0" strokeWidth="3" strokeLinecap="round" opacity="0.7" />
          <circle cx="48" cy="46" r="8" fill="#7dd3fc" fillOpacity="0.35" />
          <circle cx="48" cy="46" r="3.5" fill="#fff" />
          <text x="110" y="21" textAnchor="middle" className="fill-sky-200 font-mono text-[7.5px]">ION TAIL</text>
          <text x="110" y="69" textAnchor="middle" className="fill-slate-200 font-mono text-[7.5px]">DUST TAIL</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>SOLAR WIND SCULPTING</text>
        </svg>
      );

    case "starquake":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <circle cx="46" cy="42" r="14" fill={accent} fillOpacity="0.35" stroke={accent} strokeWidth="1.6" />
          <circle cx="46" cy="42" r="14" fill="none" stroke="#fff" strokeWidth="1.4">
            <animate attributeName="r" values="14;32" dur="1.8s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.9;0" dur="1.8s" repeatCount="indefinite" />
          </circle>
          <polyline points="74,50 86,50 92,16 99,58 106,36 112,50 136,50" fill="none" stroke={accent} strokeWidth="2" strokeLinejoin="round">
            <animate attributeName="opacity" values="0.45;1;0.45" dur="1.8s" repeatCount="indefinite" />
          </polyline>
          <text x="105" y="68" textAnchor="middle" className={lbl}>X-RAY BURST</text>
          <text x="74" y="85" textAnchor="middle" className={lbl}>MAGNETIC FLARE SURGE</text>
        </svg>
      );

    case "deep_probe":
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <path d="M56 26 A22 22 0 0 1 56 58" fill="none" stroke={accent} strokeWidth="1.6" opacity="0.8">
            <animate attributeName="opacity" values="0.2;1;0.2" dur="1.6s" repeatCount="indefinite" />
          </path>
          <path d="M70 18 A34 34 0 0 1 70 66" fill="none" stroke={accent} strokeWidth="1.4" opacity="0.55">
            <animate attributeName="opacity" values="0.1;0.85;0.1" dur="1.6s" begin="0.3s" repeatCount="indefinite" />
          </path>
          <path d="M84 12 A46 46 0 0 1 84 72" fill="none" stroke={accent} strokeWidth="1.2" opacity="0.35">
            <animate attributeName="opacity" values="0.05;0.7;0.05" dur="1.6s" begin="0.6s" repeatCount="indefinite" />
          </path>
          <path d="M36 28 Q50 42 36 56" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="22" y1="42" x2="43" y2="42" stroke="#fff" strokeWidth="2" />
          <circle cx="122" cy="42" r="7" fill="#38bdf8" stroke="#bae6fd" strokeWidth="1.2" />
          <text x="122" y="62" textAnchor="middle" className={lbl}>EARTH</text>
          <text x="74" y="84" textAnchor="middle" className={lbl}>DEEP SPACE TELEMETRY</text>
        </svg>
      );

    case "orbit_earth":
    default:
      return (
        <svg viewBox="0 0 148 92" className="h-[88px] w-[144px] shrink-0" aria-hidden="true">
          <ellipse cx="74" cy="42" rx="50" ry="20" transform="rotate(-12 74 42)" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="1.3" strokeDasharray="4 3" />
          <circle cx="74" cy="42" r="13" fill={accent} fillOpacity="0.88" stroke="#fff" strokeWidth="1.1" />
          <g>
            <animateMotion dur="3.4s" repeatCount="indefinite" path="M 123,31 A 50,20 -12 1,1 25,53 A 50,20 -12 1,1 123,31" />
            <circle r="4.5" fill="#fff" />
            <circle r="8" fill={accent} fillOpacity="0.3" />
          </g>
          <text x="74" y="84" textAnchor="middle" className={lbl}>ORBITAL TRAJECTORY</text>
        </svg>
      );
    }
  };

  return (
    <div ref={wrapRef} className="flex items-center justify-center">
      {renderSvg()}
    </div>
  );
});

interface VoiceVisualCardProps {
  focusId: string | null;
  liveTime: number;
  duration: number;
  usingAudio: boolean;
  text: string | null;
  topClass?: string;
}

/**
 * Wide, dead-center Apple Liquid Glass visual explainer card with a large
 * self-explanatory 2D animated infographic stage synced to Kore's narration.
 * Positioned via inset-x-0 mx-auto so it never jumps horizontally during entrance.
 */
export function VoiceVisualCard({ focusId, liveTime, duration, usingAudio, text, topClass = "top-[68px]" }: VoiceVisualCardProps) {
  const active = useMemo(() => {
    if (!focusId) return null;
    const cues = VOICE_VISUAL_CUES[focusId];
    if (!cues || cues.length === 0) return null;
    const estDur =
      usingAudio && duration > 0
        ? Math.max(1.5, duration - 1.25)
        : Math.max(4, (text?.length ?? 180) / 14.5);
    const frac = Math.min(0.999, Math.max(0, (liveTime + 0.08) / estDur));
    const idx = cues.findIndex((c) => frac >= c.at && frac < c.until);
    const resolvedIdx = idx !== -1 ? idx : frac >= cues[cues.length - 1].at ? cues.length - 1 : -1;
    if (resolvedIdx === -1) return null;
    const cue = cues[resolvedIdx];
    const segSpan = Math.max(0.01, cue.until - cue.at);
    const segPct = Math.min(100, Math.max(0, ((frac - cue.at) / segSpan) * 100));
    return { cue, idx: resolvedIdx, total: cues.length, segPct };
  }, [focusId, liveTime, duration, usingAudio, text]);

  if (!active) return null;
  const { cue, idx, total, segPct } = active;

  return (
    <div
      key={`${focusId}-${idx}`}
      style={{ "--accent": cue.accent } as Record<string, string>}
      className={`hud-panel vg-accent-card pointer-events-none fixed inset-x-0 ${topClass} z-30 mx-auto flex w-[min(492px,calc(100vw-24px))] items-center gap-4 overflow-hidden px-4 py-3.5 animate-[fadeIn_300ms_cubic-bezier(0.22,1,0.36,1)]`}
    >
      {/* Large 2D Animated Explainer Stage */}
      <div className="flex h-[94px] w-[150px] shrink-0 items-center justify-center overflow-hidden rounded-[18px] border border-white/15 bg-black/42 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
        <ExplainerAnimation key={`${focusId}-${idx}-${cue.diagram}`} kind={cue.diagram} accent={cue.accent} />
      </div>

      {/* Crisp Explainer Readout */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span
            className="truncate font-mono text-[0.58rem] font-medium uppercase tracking-[0.18em]"
            style={{ color: cue.accent }}
          >
            {cue.tag}
          </span>
          <span className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
            <span className="font-mono text-[0.55rem] text-white/60">
              {idx + 1}/{total}
            </span>
            <span className="flex items-center gap-[3px]">
              {Array.from({ length: total }).map((_, i) => (
                <span
                  key={i}
                  className="h-1.5 rounded-full transition-all duration-300"
                  style={{
                    width: i === idx ? "14px" : "4px",
                    background: i === idx ? cue.accent : i < idx ? "rgba(255,255,255,0.52)" : "rgba(255,255,255,0.22)",
                  }}
                />
              ))}
            </span>
          </span>
        </div>

        <div className="mt-1 font-display text-[1.35rem] font-medium leading-none tracking-[0.03em] text-white">
          {cue.stat}
        </div>
        <div className="mt-1 font-sans text-[0.8125rem] font-semibold leading-snug text-white/95">
          {cue.title}
        </div>
        <p className="mt-0.5 text-[0.75rem] leading-snug text-white/82">
          {cue.detail}
        </p>
      </div>

      {/* Subtle bottom cue-segment progress hairline */}
      <div className="pointer-events-none absolute inset-x-4 bottom-0 h-[2px] overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full transition-[width] duration-100 ease-linear"
          style={{ width: `${segPct.toFixed(1)}%`, background: cue.accent }}
        />
      </div>
    </div>
  );
}
