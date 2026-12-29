import { AU_MILLION_KM, bodyRadius, type MoonOrbit, type Orbit } from "@/lib/orbit";

// 4K textures (NASA imagery, Solar System Scope, CC-BY 4.0) – inlined into the bundle at build time
import sunTex from "@/assets/textures/sun.webp";
import mercuryTex from "@/assets/textures/mercury.webp";
import venusSurfaceTex from "@/assets/textures/venus_surface.webp";
import venusAtmoTex from "@/assets/textures/venus_atmosphere.webp";
import earthDayTex from "@/assets/textures/earth_day.webp";
import earthNightTex from "@/assets/textures/earth_night.webp";
import earthCloudsTex from "@/assets/textures/earth_clouds.webp";
import earthNormalTex from "@/assets/textures/earth_normal.webp";
import earthSpecTex from "@/assets/textures/earth_specular.webp";
import moonTex from "@/assets/textures/moon.webp";
import marsTex from "@/assets/textures/mars.webp";
import phobosTex from "@/assets/textures/phobos.webp";

const publicTex = (file: string) => `${import.meta.env.BASE_URL}textures/${file}`;
const marsNormalTex = publicTex("mars_normal.webp");
const marsSurfaceTex = publicTex("mars_surface.webp");
import phobosNormalTex from "@/assets/textures/phobos_normal.webp";
import deimosTex from "@/assets/textures/deimos.webp";
import deimosNormalTex from "@/assets/textures/deimos_normal.webp";
import jupiterTex from "@/assets/textures/jupiter.webp";
import ioTex from "@/assets/textures/io.webp";
import ioNormalTex from "@/assets/textures/io_normal.webp";
import ioNightTex from "@/assets/textures/io_night.webp";
import europaTex from "@/assets/textures/europa.webp";
import europaNormalTex from "@/assets/textures/europa_normal.webp";
import ganymedeTex from "@/assets/textures/ganymede.webp";
import ganymedeNormalTex from "@/assets/textures/ganymede_normal.webp";
import callistoTex from "@/assets/textures/callisto.webp";
import callistoNormalTex from "@/assets/textures/callisto_normal.webp";
import saturnTex from "@/assets/textures/saturn.webp";
import saturnRingTex from "@/assets/textures/saturn_ring.webp";
import titanTex from "@/assets/textures/titan.webp";
import titanHazeTex from "@/assets/textures/titan_haze.webp";
import uranusTex from "@/assets/textures/uranus.webp";
import neptuneTex from "@/assets/textures/neptune.webp";
import tritonTex from "@/assets/textures/triton.webp";
import tritonNormalTex from "@/assets/textures/triton_normal.webp";
import plutoTex from "@/assets/textures/pluto.webp";
import charonTex from "@/assets/textures/charon.webp";
import charonNormalTex from "@/assets/textures/charon_normal.webp";
import ceresTex from "@/assets/textures/ceres.webp";
import erisTex from "@/assets/textures/eris.webp";
import haumeaTex from "@/assets/textures/haumea.webp";
import makemakeTex from "@/assets/textures/makemake.webp";
import milkyWayTex from "@/assets/textures/milky_way.webp";

export { sunTex, milkyWayTex };

export type Vec3 = [number, number, number];

export interface Atmosphere {
  color: Vec3;
  sunset: Vec3;
  thickness: number; // shell height in planet radii
  intensity: number; // optical density multiplier
  falloff: number; // altitude falloff
  rim: number; // fresnel rim strength on the surface
}

export interface CloudLayer {
  map: string;
  opacity: number;
  alphaFromLuminance: boolean;
  speed: number; // extra rotation relative to the surface (rad/day)
  shadow: boolean;
  height: number;
  tint?: Vec3;
}

export interface RingSystem {
  map?: string;
  inner: number; // planet radii
  outer: number;
  opacity: number;
  tint: Vec3;
}

export interface BodyInfo {
  type: string;
  radiusKm: number;
  mass: string;
  distance: string;
  year: string;
  day: string;
  temp: string;
  gravity: string;
  moons: string;
  description: string;
  facts: string[];
  textureNote?: string;
}

export interface BodyData {
  id: string;
  name: string;
  kind: "planet" | "dwarf" | "moon";
  radius: number; // scene units
  color: string;
  map: string;
  tint?: Vec3;
  nightMap?: string;
  normalMap?: string;
  normalScale?: number;
  specularMap?: string;
  nightIntensity?: number;
  ambient?: number;
  orbit: Orbit;
  rotationHours: number;
  tilt: number; // deg
  atmosphere?: Atmosphere;
  clouds?: CloudLayer;
  ring?: RingSystem;
  moons?: BodyData[];
  /** Non-spherical proportions for lumpy moons (Phobos, Deimos), relative to mean radius. */
  shape?: Vec3;
  /** Optional irregular asteroid vertex displacement (lumpiness + Stickney crater for Phobos). */
  asteroidShape?: { seed: number; stickney?: boolean };
  /** Prime-meridian spin offset in degrees at J2000 so tidally locked 0° longitude faces parent. */
  spinOffsetDeg?: number;
  info: BodyInfo;
}

const helio = (
  a: number,
  e: number,
  i: number,
  node: number,
  peri: number,
  L0: number,
  period: number,
): Orbit => ({ kind: "helio", a, e, i, node, peri, L0, period });

const moon = (distance: number, period: number, inclination: number, phase: number, aKm: number): MoonOrbit => ({
  kind: "moon",
  distance,
  aKm,
  period,
  inclination,
  phase,
});

export const SUN_INFO: BodyInfo = {
  type: "G2V Yellow Dwarf Star",
  radiusKm: 695700,
  mass: "1.989 × 10³⁰ kg (332,900 Earths)",
  distance: "—",
  year: "~230 million yr (galactic orbit)",
  day: "25.45 days (equator) · ~35 days (poles)",
  temp: "5,505 °C surface · 15,000,000 °C core",
  gravity: "274 m/s² (28 g)",
  moons: "8 planets · 5 dwarf planets · 1.3M+ asteroids",
  description:
    "The Sun contains 99.86% of the Solar System's mass. Every second it fuses 600 million tonnes of hydrogen into helium, converting 4 million tonnes of matter into pure energy.",
  facts: [
    "Light from the surface takes 8 min 20 s to reach Earth",
    "A photon can take 100,000+ years to escape the core",
    "The corona is hotter than the surface — a 1,000,000 °C mystery",
  ],
  textureNote: "4K Bicubic SDO Photosphere · 3D Granulation, Sunspots, Differential Shear & 3D Prominence Arches",
};

export const BODIES: BodyData[] = [
  {
    id: "mercury",
    name: "Mercury",
    kind: "planet",
    radius: bodyRadius(0.3829),
    color: "#a8a39d",
    map: mercuryTex,
    orbit: helio(0.387099, 0.205636, 7.00498, 48.3308, 77.4578, 252.25032, 87.969),
    rotationHours: 1407.6,
    tilt: 0.034,
    ambient: 0.012,
    atmosphere: {
      color: [0.6, 0.6, 0.65],
      sunset: [0.6, 0.6, 0.65],
      thickness: 0.012,
      intensity: 0.02,
      falloff: 4,
      rim: 0.05,
    },
    info: {
      type: "Terrestrial Planet",
      radiusKm: 2439.7,
      mass: "3.30 × 10²³ kg (0.055 Earths)",
      distance: "0.39 AU · 57.9 million km",
      year: "88 days",
      day: "58.6 Earth days (176 days solar)",
      temp: "−173 °C to 427 °C",
      gravity: "3.7 m/s²",
      moons: "0",
      description:
        "The smallest planet and closest to the Sun, Mercury is a scarred world of extremes with the most eccentric orbit of any planet.",
      facts: [
        "A day on Mercury (sunrise to sunrise) lasts 2 Mercury years",
        "Caloris Basin is a 1,550 km impact crater",
        "Despite the heat, ice hides in permanently shadowed polar craters",
      ],
    },
  },
  {
    id: "venus",
    name: "Venus",
    kind: "planet",
    radius: bodyRadius(0.9499),
    color: "#e6c891",
    map: venusSurfaceTex,
    orbit: helio(0.723332, 0.006777, 3.39468, 76.6798, 131.60247, 181.9791, 224.701),
    rotationHours: -5832.5,
    tilt: 2.64,
    clouds: {
      map: venusAtmoTex,
      opacity: 0.97,
      alphaFromLuminance: false,
      speed: 1.57, // ~4-day super-rotation
      shadow: false,
      height: 1.02,
    },
    atmosphere: {
      color: [0.98, 0.84, 0.55],
      sunset: [1.0, 0.6, 0.3],
      thickness: 0.07,
      intensity: 0.16,
      falloff: 3.5,
      rim: 0.35,
    },
    info: {
      type: "Terrestrial Planet",
      radiusKm: 6051.8,
      mass: "4.87 × 10²⁴ kg (0.815 Earths)",
      distance: "0.72 AU · 108.2 million km",
      year: "225 days",
      day: "243 Earth days (retrograde)",
      temp: "464 °C (hottest planet)",
      gravity: "8.87 m/s²",
      moons: "0",
      description:
        "Shrouded in sulfuric acid clouds, Venus suffers a runaway greenhouse effect with crushing 92-bar surface pressure. It spins backwards, slower than it orbits.",
      facts: [
        "Clouds race around the planet every 4 days — 60× faster than the surface",
        "Brightest natural object in our sky after the Moon",
        "Surface pressure equals 900 m underwater on Earth",
      ],
    },
  },
  {
    id: "earth",
    name: "Earth",
    kind: "planet",
    radius: bodyRadius(1),
    color: "#4f9cf5",
    map: earthDayTex,
    nightMap: earthNightTex,
    normalMap: earthNormalTex,
    normalScale: 0.9,
    specularMap: earthSpecTex,
    nightIntensity: 1.1,
    orbit: helio(1.0, 0.016711, 0.0, 0.0, 102.9377, 100.46457, 365.256),
    rotationHours: 23.9345,
    tilt: 23.44,
    clouds: {
      map: earthCloudsTex,
      opacity: 1.0,
      alphaFromLuminance: true,
      speed: 0.25,
      shadow: true,
      height: 1.012,
    },
    atmosphere: {
      color: [0.3, 0.55, 1.0],
      sunset: [1.0, 0.45, 0.2],
      thickness: 0.05,
      intensity: 0.14,
      falloff: 4.0,
      rim: 0.55,
    },
    moons: [
      {
        id: "moon",
        name: "Moon",
        kind: "moon",
        radius: bodyRadius(0.2727),
        color: "#c9c9c9",
        map: moonTex,
        orbit: moon(4.2, 27.3217, 5.145, 40, 384400),
        rotationHours: 655.72,
        tilt: 6.68,
        ambient: 0.01,
        info: {
          type: "Natural Satellite",
          radiusKm: 1737.4,
          mass: "7.35 × 10²² kg (0.0123 Earths)",
          distance: "384,400 km from Earth",
          year: "27.3 days (orbit)",
          day: "27.3 days (tidally locked)",
          temp: "−173 °C to 127 °C",
          gravity: "1.62 m/s²",
          moons: "—",
          description:
            "Earth's only natural satellite, born from a giant impact 4.5 billion years ago. It stabilises our axial tilt and drives the tides.",
          facts: [
            "Drifting away from Earth at 3.8 cm per year",
            "12 humans have walked on its surface (1969–1972)",
            "The far side has almost no dark 'maria'",
          ],
          textureNote: "Hyper-real Moon: LROC-style albedo · LOLA-style relief · Hapke lighting",
        },
      },
    ],
    info: {
      type: "Terrestrial Planet · Home",
      radiusKm: 6371,
      mass: "5.97 × 10²⁴ kg",
      distance: "1.00 AU · 149.6 million km",
      year: "365.25 days",
      day: "23 h 56 m 4 s",
      temp: "−89 °C to 57 °C (avg 15 °C)",
      gravity: "9.80 m/s²",
      moons: "1",
      description:
        "The only known world with liquid surface oceans, plate tectonics and life. 71% water-covered, wrapped in a nitrogen-oxygen atmosphere and a protective magnetic field.",
      facts: [
        "Travels around the Sun at 107,000 km/h",
        "Not a perfect sphere — 43 km wider at the equator",
        "City lights visible on the night side are real NASA data",
      ],
      textureNote: "4K Bicubic Blue/Black Marble · 4K Topography & Bathymetry · Rayleigh/Mie/Ozone Sky & Polar Aurora",
    },
  },
  {
    id: "mars",
    name: "Mars",
    kind: "planet",
    radius: bodyRadius(0.5320),
    color: "#d5633a",
    map: marsTex,
    normalMap: marsNormalTex,
    normalScale: 1.25,
    specularMap: marsSurfaceTex,
    orbit: helio(1.523679, 0.093394, 1.84969, 49.5595, 336.05637, 355.44657, 686.98),
    rotationHours: 24.6229,
    tilt: 25.19,
    atmosphere: {
      color: [0.9, 0.62, 0.45],
      sunset: [0.55, 0.7, 1.0], // Martian sunsets are blue!
      thickness: 0.035,
      intensity: 0.07,
      falloff: 4.0,
      rim: 0.22,
    },
    moons: [
      {
        id: "phobos",
        name: "Phobos",
        kind: "moon",
        radius: 0.075,
        color: "#8b8178",
        map: phobosTex,
        normalMap: phobosNormalTex,
        normalScale: 1.2,
        shape: [1.18, 0.82, 1.03],
        asteroidShape: { seed: 19, stickney: true },
        orbit: moon(2.76, 0.31891, 1.08, 30, 9378),
        rotationHours: 7.65384,
        tilt: 0,
        info: {
          type: "Natural Satellite",
          radiusKm: 11.1,
          mass: "1.06 × 10¹⁶ kg",
          distance: "9,378 km from Mars",
          year: "0.319 days (7 h 39 m)",
          day: "0.319 days (tidally locked)",
          temp: "≈ −40 °C (airless)",
          gravity: "0.006 m/s²",
          moons: "—",
          description:
            "Mars's inner and larger moon is a lumpy, ~22 km-wide rock flying only ~6,000 km above the Martian surface — closer to its planet than any other known moon.",
          facts: [
            "Orbits Mars every 7 h 39 m — faster than Mars spins, so it rises in the west",
            "Tidal forces pull it ~1.8 cm closer to Mars every year",
            "Scarred by Stickney, a 9 km-wide impact crater",
          ],
          textureNote: "NASA/DLR Viking Orbiter global mosaic · Mars Express color · Stickney-sculpted mesh",
        },
      },
      {
        id: "deimos",
        name: "Deimos",
        kind: "moon",
        radius: 0.06,
        color: "#a3988c",
        map: deimosTex,
        normalMap: deimosNormalTex,
        normalScale: 0.65,
        shape: [1.22, 0.88, 1.0],
        asteroidShape: { seed: 47, stickney: false },
        orbit: moon(6.92, 1.26244, 1.79, 165, 23459),
        rotationHours: 30.29856,
        tilt: 0,
        info: {
          type: "Natural Satellite",
          radiusKm: 6.2,
          mass: "1.8 × 10¹⁵ kg",
          distance: "23,459 km from Mars",
          year: "1.262 days (30 h 18 m)",
          day: "1.262 days (tidally locked)",
          temp: "≈ −40 °C (airless)",
          gravity: "0.003 m/s²",
          moons: "—",
          description:
            "Mars's smaller, outer moon is an irregular body only about 12.5 km across, orbiting nearly 7 Mars radii from its centre.",
          facts: [
            "Takes 30 h 18 m per orbit, just slower than Mars's own rotation",
            "Smoother-looking than Phobos because dust partially fills its craters",
            "Discovered in 1877 by Asaph Hall",
          ],
          textureNote: "NASA/JPL Viking Orbiter global mosaic · regolith-smoothed irregular mesh",
        },
      },
    ],
    info: {
      type: "Terrestrial Planet",
      radiusKm: 3389.5,
      mass: "6.42 × 10²³ kg (0.107 Earths)",
      distance: "1.52 AU · 227.9 million km",
      year: "687 days",
      day: "24 h 37 m",
      temp: "−153 °C to 20 °C",
      gravity: "3.71 m/s²",
      moons: "2 (Phobos, Deimos)",
      description:
        "The Red Planet — a cold desert world with the tallest volcano (Olympus Mons, 21.9 km) and deepest canyon (Valles Marineris, 4,000 km) in the Solar System.",
      facts: [
        "Sunsets on Mars are blue",
        "Dust storms can engulf the entire planet for months",
        "Ancient river deltas prove liquid water once flowed",
      ],
      textureNote: "4K Bicubic Viking/MRO · Real NASA MGS MOLA 16ppd 3D Relief · Dusty CO₂ Sky, Blue Sunsets & Crustal Aurora",
    },
  },
  {
    id: "ceres",
    name: "Ceres",
    kind: "dwarf",
    radius: Math.max(bodyRadius(0.0737), 0.19),
    color: "#9a948c",
    map: ceresTex,
    orbit: helio(2.7675, 0.0799, 10.5862, 80.2472, 153.3135, 160.97317, 1681.63),
    rotationHours: 9.07,
    tilt: 4,
    ambient: 0.012,
    info: {
      type: "Dwarf Planet · Asteroid Belt",
      radiusKm: 469.7,
      mass: "9.4 × 10²⁰ kg",
      distance: "2.77 AU · 414 million km",
      year: "4.6 years",
      day: "9 h 4 m",
      temp: "−105 °C",
      gravity: "0.28 m/s²",
      moons: "0",
      description:
        "The largest object in the asteroid belt and the only dwarf planet in the inner Solar System. Bright salt deposits glow from Occator crater.",
      facts: [
        "Contains ~25% of the belt's total mass",
        "May hold more fresh water than Earth beneath its crust",
        "Visited by NASA's Dawn spacecraft in 2015",
      ],
      textureNote: "Artist's impression texture",
    },
  },
  {
    id: "jupiter",
    name: "Jupiter",
    kind: "planet",
    radius: bodyRadius(10.973),
    color: "#d9a46c",
    map: jupiterTex,
    orbit: helio(5.20289, 0.048386, 1.3044, 100.4739, 14.72848, 34.39644, 4332.589),
    rotationHours: 9.925,
    tilt: 3.13,
    atmosphere: {
      color: [0.9, 0.78, 0.62],
      sunset: [1.0, 0.6, 0.35],
      thickness: 0.025,
      intensity: 0.08,
      falloff: 5,
      rim: 0.2,
    },
    moons: [
      {
        id: "io",
        name: "Io",
        kind: "moon",
        radius: bodyRadius(0.286),
        color: "#e3c25a",
        map: ioTex,
        normalMap: ioNormalTex,
        normalScale: 0.75,
        nightMap: ioNightTex,
        nightIntensity: 1.35,
        orbit: moon(1.75, 1.769, 0.05, 10, 421700),
        rotationHours: 42.46,
        tilt: 0,
        info: {
          type: "Galilean Moon",
          radiusKm: 1821.6,
          mass: "8.93 × 10²² kg",
          distance: "421,700 km from Jupiter",
          year: "1.77 days",
          day: "1.77 days (locked)",
          temp: "−143 °C (lava up to 1,600 °C)",
          gravity: "1.80 m/s²",
          moons: "—",
          description:
            "The most volcanically active body in the Solar System, kneaded by Jupiter's tidal forces. Over 400 volcanoes paint it in sulfur yellows, white SO₂ frost and Pele's red pyroclastic ring.",
          facts: ["Plumes reach 500 km high", "Tides raise its surface by 100 m"],
          textureNote: "USGS Galileo SSI & Voyager global color mosaic · night-side magma hotspots",
        },
      },
      {
        id: "europa",
        name: "Europa",
        kind: "moon",
        radius: bodyRadius(0.245),
        color: "#d8d2c4",
        map: europaTex,
        normalMap: europaNormalTex,
        normalScale: 0.95,
        orbit: moon(2.25, 3.551, 0.47, 120, 671034),
        rotationHours: 85.2,
        tilt: 0,
        info: {
          type: "Galilean Moon",
          radiusKm: 1560.8,
          mass: "4.80 × 10²² kg",
          distance: "671,000 km from Jupiter",
          year: "3.55 days",
          day: "3.55 days (locked)",
          temp: "−160 °C",
          gravity: "1.31 m/s²",
          moons: "—",
          description:
            "An ice-shelled ocean world crisscrossed by rusty-ochre tectonic lineae and chaos terrain. Beneath the cracked crust lies a saltwater ocean with twice Earth's water.",
          facts: ["Smoothest known surface in the Solar System", "Europa Clipper completed its Earth flyby on 3 Dec 2026 and reaches Jupiter in April 2030"],
          textureNote: "USGS Galileo SSI & Voyager mosaic · NASA PIA19048 true-ice palette",
        },
      },
      {
        id: "ganymede",
        name: "Ganymede",
        kind: "moon",
        radius: bodyRadius(0.413),
        color: "#a89f93",
        map: ganymedeTex,
        normalMap: ganymedeNormalTex,
        normalScale: 1.05,
        orbit: moon(2.85, 7.155, 0.2, 230, 1070412),
        rotationHours: 171.7,
        tilt: 0,
        info: {
          type: "Galilean Moon",
          radiusKm: 2634.1,
          mass: "1.48 × 10²³ kg",
          distance: "1,070,400 km from Jupiter",
          year: "7.15 days",
          day: "7.15 days (locked)",
          temp: "−163 °C",
          gravity: "1.43 m/s²",
          moons: "—",
          description:
            "The largest moon in the Solar System — bigger than Mercury — and the only one with its own magnetic field, featuring dark ancient Galileo Regio, grooved sulci and polar frost shrouds.",
          facts: ["Has a subsurface ocean 100 km deep", "Would be a planet if it orbited the Sun"],
          textureNote: "USGS Galileo SSI & Voyager global mosaic · polar frost & ray-crater color",
        },
      },
      {
        id: "callisto",
        name: "Callisto",
        kind: "moon",
        radius: bodyRadius(0.378),
        color: "#6f6a64",
        map: callistoTex,
        normalMap: callistoNormalTex,
        normalScale: 1.1,
        orbit: moon(3.7, 16.689, 0.19, 300, 1882709),
        rotationHours: 400.5,
        tilt: 0,
        info: {
          type: "Galilean Moon",
          radiusKm: 2410.3,
          mass: "1.08 × 10²³ kg",
          distance: "1,882,700 km from Jupiter",
          year: "16.7 days",
          day: "16.7 days (locked)",
          temp: "−139 °C",
          gravity: "1.24 m/s²",
          moons: "—",
          description: "The most heavily cratered object known — an ancient, dark cocoa-umber crust 4 billion years old speckled with bright icy craters and the multi-ring Valhalla basin.",
          facts: ["Valhalla crater system spans 3,800 km", "Proposed site for a future crewed base"],
          textureNote: "NASA/JPL/USGS Voyager & Galileo mosaic · seamless gap-filled polar/far-side terrain",
        },
      },
    ],
    info: {
      type: "Gas Giant",
      radiusKm: 69911,
      mass: "1.90 × 10²⁷ kg (318 Earths)",
      distance: "5.20 AU · 778.5 million km",
      year: "11.86 years",
      day: "9 h 56 m (fastest spin)",
      temp: "−110 °C (cloud tops)",
      gravity: "24.79 m/s²",
      moons: "115 confirmed",
      description:
        "King of the planets — 2.5× the mass of all other planets combined. The Great Red Spot is a storm larger than Earth that has raged for at least 350 years.",
      facts: [
        "115 moons confirmed as of April 2026; the 4 Galilean moons are modelled here",
        "Its magnetic field is 20,000× stronger than Earth's",
        "Spins so fast its equator bulges 7% wider",
        "Has faint rings made of dust from its moons",
      ],
    },
  },
  {
    id: "saturn",
    name: "Saturn",
    kind: "planet",
    radius: bodyRadius(9.14),
    color: "#e3cf9a",
    map: saturnTex,
    orbit: helio(9.53668, 0.053862, 2.48599, 113.6624, 92.59888, 49.95424, 10755.7),
    rotationHours: 10.656,
    tilt: 26.73,
    atmosphere: {
      color: [0.95, 0.88, 0.7],
      sunset: [1.0, 0.7, 0.4],
      thickness: 0.025,
      intensity: 0.08,
      falloff: 5,
      rim: 0.2,
    },
    ring: { map: saturnRingTex, inner: 1.24, outer: 2.32, opacity: 1.0, tint: [1.0, 0.97, 0.9] },
    moons: [
      {
        id: "titan",
        name: "Titan",
        kind: "moon",
        radius: bodyRadius(0.404),
        color: "#d9a04c",
        map: titanTex,
        orbit: moon(3.4, 15.945, 0.35, 70, 1221870),
        rotationHours: 382.7,
        tilt: 0,
        clouds: {
          map: titanHazeTex,
          opacity: 0.94,
          alphaFromLuminance: false,
          speed: 0.35,
          shadow: false,
          height: 1.018,
        },
        atmosphere: {
          color: [0.98, 0.68, 0.32],
          sunset: [1.0, 0.48, 0.18],
          thickness: 0.14,
          intensity: 0.36,
          falloff: 2.3,
          rim: 0.65,
        },
        info: {
          type: "Saturn's Largest Moon",
          radiusKm: 2574.7,
          mass: "1.35 × 10²³ kg",
          distance: "1,221,870 km from Saturn",
          year: "15.9 days",
          day: "15.9 days (locked)",
          temp: "−179 °C",
          gravity: "1.35 m/s²",
          moons: "—",
          description:
            "Shrouded in thick golden-orange photochemical nitrogen-methane haze with a darker polar hood, Titan hides rivers, dunes and liquid-methane seas beneath its smog.",
          facts: ["Atmosphere is 1.45× denser than Earth's", "NASA's Dragonfly rotorcraft is planned to launch in July 2028 and arrive in late 2034"],
          textureNote: "Cassini ISS 938 nm surface (PIA22770) beneath golden photochemical haze & polar hood",
        },
      },
    ],
    info: {
      type: "Gas Giant",
      radiusKm: 58232,
      mass: "5.68 × 10²⁶ kg (95 Earths)",
      distance: "9.54 AU · 1.43 billion km",
      year: "29.4 years",
      day: "10 h 39 m",
      temp: "−140 °C (cloud tops)",
      gravity: "10.44 m/s²",
      moons: "293 confirmed",
      description:
        "The jewel of the Solar System. Its magnificent rings span 282,000 km yet are mostly just 10 metres thick — made of billions of ice chunks.",
      facts: [
        "293 moons confirmed (mid-2026 JPL list), the most of any planet",
        "Less dense than water — it would float",
        "A hexagonal storm sits on its north pole",
        "Rings cast real-time shadows on the planet in this simulation",
      ],
    },
  },
  {
    id: "uranus",
    name: "Uranus",
    kind: "planet",
    radius: bodyRadius(3.981),
    color: "#8fd3e0",
    map: uranusTex,
    orbit: helio(19.18916, 0.047257, 0.77264, 74.0169, 170.95428, 313.2381, 30685.4),
    rotationHours: 17.24, // positive about tilted north pole (tilt 97.77° gives retrograde spin)
    tilt: 97.77,
    atmosphere: {
      color: [0.6, 0.9, 1.0],
      sunset: [0.5, 0.8, 1.0],
      thickness: 0.04,
      intensity: 0.11,
      falloff: 4,
      rim: 0.35,
    },
    ring: { inner: 1.65, outer: 2.0, opacity: 0.45, tint: [0.6, 0.65, 0.7] },
    info: {
      type: "Ice Giant",
      radiusKm: 25362,
      mass: "8.68 × 10²⁵ kg (14.5 Earths)",
      distance: "19.2 AU · 2.87 billion km",
      year: "84 years",
      day: "17 h 14 m (retrograde)",
      temp: "−224 °C (coldest atmosphere)",
      gravity: "8.87 m/s²",
      moons: "29 confirmed",
      description:
        "Knocked onto its side by an ancient collision, Uranus rolls around the Sun with its poles pointing at it. Each pole gets 42 years of daylight then 42 of night.",
      facts: [
        "Methane in its atmosphere absorbs red light, giving the cyan hue",
        "Has 13 faint, dark rings",
        "Only visited once — by Voyager 2 in 1986",
        "Its 29th known moon, S/2025 U1 (~10 km wide), was spotted by JWST (announced 2025)",
      ],
    },
  },
  {
    id: "neptune",
    name: "Neptune",
    kind: "planet",
    radius: bodyRadius(3.865),
    color: "#4466dd",
    map: neptuneTex,
    orbit: helio(30.0699, 0.00859, 1.77004, 131.7842, 44.96476, 304.87997, 60189.0),
    rotationHours: 16.11,
    tilt: 28.32,
    atmosphere: {
      color: [0.35, 0.5, 1.0],
      sunset: [0.4, 0.6, 1.0],
      thickness: 0.04,
      intensity: 0.12,
      falloff: 4,
      rim: 0.4,
    },
    moons: [
      {
        id: "triton",
        name: "Triton",
        kind: "moon",
        radius: bodyRadius(0.2124),
        color: "#d4c3bc",
        map: tritonTex,
        normalMap: tritonNormalTex,
        normalScale: 0.9,
        orbit: moon(2.6, -5.877, 23, 200, 354759),
        rotationHours: -141.0,
        tilt: 0,
        info: {
          type: "Neptune's Largest Moon",
          radiusKm: 1353.4,
          mass: "2.14 × 10²² kg",
          distance: "354,760 km from Neptune",
          year: "5.88 days (retrograde)",
          day: "5.88 days (locked)",
          temp: "−235 °C",
          gravity: "0.78 m/s²",
          moons: "—",
          description:
            "A captured Kuiper Belt object orbiting backwards, featuring dimpled cantaloupe terrain and a pinkish nitrogen-ice south polar cap streaked by cryovolcanic nitrogen geysers.",
          facts: ["Will one day be torn apart into a ring system", "Only large moon with a retrograde orbit"],
          textureNote: "NASA/JPL Voyager 2 color mosaic (PIA18668) · seamless cantaloupe & cap infill",
        },
      },
    ],
    info: {
      type: "Ice Giant",
      radiusKm: 24622,
      mass: "1.02 × 10²⁶ kg (17 Earths)",
      distance: "30.1 AU · 4.5 billion km",
      year: "164.8 years",
      day: "16 h 6 m",
      temp: "−214 °C",
      gravity: "11.15 m/s²",
      moons: "16 confirmed",
      description:
        "The windiest world — supersonic gusts hit 2,100 km/h. Discovered by mathematics before telescopes in 1846, it has completed just one orbit since.",
      facts: [
        "Radiates 2.6× more heat than it receives from the Sun",
        "It may rain diamonds in its interior",
        "Takes 4 hours for sunlight to arrive",
      ],
    },
  },
  {
    id: "pluto",
    name: "Pluto",
    kind: "dwarf",
    radius: bodyRadius(0.1868),
    color: "#c8b39a",
    map: plutoTex,
    orbit: helio(39.482, 0.25074, 17.4042, 110.5393, 223.3497, 238.63856, 90560),
    rotationHours: -6.387 * 24, // exact sidereal spin period = Charon orbital period (mutual lock)
    tilt: 57.5,
    ambient: 0.012,
    atmosphere: {
      color: [0.6, 0.7, 0.9],
      sunset: [0.6, 0.7, 0.9],
      thickness: 0.05,
      intensity: 0.04,
      falloff: 4,
      rim: 0.1,
    },
    moons: [
      {
        id: "charon",
        name: "Charon",
        kind: "moon",
        radius: bodyRadius(0.0951),
        color: "#9b9590",
        map: charonTex,
        normalMap: charonNormalTex,
        normalScale: 1.1,
        orbit: moon(2.6, -6.387, 0, 90, 19591),
        rotationHours: 153.29,
        tilt: 0,
        info: {
          type: "Pluto's Largest Moon",
          radiusKm: 606,
          mass: "1.59 × 10²¹ kg",
          distance: "19,591 km from Pluto",
          year: "6.39 days",
          day: "6.39 days (mutually locked)",
          temp: "−220 °C",
          gravity: "0.29 m/s²",
          moons: "—",
          description: "Half the size of Pluto — the two form a true binary system. Scarred by the 1,000-km Serenity Chasma canyon belt and topped by the reddish-brown Mordor Macula polar cap.",
          facts: ["Has a dark red polar cap of tholins", "Discovered in 1978"],
          textureNote: "NASA/JHUAPL/SwRI New Horizons mosaic (PIA19866) · Mordor Macula true color",
        },
      },
    ],
    info: {
      type: "Dwarf Planet · Kuiper Belt",
      radiusKm: 1188.3,
      mass: "1.31 × 10²² kg (0.0022 Earths)",
      distance: "39.5 AU avg · 5.9 billion km",
      year: "248 years",
      day: "6.4 Earth days (retrograde)",
      temp: "−229 °C",
      gravity: "0.62 m/s²",
      moons: "5",
      description:
        "A world of nitrogen glaciers and water-ice mountains. Its heart-shaped Sputnik Planitia is a 1,000 km basin of slowly churning ice.",
      facts: [
        "Its orbit crosses inside Neptune's for 20 years at a time",
        "New Horizons flew past in July 2015",
        "Smaller than Earth's Moon",
        "Five moons are known (Charon, Nix, Hydra, Kerberos, Styx); Charon is modelled in 3D here",
      ],
      textureNote: "AI-assisted texture based on New Horizons imagery",
    },
  },
  {
    id: "haumea",
    name: "Haumea",
    kind: "dwarf",
    radius: bodyRadius(0.1224),
    color: "#cfc9c2",
    map: haumeaTex,
    orbit: helio(43.116, 0.1933, 28.2085, 121.7855, 2.2485, 192.06939, 103410),
    rotationHours: 3.915,
    tilt: 20,
    ambient: 0.012,
    info: {
      type: "Dwarf Planet · Kuiper Belt",
      radiusKm: 780,
      mass: "4.0 × 10²¹ kg",
      distance: "43.1 AU · 6.45 billion km",
      year: "284 years",
      day: "3.9 hours (fastest known)",
      temp: "−241 °C",
      gravity: "0.44 m/s²",
      moons: "2 (Hiʻiaka, Namaka)",
      description:
        "Spins so fast it has stretched into an elongated egg shape. Covered in crystalline water ice and circled by a thin ring.",
      facts: ["Named after the Hawaiian goddess of fertility", "First Kuiper Belt object found with a ring"],
      textureNote: "Artist's impression texture",
    },
  },
  {
    id: "makemake",
    name: "Makemake",
    kind: "dwarf",
    radius: bodyRadius(0.112),
    color: "#c47a4d",
    map: makemakeTex,
    orbit: helio(45.5, 0.1576, 29.0225, 79.325, 16.3711, 155.27654, 112022),
    rotationHours: 22.83,
    tilt: 15,
    ambient: 0.012,
    info: {
      type: "Dwarf Planet · Kuiper Belt",
      radiusKm: 715,
      mass: "3.1 × 10²¹ kg",
      distance: "45.4 AU · 6.8 billion km",
      year: "306 years",
      day: "22.8 hours",
      temp: "−239 °C",
      gravity: "0.41 m/s²",
      moons: "1 (MK2)",
      description:
        "A reddish-brown world of frozen methane, ethane and nitrogen. The second-brightest Kuiper Belt object after Pluto.",
      facts: ["Discovered days after Easter 2005 — nicknamed 'Easterbunny'", "Named after the Rapa Nui creator god"],
      textureNote: "Artist's impression texture",
    },
  },
  {
    id: "eris",
    name: "Eris",
    kind: "dwarf",
    radius: bodyRadius(0.1825),
    color: "#d8dde3",
    map: erisTex,
    orbit: helio(67.864, 0.43929, 43.9783, 35.9844, 186.8547, 21.53567, 204200),
    rotationHours: 25.9,
    tilt: 44, // model axial tilt aligned with its ~44°-inclined orbit (Eris obliquity is not yet measured)
    ambient: 0.012,
    info: {
      type: "Dwarf Planet · Scattered Disc",
      radiusKm: 1163,
      mass: "1.66 × 10²² kg (27% more than Pluto)",
      distance: "67.9 AU avg · 10.1 billion km",
      year: "559 years",
      day: "25.9 hours",
      temp: "−243 °C",
      gravity: "0.82 m/s²",
      moons: "1 (Dysnomia)",
      description:
        "The most massive dwarf planet — its discovery in 2005 triggered Pluto's demotion. It passed aphelion in 1977 at 97.5 AU and is currently ~95 AU from the Sun, heading slowly inward.",
      facts: ["Named after the Greek goddess of strife and discord", "Highly reflective methane-frost surface"],
      textureNote: "Artist's impression texture",
    },
  },
];

/* ------------------------------------------------------------------ */
/*  Derived labels — computed from orbit parameters so text never      */
/*  contradicts the simulated motion.                                   */
/* ------------------------------------------------------------------ */

function formatOrbitDistance(aAu: number): string {
  const au = aAu < 1 ? aAu.toFixed(3) : aAu.toFixed(2);
  const mkm = aAu * AU_MILLION_KM;
  const kmText =
    mkm < 1000
      ? `${Number(mkm.toFixed(1))} million km`
      : `${Number((mkm / 1000).toFixed(2))} billion km`;
  const isDwarf = aAu > 35;
  return `${au} AU${isDwarf ? " avg" : ""} · ${kmText}`;
}

function formatOrbitYear(periodDays: number): string {
  if (Math.abs(periodDays - 365.256) < 0.01) return "365.25 days";
  if (periodDays < 1200) {
    return periodDays >= 100 ? `${Math.round(periodDays)} days` : `${Number(periodDays.toFixed(2))} days`;
  }
  const yrs = periodDays / 365.25;
  if (Math.abs(yrs - Math.round(yrs)) < 0.06) return `${Math.round(yrs)} years`;
  if (yrs < 35) return `${Number(yrs.toFixed(2))} years`;
  if (yrs < 100) return `${Number(yrs.toFixed(1))} years`;
  return `${Number(yrs.toFixed(1))} years`;
}

for (const b of BODIES) {
  if (b.orbit.kind === "helio") {
    b.info.distance = formatOrbitDistance(b.orbit.a);
    b.info.year = formatOrbitYear(b.orbit.period);
  }
  for (const m of b.moons ?? []) {
    if (m.orbit.kind !== "moon") continue;
    // Exact synchronous spin + prime-meridian alignment for tidally locked moons so 0° faces parent.
    if (Math.abs(Math.abs(m.rotationHours / 24) - Math.abs(m.orbit.period)) < 0.06) {
      m.rotationHours = m.orbit.period * 24;
      m.spinOffsetDeg = m.orbit.phase + 180;
    }
    m.info.distance = `${Math.round(m.orbit.aKm).toLocaleString("en-US")} km from ${b.name}`;
    const pd = Math.abs(m.orbit.period);
    const retro = m.orbit.period < 0 ? " (retrograde)" : "";
    const dTxt =
      pd < 1
        ? `${Number(pd.toFixed(3))} days`
        : pd < 10
          ? `${Number((Math.round(pd * 100) / 100).toFixed(2))} days`
          : `${Number((Math.round(pd * 10) / 10).toFixed(1))} days`;
    m.info.year = `${dTxt}${retro}`;
    if (m.id === "charon") {
      m.info.day = `${dTxt} (mutually locked)`;
    } else {
      m.info.day = `${dTxt} (tidally locked)`;
    }
  }
}

/** Flat list of all bodies including moons (for UI lists & registries) */
export const ALL_BODIES: BodyData[] = BODIES.flatMap((b) => [b, ...(b.moons ?? [])]);
export const BODY_BY_ID = new Map(ALL_BODIES.map((b) => [b.id, b]));
