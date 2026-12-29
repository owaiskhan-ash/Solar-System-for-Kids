/**
 * Planet-surface point-of-view environments.
 *
 * Each entry describes a representative, sunlit "dayside overlook" for a world:
 * what the ground (or cloud deck) is made of, how the sky scatters light, and
 * how thick the local haze is. The POV camera itself is driven by real
 * ephemeris data in `lib/pov.ts`, so the Sun's position in the sky, local solar
 * time and the planet's rotation are all taken from the live simulation.
 */

export type PovKind = "rock" | "cloud";

export interface PovEnv {
  id: string;
  kind: PovKind;
  label: string;
  note: string;
  seed: number;

  /** Three-stop terrain / cloud-deck palette (dark, mid, light). */
  palette: [string, string, string];

  // Sky
  skyZenith: string;
  skyZenithNight: string;
  skyHorizon: string;
  skyHorizonNight: string;
  sunset: string;
  sunColor: string;
  /** Angular radius of the visible disc, in radians. Slightly enlarged for beauty. */
  sunSize: number;
  sunGlow: number;
  sunDisc: number;
  stars: number;
  gradientPower: number;

  // Lighting + air
  sunIntensity: number;
  ambient: number;
  fogDensity: number;

  // Terrain (local units, not real scale)
  terrainRadius: number;
  extent: number;
  rings: number;
  sectors: number;
  amplitude: number;
  bump: number;
  crater: number;
  gloss: number;
  cloudScale: number;
  /** local solar hour angle at which the site is placed; 0 = noon, 90 = 6pm */
  hourAngle: number;

  eyeHeight: number;
  fov: number;
  yawOffset: number;
  pitch: number;

  /** Optional preferred landing latitude (deg) — e.g. mid-latitude on Saturn/Uranus to frame the rings. */
  siteLatDeg?: number;
  /** Optional angular offset from sub-parent point (deg) so parent planets hover cleanly above the horizon. */
  featuredOffsetDeg?: number;
  /** How opaque/veiled sky objects (rings, moons, Milky Way) appear in daylight scatter (0 = crystal clear vacuum, 1 = thick haze). */
  skyHaze?: number;
}

const base = {
  seed: 7,
  stars: 0.8,
  gradientPower: 0.45,
  sunSize: 0.0038,
  sunGlow: 1,
  sunDisc: 1,
  sunIntensity: 2.4,
  ambient: 0.06,
  fogDensity: 0.01,
  terrainRadius: 760,
  extent: 330,
  rings: 232,
  sectors: 220,
  amplitude: 3.4,
  bump: 1,
  crater: 0,
  gloss: 0.05,
  cloudScale: 0.05,
  hourAngle: 68,
  eyeHeight: 3.1,
  fov: 66,
  yawOffset: 0.46,
  pitch: -0.035,
} satisfies Partial<PovEnv>;

const rock = (e: Partial<PovEnv> & Pick<PovEnv, "id" | "label" | "note" | "palette" | "skyZenith" | "skyZenithNight" | "skyHorizon" | "skyHorizonNight" | "sunset" | "sunColor">): PovEnv => ({
  ...base,
  kind: "rock",
  ...e,
} as PovEnv);

const cloud = (e: Partial<PovEnv> & Pick<PovEnv, "id" | "label" | "note" | "palette" | "skyZenith" | "skyZenithNight" | "skyHorizon" | "skyHorizonNight" | "sunset" | "sunColor">): PovEnv => ({
  ...base,
  kind: "cloud",
  seed: 21,
  terrainRadius: 1500,
  extent: 520,
  rings: 208,
  sectors: 208,
  amplitude: 1.7,
  eyeHeight: 3.6,
  fogDensity: 0.009,
  cloudScale: 0.052,
  hourAngle: 56,
  yawOffset: 0.5,
  ambient: 0.24,
  stars: 0.08,
  crater: 0,
  bump: 1.2,
  ...e,
} as PovEnv);

export const POV_ENVS: Record<string, PovEnv> = {
  mercury: rock({
    id: "mercury",
    seed: 11,
    label: "Caloris highlands",
    note: "Airless basalt, a horizon that bends visibly, and a Sun three times larger than it looks from Earth.",
    palette: ["#34312d", "#7b746b", "#c4bbac"],
    skyZenith: "#000003",
    skyZenithNight: "#000002",
    skyHorizon: "#1a1512",
    skyHorizonNight: "#050506",
    sunset: "#b67345",
    sunColor: "#fff2dd",
    sunSize: 0.0078,
    sunGlow: 1.3,
    sunIntensity: 2.9,
    ambient: 0.045,
    stars: 1,
    fogDensity: 0.0022,
    amplitude: 4.2,
    bump: 1.25,
    crater: 1,
    terrainRadius: 700,
    eyeHeight: 2.9,
    hourAngle: 62,
  }),
  venus: cloud({
    id: "venus",
    label: "Upper cloud deck",
    note: "You would never see the ground. At 55 km the pressures are Earth-like, but the clouds are sulfuric acid racing at 360 km/h.",
    palette: ["#7c4a20", "#d39a4f", "#f4dfb4"],
    skyZenith: "#8a501e",
    skyZenithNight: "#1b1006",
    skyHorizon: "#f0c47f",
    skyHorizonNight: "#3a2512",
    sunset: "#ffb15f",
    sunColor: "#ffe0aa",
    sunSize: 0.0052,
    sunGlow: 1.6,
    sunDisc: 0.12,
    sunIntensity: 2.2,
    ambient: 0.22,
    stars: 0,
    fogDensity: 0.0072,
    cloudScale: 0.04,
    amplitude: 1.2,
    bump: 0.7,
    hourAngle: 74,
    eyeHeight: 3.2,
  }),
  earth: rock({
    id: "earth",
    label: "Dayside overlook",
    note: "A sunlit continental vista under a nitrogen–oxygen sky: the only known place where rain falls, seas move and life looks back.",
    palette: ["#2c3620", "#77724a", "#b5a47b"],
    seed: 5,
    skyZenith: "#3c74c8",
    skyZenithNight: "#01030c",
    skyHorizon: "#b6d0e9",
    skyHorizonNight: "#060a14",
    sunset: "#ffab6e",
    sunColor: "#fff7e8",
    sunSize: 0.0046,
    sunGlow: 1.1,
    sunIntensity: 2.6,
    ambient: 0.24,
    stars: 0.08,
    fogDensity: 0.0075,
    amplitude: 3.0,
    bump: 0.85,
    terrainRadius: 820,
    eyeHeight: 3.0,
    hourAngle: 64,
  }),
  mars: rock({
    id: "mars",
    label: "Dusty highlands",
    note: "Rust-coloured dust over iron-rich basalt. The sky is butterscotch at noon and turns blue at sunset — the opposite of Earth.",
    palette: ["#3a1c11", "#8e4427", "#c98a5e"],
    seed: 17,
    skyZenith: "#7a4227",
    skyZenithNight: "#020204",
    skyHorizon: "#d9a276",
    skyHorizonNight: "#0b0705",
    sunset: "#86abe0",
    sunColor: "#ffe1c5",
    sunSize: 0.0039,
    sunGlow: 0.9,
    sunIntensity: 2.2,
    ambient: 0.11,
    stars: 0.2,
    fogDensity: 0.0105,
    amplitude: 4.4,
    bump: 0.8,
    crater: 0.4,
    terrainRadius: 720,
    eyeHeight: 3.2,
    hourAngle: 66,
  }),
  jupiter: cloud({
    id: "jupiter",
    label: "Equatorial cloud tops",
    note: "There is no ground here — only deeper and deeper cloud, until hydrogen is squeezed into a metallic sea. The Great Red Spot is wider than Earth.",
    palette: ["#6e3a22", "#cf9f6f", "#f0dcbb"],
    seed: 31,
    skyZenith: "#6b5344",
    skyZenithNight: "#040304",
    skyHorizon: "#e6c9a3",
    skyHorizonNight: "#1a110c",
    sunset: "#f0a170",
    sunColor: "#fff0da",
    sunSize: 0.0030,
    sunGlow: 1.0,
    sunIntensity: 2.5,
    ambient: 0.17,
    stars: 0.04,
    fogDensity: 0.0042,
    cloudScale: 0.045,
    amplitude: 2.3,
    hourAngle: 58,
    eyeHeight: 4.2,
  }),
  saturn: cloud({
    id: "saturn",
    label: "Mid-latitude cloud tops",
    note: "Pale ammonia haze and winds near 1,800 km/h. From ~28° latitude Saturn's vast icy rings sweep overhead from horizon to horizon, broken by the planet's own shadow.",
    palette: ["#7a5730", "#c99a5c", "#eed8a9"],
    seed: 37,
    skyZenith: "#5a4b39",
    skyZenithNight: "#040403",
    skyHorizon: "#e5cca0",
    skyHorizonNight: "#17120c",
    sunset: "#f3bd7f",
    sunColor: "#fff2dc",
    sunSize: 0.0026,
    sunGlow: 1.0,
    sunIntensity: 2.6,
    ambient: 0.15,
    stars: 0.08,
    fogDensity: 0.004,
    cloudScale: 0.04,
    amplitude: 1.5,
    hourAngle: 56,
    eyeHeight: 4.0,
    siteLatDeg: 28,
    skyHaze: 0.3,
  }),
  uranus: cloud({
    id: "uranus",
    label: "Methane-haze cloud tops",
    note: "The coldest atmosphere in the Solar System. Methane absorbs red light, leaving a cyan haze lit by a Sun 400 times dimmer than at home — thin dark rings arc above.",
    palette: ["#3e6e83", "#8ac4d4", "#d4eff2"],
    seed: 41,
    skyZenith: "#24546b",
    skyZenithNight: "#020507",
    skyHorizon: "#b9e3ec",
    skyHorizonNight: "#071014",
    sunset: "#a9dfe8",
    sunColor: "#e9f7ff",
    sunSize: 0.0022,
    sunGlow: 1.2,
    sunIntensity: 2.2,
    ambient: 0.16,
    stars: 0.14,
    fogDensity: 0.0046,
    cloudScale: 0.03,
    amplitude: 0.9,
    hourAngle: 52,
    eyeHeight: 3.8,
    siteLatDeg: 30,
    skyHaze: 0.25,
  }),
  neptune: cloud({
    id: "neptune",
    label: "Dark-spot cloud deck",
    note: "Supersonic winds and methane-blue cloud tops. This far out, the Sun is a brilliant star the size of a pea on your outstretched hand.",
    palette: ["#11275e", "#2f5cb0", "#98bcff"],
    seed: 43,
    skyZenith: "#0a1d4a",
    skyZenithNight: "#010206",
    skyHorizon: "#7aa5e6",
    skyHorizonNight: "#050a15",
    sunset: "#7fb0f0",
    sunColor: "#e7f0ff",
    sunSize: 0.0021,
    sunGlow: 1.25,
    sunIntensity: 2.2,
    ambient: 0.16,
    stars: 0.14,
    fogDensity: 0.0044,
    cloudScale: 0.042,
    amplitude: 1.4,
    hourAngle: 54,
    eyeHeight: 3.9,
  }),
  pluto: rock({
    id: "pluto",
    label: "Sputnik Planitia",
    note: "A vast nitrogen-ice plain, brittle water-ice mountains and a tenuous blue haze. At noon the Sun still crawls across a coal-black sky.",
    palette: ["#4c3d34", "#ad947d", "#eadbc7"],
    seed: 53,
    skyZenith: "#121a2e",
    skyZenithNight: "#010208",
    skyHorizon: "#6e93c4",
    skyHorizonNight: "#060a13",
    sunset: "#9cb6de",
    sunColor: "#fff0e0",
    sunSize: 0.0017,
    sunGlow: 1.5,
    sunDisc: 1,
    stars: 0.9,
    fogDensity: 0.0032,
    amplitude: 3.2,
    bump: 0.85,
    crater: 0.25,
    terrainRadius: 680,
    eyeHeight: 3.0,
    hourAngle: 58,
    ambient: 0.1,
  }),
  ceres: rock({
    id: "ceres",
    label: "Occator bright terrain",
    note: "A dwarf planet of water ice and clay, with bright salt deposits that shine like lamp-lit patches on a grey, cratered plain.",
    palette: ["#34312e", "#7d766d", "#c8bdae"],
    seed: 61,
    skyZenith: "#000003",
    skyZenithNight: "#000002",
    skyHorizon: "#1a1714",
    skyHorizonNight: "#050506",
    sunset: "#a27552",
    sunColor: "#fff2df",
    sunSize: 0.0027,
    sunGlow: 1.2,
    sunIntensity: 2.6,
    ambient: 0.05,
    stars: 1,
    fogDensity: 0.0018,
    amplitude: 4.0,
    bump: 1.15,
    crater: 1.0,
    terrainRadius: 700,
    eyeHeight: 2.9,
    hourAngle: 60,
  }),
  eris: rock({
    id: "eris",
    label: "Methane-frost plains",
    note: "One of the most distant known dwarf planets. Its frozen methane surface is so cold that the atmosphere may collapse like frost.",
    palette: ["#55504a", "#a9a29a", "#eee6da"],
    seed: 67,
    skyZenith: "#000003",
    skyZenithNight: "#000002",
    skyHorizon: "#171412",
    skyHorizonNight: "#050506",
    sunset: "#a08767",
    sunColor: "#fff3e2",
    sunSize: 0.0013,
    sunGlow: 1.5,
    sunIntensity: 2.3,
    ambient: 0.055,
    stars: 1,
    fogDensity: 0.0012,
    amplitude: 3.4,
    bump: 0.9,
    crater: 0.45,
    terrainRadius: 680,
    eyeHeight: 3.0,
    hourAngle: 56,
  }),
  haumea: rock({
    id: "haumea",
    label: "Crystalline-ice plains",
    note: "A spinning, egg-shaped dwarf planet ringed by rock and ice. This is a representative local vista — the horizon would bend in unusual ways on Haumea itself.",
    palette: ["#4a4e53", "#9ba4ad", "#e5ebef"],
    seed: 71,
    skyZenith: "#000003",
    skyZenithNight: "#000002",
    skyHorizon: "#14161a",
    skyHorizonNight: "#040506",
    sunset: "#8d9cb0",
    sunColor: "#f5f6ff",
    sunSize: 0.0013,
    sunGlow: 1.5,
    sunIntensity: 2.3,
    ambient: 0.055,
    stars: 1,
    fogDensity: 0.0012,
    amplitude: 3.6,
    bump: 0.95,
    crater: 0.35,
    terrainRadius: 700,
    eyeHeight: 3.0,
    hourAngle: 56,
  }),
  makemake: rock({
    id: "makemake",
    label: "Frozen methane uplands",
    note: "A reddish world of frosted methane and ethane, wrapped in vacuum. On its day side the vista is silent, bright and unimaginably cold.",
    palette: ["#472b22", "#955f48", "#d6a98f"],
    seed: 73,
    skyZenith: "#000003",
    skyZenithNight: "#000002",
    skyHorizon: "#1b1310",
    skyHorizonNight: "#070505",
    sunset: "#b27a5d",
    sunColor: "#fff1e0",
    sunSize: 0.0012,
    sunGlow: 1.5,
    sunIntensity: 2.3,
    ambient: 0.055,
    stars: 1,
    fogDensity: 0.0012,
    amplitude: 3.8,
    bump: 1.0,
    crater: 0.3,
    terrainRadius: 690,
    eyeHeight: 3.0,
    hourAngle: 56,
  }),

  /* ---------------- Moons ---------------- */
  moon: rock({
    id: "moon",
    seed: 81,
    label: "Mare Tranquillitatis",
    note: "Hyper-detailed basalt regolith — sharp crater rims, blocky ejecta and rayed highlands beneath a pitch-black sky. Earth hangs nearly motionless overhead, four times wider than our Moon looks from home.",
    palette: ["#232323", "#6e6d6a", "#c2c0ba"],
    skyZenith: "#000002",
    skyZenithNight: "#000002",
    skyHorizon: "#0c0c0e",
    skyHorizonNight: "#040406",
    sunset: "#6e6e74",
    sunColor: "#fffaf0",
    sunSize: 0.0046,
    sunGlow: 0.95,
    sunIntensity: 2.8,
    ambient: 0.14,
    stars: 1,
    fogDensity: 0.0009,
    amplitude: 4.1,
    bump: 1.35,
    crater: 1.15,
    gloss: 0.08,
    terrainRadius: 600,
    rings: 256,
    sectors: 240,
    extent: 340,
    eyeHeight: 2.8,
    hourAngle: 54,
    featuredOffsetDeg: 68,
    skyHaze: 0,
  }),
  phobos: rock({
    id: "phobos",
    seed: 83,
    label: "Stickney rim",
    note: "Only 22 km across and orbiting ~6,000 km above Mars — Mars dominates nearly 50° of this tiny airless sky.",
    palette: ["#2c2623", "#645a53", "#a2968c"],
    skyZenith: "#000002",
    skyZenithNight: "#000002",
    skyHorizon: "#0f0c0a",
    skyHorizonNight: "#040405",
    sunset: "#8c6b58",
    sunColor: "#fff3e4",
    sunSize: 0.0038,
    sunGlow: 0.9,
    sunIntensity: 2.5,
    ambient: 0.18,
    stars: 1,
    fogDensity: 0.0008,
    amplitude: 4.8,
    bump: 1.35,
    crater: 1.0,
    terrainRadius: 340,
    eyeHeight: 2.8,
    hourAngle: 50,
    featuredOffsetDeg: 64,
    skyHaze: 0,
  }),
  deimos: rock({
    id: "deimos",
    seed: 85,
    label: "Dusty ridge",
    note: "A smooth, dust-draped captured rock 12.5 km across. From here Mars spans about 16° — thirty times wider than Earth's full Moon.",
    palette: ["#38312b", "#786c60", "#b6a99a"],
    skyZenith: "#000002",
    skyZenithNight: "#000002",
    skyHorizon: "#100d0b",
    skyHorizonNight: "#040405",
    sunset: "#8c6b58",
    sunColor: "#fff3e4",
    sunSize: 0.0038,
    sunGlow: 0.9,
    sunIntensity: 2.4,
    ambient: 0.14,
    stars: 1,
    fogDensity: 0.0008,
    amplitude: 3.1,
    bump: 0.95,
    crater: 0.7,
    terrainRadius: 380,
    eyeHeight: 2.8,
    hourAngle: 52,
    featuredOffsetDeg: 64,
    skyHaze: 0,
  }),
  io: rock({
    id: "io",
    seed: 89,
    label: "Sulfur plains",
    note: "Tidal flexing heats Io into the Solar System's most volcanic world. Jupiter looms 20° wide directly above the yellow frost.",
    palette: ["#4a3812", "#c49c2b", "#f0dc7a"],
    skyZenith: "#000003",
    skyZenithNight: "#000002",
    skyHorizon: "#1f180b",
    skyHorizonNight: "#060504",
    sunset: "#d6a442",
    sunColor: "#fff2d8",
    sunSize: 0.003,
    sunGlow: 1.0,
    sunIntensity: 2.5,
    ambient: 0.16,
    stars: 1,
    fogDensity: 0.0014,
    amplitude: 3.8,
    bump: 1.1,
    crater: 0.4,
    terrainRadius: 650,
    eyeHeight: 2.9,
    hourAngle: 50,
    featuredOffsetDeg: 64,
    skyHaze: 0,
  }),
  europa: rock({
    id: "europa",
    seed: 91,
    label: "Lineae ice ridges",
    note: "Smooth fractured water ice over a global saltwater ocean. Jupiter spans ~12° overhead while radiation glows faintly along the horizon.",
    palette: ["#4c4239", "#b7aa9d", "#e7e4de"],
    skyZenith: "#000004",
    skyZenithNight: "#000002",
    skyHorizon: "#161412",
    skyHorizonNight: "#050507",
    sunset: "#b5a08b",
    sunColor: "#fff4e2",
    sunSize: 0.003,
    sunGlow: 1.0,
    sunIntensity: 2.5,
    ambient: 0.14,
    stars: 1,
    fogDensity: 0.001,
    amplitude: 2.3,
    bump: 0.95,
    crater: 0.15,
    gloss: 0.25,
    terrainRadius: 640,
    eyeHeight: 2.8,
    hourAngle: 52,
    featuredOffsetDeg: 64,
    skyHaze: 0,
  }),
  ganymede: rock({
    id: "ganymede",
    seed: 93,
    label: "Grooved ice terrain",
    note: "The largest moon in the Solar System — wider than Mercury — with Jupiter shining ~7.5° across above its icy grooves.",
    palette: ["#38342e", "#7f766a", "#c9c1b6"],
    skyZenith: "#000003",
    skyZenithNight: "#000002",
    skyHorizon: "#141210",
    skyHorizonNight: "#040405",
    sunset: "#a89886",
    sunColor: "#fff2dd",
    sunSize: 0.003,
    sunGlow: 1.0,
    sunIntensity: 2.4,
    ambient: 0.14,
    stars: 1,
    fogDensity: 0.001,
    amplitude: 3.4,
    bump: 1.05,
    crater: 0.65,
    terrainRadius: 720,
    eyeHeight: 2.9,
    hourAngle: 52,
    featuredOffsetDeg: 64,
    skyHaze: 0,
  }),
  callisto: rock({
    id: "callisto",
    seed: 95,
    label: "Valhalla basin",
    note: "An ancient, heavily cratered crust of rock and ice. Jupiter still glows brightly in the sky, nearly ten times wider than Earth's Moon.",
    palette: ["#272320", "#5b554e", "#9d948a"],
    skyZenith: "#000002",
    skyZenithNight: "#000002",
    skyHorizon: "#12100e",
    skyHorizonNight: "#040405",
    sunset: "#928475",
    sunColor: "#fff2dd",
    sunSize: 0.003,
    sunGlow: 1.0,
    sunIntensity: 2.4,
    ambient: 0.14,
    stars: 1,
    fogDensity: 0.001,
    amplitude: 4.1,
    bump: 1.2,
    crater: 1.0,
    terrainRadius: 720,
    eyeHeight: 2.9,
    hourAngle: 54,
    featuredOffsetDeg: 64,
    skyHaze: 0,
  }),
  titan: rock({
    id: "titan",
    seed: 97,
    label: "Orange haze dunes",
    note: "A thick nitrogen–methane sky hides most stars, while Saturn and its rings glow softly behind the orange haze (~5° wide).",
    palette: ["#4a2a12", "#a56426", "#dfa055"],
    skyZenith: "#5a3211",
    skyZenithNight: "#120903",
    skyHorizon: "#d68d43",
    skyHorizonNight: "#241407",
    sunset: "#ff9e42",
    sunColor: "#ffdca6",
    sunSize: 0.0028,
    sunGlow: 1.35,
    sunDisc: 0.35,
    sunIntensity: 2.1,
    ambient: 0.28,
    stars: 0.05,
    fogDensity: 0.0085,
    amplitude: 2.8,
    bump: 0.9,
    crater: 0.15,
    terrainRadius: 740,
    eyeHeight: 3.0,
    hourAngle: 62,
    featuredOffsetDeg: 64,
    skyHaze: 0.55,
  }),
  triton: rock({
    id: "triton",
    seed: 99,
    label: "Nitrogen-frost plains",
    note: "A captured Kuiper Belt world orbiting Neptune backwards. Neptune hangs ~8° wide over pale pink-grey ice and cryovolcanic plains.",
    palette: ["#3f383a", "#9c8d8b", "#e3d6d1"],
    skyZenith: "#010208",
    skyZenithNight: "#010104",
    skyHorizon: "#272226",
    skyHorizonNight: "#060508",
    sunset: "#7a86b5",
    sunColor: "#ebf2ff",
    sunSize: 0.0021,
    sunGlow: 1.25,
    sunIntensity: 2.1,
    ambient: 0.16,
    stars: 0.95,
    fogDensity: 0.0018,
    amplitude: 2.9,
    bump: 0.95,
    crater: 0.35,
    gloss: 0.16,
    terrainRadius: 650,
    eyeHeight: 2.9,
    hourAngle: 52,
    featuredOffsetDeg: 64,
    skyHaze: 0.05,
  }),
  charon: rock({
    id: "charon",
    seed: 101,
    label: "Mordor Macula overlook",
    note: "Tidally locked with Pluto: Pluto sits fixed at nearly 7° across in Charon's sky — never rising, never setting.",
    palette: ["#3b2c27", "#7c6f69", "#c7bdb6"],
    skyZenith: "#000003",
    skyZenithNight: "#000002",
    skyHorizon: "#131012",
    skyHorizonNight: "#040405",
    sunset: "#8f858d",
    sunColor: "#fff0e0",
    sunSize: 0.0017,
    sunGlow: 1.4,
    sunIntensity: 2.2,
    ambient: 0.15,
    stars: 1,
    fogDensity: 0.001,
    amplitude: 3.7,
    bump: 1.1,
    crater: 0.75,
    terrainRadius: 600,
    eyeHeight: 2.8,
    hourAngle: 54,
    featuredOffsetDeg: 64,
    skyHaze: 0,
  }),
};

/** Bodies that support a first-person surface / cloud-top view. */
export const POV_WORLD_IDS = Object.keys(POV_ENVS);

export function getPovEnv(id: string): PovEnv | null {
  return POV_ENVS[id] ?? null;
}

/* ------------------------------------------------------------------ */
/*  CPU height field for the radial terrain mesh                       */
/* ------------------------------------------------------------------ */

function hash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function valueNoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbmCpu(x: number, y: number, seed: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let px = x;
  let py = y;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(px, py, seed + i * 19);
    const nx = px * 1.62 - py * 1.18 + 11.3;
    const ny = px * 1.18 + py * 1.62 + 7.7;
    px = nx;
    py = ny;
    amp *= 0.5;
  }
  return sum; // roughly 0..1
}

function ridgedCpu(x: number, y: number, seed: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.5;
  let px = x;
  let py = y;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(valueNoise(px, py, seed + i * 31) * 2 - 1);
    sum += amp * n * n;
    const nx = px * 1.7 - py * 1.2 + 4.1;
    const ny = px * 1.2 + py * 1.7 + 9.3;
    px = nx;
    py = ny;
    amp *= 0.5;
  }
  return sum;
}

/** Terrain height (without the planet-curvature term). */
export function povHeightAt(env: PovEnv, x: number, z: number): number {
  const s = env.seed * 37.13;
  if (env.kind === "cloud") {
    const k = env.cloudScale * 2.2;
    const billow = fbmCpu(x * k + s, z * k - s, env.seed, 4);
    const ridge = ridgedCpu(x * k * 2.3 - 4.2, z * k * 2.3 + 1.7, env.seed + 5, 3);
    return env.amplitude * (billow * 0.95 + ridge * 0.32 - 0.55);
  }
  const big = fbmCpu(x * 0.0105 + s, z * 0.0105 - s, env.seed, 4);
  const ridge = ridgedCpu(x * 0.021 - s * 0.3, z * 0.021 + s * 0.2, env.seed + 3, 3);
  const fine = fbmCpu(x * 0.085 + 3.1, z * 0.085 + 8.4, env.seed + 11, 3);
  return env.amplitude * (big * 1.35 + ridge * 0.55 + fine * 0.22 - 1.05);
}

/** Final local-space y of the surface at x/z, including planetary curvature. */
export function povSurfaceY(env: PovEnv, x: number, z: number): number {
  const d2 = x * x + z * z;
  return povHeightAt(env, x, z) - d2 / (2 * env.terrainRadius);
}

export function povGroundAtOrigin(env: PovEnv): number {
  return povHeightAt(env, 0, 0);
}
