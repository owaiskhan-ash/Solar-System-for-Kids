import { useMemo } from "react";

export type DiagramKind =
  | "solar_spectral"
  | "solar_mass_share"
  | "solar_layers"
  | "core_fusion"
  | "solar_granulation"
  | "solar_corona_loops"
  | "light_beam"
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
  mercury: [
    { at: 0.05, until: 0.34, tag: "INNERMOST ORBIT", stat: "58M km", title: "Closest to the Sun", detail: "Smallest planet in the Solar System", accent: "#b8b0a8", diagram: "orbit_earth" },
    { at: 0.35, until: 0.69, tag: "EXTREME SWING", stat: "+430° / -180°C", title: "No Atmosphere Shield", detail: "610°C swing between day and night", accent: "#ff9b54", diagram: "temp_swing" },
    { at: 0.70, until: 1.00, tag: "3:2 RESONANCE", stat: "176d Day", title: "Day Longer Than Year", detail: "Solar day is twice its 88-day orbit", accent: "#cbd5e1", diagram: "axial_tilt" },
  ],
  venus: [
    { at: 0.05, until: 0.36, tag: "RUNAWAY GREENHOUSE", stat: "Hottest World", title: "Earth's Twin Gone Wild", detail: "Dense CO₂ clouds trap solar heat", accent: "#f5c77e", diagram: "greenhouse" },
    { at: 0.37, until: 0.70, tag: "SURFACE HEAT", stat: "465 °C", title: "Melts Lead on Contact", detail: "Crushing CO₂ + sulfuric acid blanket", accent: "#ff8c42", diagram: "temp_swing" },
    { at: 0.71, until: 1.00, tag: "RETROGRADE SPIN", stat: "Backward", title: "Sun Rises in the West", detail: "Rotates opposite almost every planet", accent: "#fde68a", diagram: "axial_tilt" },
  ],
  earth: [
    { at: 0.05, until: 0.33, tag: "HABITABLE ZONE", stat: "71% Water", title: "Ocean World of Life", detail: "Only known harbor of life in the cosmos", accent: "#4fa8ff", diagram: "orbit_earth" },
    { at: 0.34, until: 0.68, tag: "MAGNETOSPHERE", stat: "Solar Shield", title: "Deflects Solar Wind", detail: "Protects our atmosphere from stripping", accent: "#38bdf8", diagram: "magnetosphere" },
    { at: 0.69, until: 1.00, tag: "LUNAR STABILIZER", stat: "365.25 d", title: "Steady Axial Tilt", detail: "Our large Moon keeps climate stable", accent: "#93c5fd", diagram: "tides" },
  ],
  mars: [
    { at: 0.05, until: 0.38, tag: "OLYMPUS MONS", stat: "21.9 km High", title: "Tallest Volcano", detail: "Nearly 3× the height of Mount Everest", accent: "#e86a42", diagram: "volcano_scale" },
    { at: 0.39, until: 0.68, tag: "VALLES MARINERIS", stat: "4,000 km", title: "Grand Canyon of Mars", detail: "Stretches across an entire continent", accent: "#f08c5c", diagram: "volcano_scale" },
    { at: 0.69, until: 1.00, tag: "ANCIENT WATER", stat: "Ice Caps", title: "Warmer, Wetter Past", detail: "Dry riverbeds preserve ancient flows", accent: "#7dd3fc", diagram: "temp_swing" },
  ],
  jupiter: [
    { at: 0.05, until: 0.31, tag: "GAS GIANT KING", stat: "10 hr Day", title: "Fastest Planetary Spin", detail: "More massive than all other planets combined", accent: "#e0a96d", diagram: "supersonic_wind" },
    { at: 0.32, until: 0.64, tag: "GREAT RED SPOT", stat: "> 1.3× Earth", title: "Centuries-Old Storm", detail: "Anticyclonic super-vortex wider than Earth", accent: "#e06d53", diagram: "storm_spot" },
    { at: 0.65, until: 1.00, tag: "METALLIC HYDROGEN", stat: "Strongest Field", title: "Liquid Metal Dynamo", detail: "Crushing pressure powers a giant magnetosphere", accent: "#7dd3fc", diagram: "magnetosphere" },
  ],
  saturn: [
    { at: 0.05, until: 0.48, tag: "CRYSTALLINE RINGS", stat: "280,000 km", title: "Razor-Thin Ice Disk", detail: "280k km wide yet only tens of meters thick", accent: "#e8d29c", diagram: "ring_plane" },
    { at: 0.49, until: 0.74, tag: "LOWEST DENSITY", stat: "0.69 g/cm³", title: "Lighter Than Water", detail: "Supersonic winds race along its equator", accent: "#f3e3b8", diagram: "supersonic_wind" },
    { at: 0.75, until: 1.00, tag: "NORTH POLE JET", stat: "6-Sided", title: "Hexagonal Storm", detail: "Standing jet stream locked over the pole", accent: "#93c5fd", diagram: "storm_spot" },
  ],
  uranus: [
    { at: 0.05, until: 0.45, tag: "EXTREME TILT", stat: "98° Sideways", title: "Rolling Ice Giant", detail: "Tinted pale cyan by atmospheric methane", accent: "#7ee8fa", diagram: "axial_tilt" },
    { at: 0.46, until: 1.00, tag: "POLAR SEASONS", stat: "42 yr Daylight", title: "84-Year Solar Orbit", detail: "42 yrs of sun, 42 yrs of night per pole", accent: "#a5f3fc", diagram: "orbit_earth" },
  ],
  neptune: [
    { at: 0.05, until: 0.36, tag: "OUTERMOST MAJOR", stat: "4.5B km", title: "Deep Azure Ice Giant", detail: "30× farther from the Sun than Earth", accent: "#4b7bec", diagram: "orbit_earth" },
    { at: 0.37, until: 0.72, tag: "FASTEST WINDS", stat: "2,100 km/h", title: "Supersonic Storms", detail: "Driven by internal planetary heat", accent: "#60a5fa", diagram: "supersonic_wind" },
    { at: 0.73, until: 1.00, tag: "RETROGRADE MOON", stat: "165 yr Orbit", title: "Accompanied by Triton", detail: "Triton orbits backward around Neptune", accent: "#93c5fd", diagram: "tides" },
  ],
  moon: [
    { at: 0.05, until: 0.45, tag: "TIDALLY LOCKED", stat: "384,000 km", title: "Same Face Always", detail: "Drives ocean tides & stabilizes Earth's tilt", accent: "#d8dee9", diagram: "tides" },
    { at: 0.46, until: 1.00, tag: "APOLLO LEGACY", stat: "12 Astronauts", title: "1969 – 1972", detail: "Explored volcanic maria and highlands", accent: "#e2e8f0", diagram: "orbit_earth" },
  ],
  iss: [
    { at: 0.05, until: 0.54, tag: "LOW EARTH ORBIT", stat: "27,600 km/h", title: "16 Sunrises Daily", detail: "Circling 400 km above Earth's surface", accent: "#38bdf8", diagram: "orbit_earth" },
    { at: 0.55, until: 1.00, tag: "ORBITAL LAB", stat: "Since 2000", title: "5 Space Agencies", detail: "Continuously inhabited microgravity outpost", accent: "#7dd3fc", diagram: "deep_probe" },
  ],
  hubble: [
    { at: 0.05, until: 0.52, tag: "ABOVE ATMOSPHERE", stat: "2.4m Mirror", title: "UV · Visible · IR", detail: "Zero atmospheric blur since 1990", accent: "#60a5fa", diagram: "light_beam" },
    { at: 0.53, until: 1.00, tag: "COSMIC MILESTONES", stat: "13.8B yr", title: "Pillars of Creation", detail: "Pinpointed cosmic age & black holes", accent: "#93c5fd", diagram: "deep_probe" },
  ],
  jwst: [
    { at: 0.05, until: 0.55, tag: "L2 LAGRANGE POINT", stat: "6.5m Gold Mirror", title: "5-Layer Sunshield", detail: "Stationed 1.5M km from Earth in deep cold", accent: "#facc15", diagram: "ring_plane" },
    { at: 0.56, until: 1.00, tag: "DEEP INFRARED", stat: "First Galaxies", title: "Exoplanet Atmospheres", detail: "Peers through cosmic dust to dawn of time", accent: "#fde047", diagram: "light_beam" },
  ],
  voyager: [
    { at: 0.05, until: 0.56, tag: "INTERSTELLAR SPACE", stat: "24B+ km", title: "Farthest Human Craft", detail: "Cruising beyond the heliopause since 1977", accent: "#fbbf24", diagram: "deep_probe" },
    { at: 0.57, until: 1.00, tag: "GOLDEN RECORD", stat: "Pale Blue Dot", title: "Message to the Stars", detail: "Iconic portrait of Earth from 6B km away", accent: "#fde68a", diagram: "light_beam" },
  ],
  parker: [
    { at: 0.05, until: 0.50, tag: "CARBON HEAT SHIELD", stat: "1,300 °C", title: "Touching the Sun", detail: "Dives straight through the solar corona", accent: "#fb923c", diagram: "solar_corona_loops" },
    { at: 0.51, until: 1.00, tag: "SPEED RECORD", stat: "700,000 km/h", title: "Fastest Craft Ever", detail: "Unraveling how solar wind accelerates", accent: "#fdba74", diagram: "supersonic_wind" },
  ],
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
};

/**
 * Large, crisp, self-explanatory 148x92 animated 2D visual infographics (SMIL + SVG)
 * designed so every scientific phenomenon is immediately understood at a glance.
 */
function ExplainerAnimation({ kind, accent }: { kind: DiagramKind; accent: string }) {
  const lbl = "fill-white/75 font-mono text-[7.5px] uppercase tracking-[0.11em]";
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
            <animate attributeName="width" values="18;120;120" keyTimes="0;0.38;1" dur="3.4s" repeatCount="indefinite" />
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
}

interface VoiceVisualCardProps {
  focusId: string | null;
  liveTime: number;
  duration: number;
  usingAudio: boolean;
  text: string | null;
}

/**
 * Wide, dead-center Apple Liquid Glass visual explainer card with a large
 * self-explanatory 2D animated infographic stage synced to Kore's narration.
 * Positioned via inset-x-0 mx-auto so it never jumps horizontally during entrance.
 */
export function VoiceVisualCard({ focusId, liveTime, duration, usingAudio, text }: VoiceVisualCardProps) {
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
      className="hud-panel vg-accent-card pointer-events-none fixed inset-x-0 top-[68px] z-30 mx-auto flex w-[min(492px,calc(100vw-24px))] items-center gap-4 overflow-hidden px-4 py-3.5 animate-[fadeIn_300ms_cubic-bezier(0.22,1,0.36,1)]"
    >
      {/* Large 2D Animated Explainer Stage */}
      <div className="flex h-[94px] w-[150px] shrink-0 items-center justify-center overflow-hidden rounded-[18px] border border-white/15 bg-black/42 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
        <ExplainerAnimation kind={cue.diagram} accent={cue.accent} />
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
