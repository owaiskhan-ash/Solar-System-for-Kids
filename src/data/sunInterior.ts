/**
 * Verified Solar Interior Structure Dataset
 * Sources: NASA Marshall Space Flight Center (solarscience.msfc.nasa.gov/interior.shtml)
 *          & NASA Science Sun Facts (science.nasa.gov/sun/facts/).
 * Solar mean radius R_sun = 695,700 km.
 */

export interface SunInteriorLayer {
  index: number;
  id: "fusion_core" | "radiative_zone" | "tachocline" | "convective_zone" | "photosphere";
  name: string;
  shortName: string;
  rMinFrac: number;
  rMaxFrac: number;
  radiusKm: string;
  density: string;
  tempC: string;
  state: string;
  physics: string;
  summary: string;
  color: string;
  pinPos: [number, number, number];
}

export const SUN_MEAN_RADIUS_KM = 695700;

export const SUN_INTERIOR_LAYERS: SunInteriorLayer[] = [
  {
    index: 0,
    id: "fusion_core",
    name: "Fusion Core",
    shortName: "Fusion Core",
    rMinFrac: 0.0,
    rMaxFrac: 0.25,
    radiusKm: "0 – 174,000 km (25% R☉)",
    density: "150 g/cm³ (~10× lead)",
    tempC: "15,000,000 °C",
    state: "Thermonuclear plasma",
    physics: "Hydrogen → Helium proton–proton fusion",
    summary:
      "Crushed to 150 g/cm³ and 15 million °C, the core fuses ~600 million tonnes of hydrogen into helium every second, converting 4 million tonnes directly into pure energy (E = mc²).",
    color: "#e0f2fe",
    pinPos: [0.18, 0.04, 0.28],
  },
  {
    index: 1,
    id: "radiative_zone",
    name: "Radiative Zone",
    shortName: "Radiative",
    rMinFrac: 0.25,
    rMaxFrac: 0.69,
    radiusKm: "174,000 – 487,000 km",
    density: "20 → 0.2 g/cm³",
    tempC: "7M – 2M °C",
    state: "Dense ionized plasma",
    physics: "Photon random walk (~170,000+ yr)",
    summary:
      "Photons bounce endlessly from atom to atom in a slow random walk taking over 170,000 years to escape. Unlike the outer Sun, this zone rotates nearly like a solid body.",
    color: "#fde68a",
    pinPos: [0.46, 0.16, 0.03],
  },
  {
    index: 2,
    id: "tachocline",
    name: "Tachocline",
    shortName: "Tachocline",
    rMinFrac: 0.69,
    rMaxFrac: 0.715,
    radiusKm: "~487,000 km (~30,000 km thin)",
    density: "~0.2 g/cm³",
    tempC: "~2,000,000 °C",
    state: "Magnetic shear layer",
    physics: "Birthplace of the Solar Dynamo",
    summary:
      "Violent rotational shear between the rigidly spinning Radiative Zone and differentially rotating Convective Zone stretches magnetic field lines, driving the 11-year solar cycle.",
    color: "#38bdf8",
    pinPos: [0.64, 0.28, 0.03],
  },
  {
    index: 3,
    id: "convective_zone",
    name: "Convective Zone",
    shortName: "Convective",
    rMinFrac: 0.715,
    rMaxFrac: 0.999,
    radiusKm: "487,000 – 695,200 km",
    density: "0.2 → 2×10⁻⁷ g/cm³",
    tempC: "2M °C → 5,500 °C",
    state: "Boiling plasma columns",
    physics: "Buoyant rising & sinking convection cells",
    summary:
      "Too opaque for radiation alone, giant buoyant columns of superheated plasma boil upward ~200,000 km to the surface, shed light into space, cool, and plunge back down.",
    color: "#fb923c",
    pinPos: [0.04, 0.70, 0.56],
  },
  {
    index: 4,
    id: "photosphere",
    name: "Photosphere",
    shortName: "Photosphere",
    rMinFrac: 0.999,
    rMaxFrac: 1.0,
    radiusKm: "~400–500 km optical surface",
    density: "2×10⁻⁷ g/cm³",
    tempC: "5,500 °C (5,778 K)",
    state: "Visible boiling granules",
    physics: "Sunlight escapes to Earth in 8m 20s",
    summary:
      "The visible golden surface covered in Texas-sized boiling plasma granules (~1,000 km wide) and cooler magnetic sunspots—the final frontier before light races across space.",
    color: "#f97316",
    pinPos: [0.56, 0.84, 0.03],
  },
];
