import { create } from "zustand";
import sunVoiceWebm from "@/assets/sun_voice.webm";
import { hasExternalAssets } from "@/lib/assets";

/**
 * SOL AI Voice Engine — Studio-mastered futuristic female voice (Kore)
 * with Stereo widening, subtle ping-pong Echo, and Hall reverb FX.
 *
 * Covers 36 voiced objects (Sun, 8 Planets, 10 Moons, 11 Telescopes/ISS, 6 Probes).
 * - Waits 2.0 seconds after selecting an object so the camera finishes flying to it.
 * - Supports Pause / Resume, Rewind 5 seconds, Scrubbing, and Stop.
 * - Uses a single persistent gesture-unlocked HTMLAudioElement for reliable side-menu & 3D clicks.
 */

export const DEFAULT_NARRATION_DELAY_MS = 2000;

export interface VoiceEntry {
  label: string;
  mp3Url: string;
  inlineUrl?: string;
  fallbackText: string;
}

export const VOICE_SCRIPTS: Record<string, VoiceEntry> = {
  /* ---------- Star ---------- */
  sun: {
    label: "Sun · Sol",
    mp3Url: "/audio/sun.mp3",
    inlineUrl: sunVoiceWebm,
    fallbackText:
      "Initializing solar telemetry. You are observing Sol, a G2V main-sequence yellow dwarf star containing 99.86 percent of the entire Solar System's mass. At its core, temperatures reach 15 million Kelvin, fusing roughly 600 million metric tons of hydrogen into helium every single second. Its surface photosphere glows at 5,772 Kelvin, while superheated magnetic loops drive a million-degree corona far into space. Light forged in this star travels across 150 million kilometers to reach Earth in 8 minutes and 20 seconds.",
  },

  /* ---------- Planets ---------- */
  mercury: {
    label: "Mercury",
    mp3Url: "/audio/mercury.mp3",
    fallbackText:
      "Planetary telemetry locked on Mercury. The innermost and smallest planet in the Solar System, orbiting just 58 million kilometers from the Sun. With virtually no atmosphere to retain heat, its heavily cratered iron-rich surface swings from 430 degrees Celsius in daylight to minus 180 degrees at night. A single solar day on Mercury lasts 176 Earth days, twice as long as its 88-day year.",
  },
  venus: {
    label: "Venus",
    mp3Url: "/audio/venus.mp3",
    fallbackText:
      "Planetary telemetry locked on Venus. Nearly identical to Earth in size, yet transformed by a runaway greenhouse effect into the hottest world in the Solar System. Its crushing carbon dioxide atmosphere and sulfuric acid clouds trap heat at 465 degrees Celsius, hot enough to melt lead. Uniquely, Venus rotates backward on its axis, meaning the Sun rises in the west and sets in the east.",
  },
  earth: {
    label: "Earth",
    mp3Url: "/audio/earth.mp3",
    fallbackText:
      "Planetary telemetry locked on Earth. The third world from the Sun and the only known harbor of life in the cosmos. Liquid water covers 71 percent of its dynamic crust, shielded by a nitrogen-oxygen atmosphere and a protective magnetic field deflecting the solar wind. Stabilized by its unusually large Moon, Earth completes one orbit every 365.25 days.",
  },
  mars: {
    label: "Mars",
    mp3Url: "/audio/mars.mp3",
    fallbackText:
      "Planetary telemetry locked on Mars, the Red Planet. Colored by iron oxide dust across vast basaltic plains, Mars hosts Olympus Mons, the tallest volcano in the Solar System, and Valles Marineris, a canyon stretching 4,000 kilometers. Ancient dry riverbeds and polar ice caps preserve evidence of a warmer, wetter past billions of years ago.",
  },
  jupiter: {
    label: "Jupiter",
    mp3Url: "/audio/jupiter.mp3",
    fallbackText:
      "Planetary telemetry locked on Jupiter. The largest planet in the Solar System, more massive than all other worlds combined. Rapidly spinning once every 10 hours, its hydrogen and helium atmosphere is sculpted into fierce zonal cloud bands and the Great Red Spot, a centuries-old anticyclonic storm wider than Earth. Deep inside, crushing pressure turns hydrogen into a liquid metal, generating the strongest planetary magnetic field in the Solar System.",
  },
  saturn: {
    label: "Saturn",
    mp3Url: "/audio/saturn.mp3",
    fallbackText:
      "Planetary telemetry locked on Saturn. Crowned by an expansive ring system spanning 280,000 kilometers across, yet averaging just tens of meters thick, composed of billions of crystalline water-ice particles. A gas giant less dense than liquid water, Saturn drives supersonic equatorial winds and a mysterious six-sided hexagonal jet stream locked over its north pole.",
  },
  uranus: {
    label: "Uranus",
    mp3Url: "/audio/uranus.mp3",
    fallbackText:
      "Planetary telemetry locked on Uranus. An ice giant tinted pale cyan by atmospheric methane, rotating almost completely on its side with an extreme axial tilt of 98 degrees. As it orbits the Sun every 84 years, each pole endures 42 years of continuous sunlight followed by 42 years of darkness, surrounded by faint dark rings and 28 known moons.",
  },
  neptune: {
    label: "Neptune",
    mp3Url: "/audio/neptune.mp3",
    fallbackText:
      "Planetary telemetry locked on Neptune. The outermost major planet, orbiting 4.5 billion kilometers from the Sun. Driven by internal heat, its deep azure atmosphere unleashes the fastest sustained winds in the Solar System, exceeding 2,100 kilometers per hour. Neptune completes one orbit every 165 Earth years, accompanied by its retrograde moon Triton.",
  },

  /* ---------- Moons ---------- */
  moon: {
    label: "Moon",
    mp3Url: "/audio/moon.mp3",
    fallbackText:
      "Lunar telemetry locked on the Moon. Earth's only natural satellite, orbiting 384,000 kilometers away. Tidally locked so the same cratered hemisphere always faces Earth, its gravitational pull drives our ocean tides and stabilizes Earth's axial tilt. Twelve Apollo astronauts walked across its ancient volcanic maria and highlands between 1969 and 1972.",
  },
  phobos: {
    label: "Phobos",
    mp3Url: "/audio/phobos.mp3",
    fallbackText:
      "Lunar telemetry locked on Phobos, the larger and inner moon of Mars. Measuring just 22 kilometers across, it skims only 6,000 kilometers above the Martian surface, completing an orbit faster than Mars rotates. Dominated by the 9-kilometer Stickney crater, Phobos is slowly spiraling inward and will eventually shatter into a planetary ring.",
  },
  deimos: {
    label: "Deimos",
    mp3Url: "/audio/deimos.mp3",
    fallbackText:
      "Lunar telemetry locked on Deimos, the smaller outer moon of Mars. Spanning roughly 12 kilometers across, its dark carbon-rich surface is smoothed by a thick blanket of fine regolith that fills older craters. Unlike Phobos, Deimos orbits far enough out to slowly drift away from Mars over millions of years.",
  },
  io: {
    label: "Io",
    mp3Url: "/audio/io.mp3",
    fallbackText:
      "Lunar telemetry locked on Io, the innermost Galilean moon of Jupiter and the most volcanically active world in the Solar System. Flexed relentlessly by Jupiter's tidal gravity, over 400 active volcanoes coat its yellow-orange plains in sulfur and silicate lava, launching plumes hundreds of kilometers into space.",
  },
  europa: {
    label: "Europa",
    mp3Url: "/audio/europa.mp3",
    fallbackText:
      "Lunar telemetry locked on Europa, an icy Galilean moon of Jupiter. Beneath its smooth, fractured water-ice crust lies a global salty subsurface ocean warmed by tidal heating, holding more than twice the liquid water of all Earth's oceans combined. Europa stands as one of the prime targets in the search for extraterrestrial life.",
  },
  ganymede: {
    label: "Ganymede",
    mp3Url: "/audio/ganymede.mp3",
    fallbackText:
      "Lunar telemetry locked on Ganymede, the largest moon in the Solar System — even bigger than the planet Mercury. Orbiting Jupiter every 7 days, Ganymede is the only known moon to generate its own intrinsic magnetic field, creating glowing auroras above its ancient dark terrain and bright grooved ice plains.",
  },
  callisto: {
    label: "Callisto",
    mp3Url: "/audio/callisto.mp3",
    fallbackText:
      "Lunar telemetry locked on Callisto, the outermost Galilean moon of Jupiter. Its dark ice-and-rock crust is the oldest and most heavily cratered surface in the Solar System, preserving impacts from over 4 billion years ago, including the vast multi-ring Valhalla basin. Far outside Jupiter's intense radiation belts, Callisto may still harbor a deep subsurface ocean.",
  },
  titan: {
    label: "Titan",
    mp3Url: "/audio/titan.mp3",
    fallbackText:
      "Lunar telemetry locked on Titan, Saturn's largest moon and the only moon in the Solar System shrouded in a dense golden nitrogen atmosphere. At minus 179 degrees Celsius, liquid methane and ethane fall as rain, carving rivers and feeding vast hydrocarbon seas across its icy surface.",
  },
  triton: {
    label: "Triton",
    mp3Url: "/audio/triton.mp3",
    fallbackText:
      "Lunar telemetry locked on Triton, Neptune's largest moon and the only major moon orbiting backward relative to its planet's rotation — strong evidence it is a captured Kuiper Belt object. At minus 235 degrees Celsius, nitrogen geysers erupt from its cantaloupe-textured icy crust into a tenuous atmosphere.",
  },
  charon: {
    label: "Charon",
    mp3Url: "/audio/charon.mp3",
    fallbackText:
      "Lunar telemetry locked on Charon, the largest moon of Pluto. Spanning half Pluto's diameter, the two worlds are mutually tidally locked, orbiting a shared center of mass in empty space like a binary system. Charon's icy crust is scarred by a 1,000-kilometer canyon belt and crowned by a reddish polar cap called Mordor Macula.",
  },

  /* ---------- Telescopes & Satellites / ISS ---------- */
  iss: {
    label: "ISS",
    mp3Url: "/audio/iss.mp3",
    fallbackText:
      "Orbital telemetry locked on the International Space Station. Humanity's permanent microgravity laboratory, circling 400 kilometers above Earth at 27,600 kilometers per hour — completing 16 sunrises and sunsets every day. Continuously inhabited since November 2000, it unites five partner space agencies in orbital science.",
  },
  hubble: {
    label: "Hubble",
    mp3Url: "/audio/hubble.mp3",
    fallbackText:
      "Observatory telemetry locked on the Hubble Space Telescope. Launched into low Earth orbit in 1990, its 2.4-meter mirror operates above Earth's blurring atmosphere, capturing ultraviolet, visible, and near-infrared light. Over three decades, Hubble pinpointed the age of the universe, revealed supermassive black holes, and photographed the iconic Pillars of Creation.",
  },
  jwst: {
    label: "James Webb",
    mp3Url: "/audio/jwst.mp3",
    fallbackText:
      "Observatory telemetry locked on the James Webb Space Telescope. Stationed 1.5 million kilometers from Earth at the Sun-Earth L2 Lagrange point, its 6.5-meter gold-coated beryllium mirror is shielded by a five-layer tennis-court-sized sunshield. Observing in deep infrared, Webb peers back to the universe's earliest galaxies and analyzes exoplanet atmospheres.",
  },
  kepler: {
    label: "Kepler",
    mp3Url: "/audio/kepler.mp3",
    fallbackText:
      "Observatory telemetry locked on the Kepler Space Telescope. Trailing Earth in a heliocentric orbit, Kepler stared continuously at over 150,000 stars, detecting tiny periodic dips in starlight as planets crossed in front of them. Its mission discovered more than 2,600 exoplanets, proving that planets outnumber stars in the Milky Way.",
  },
  chandra: {
    label: "Chandra",
    mp3Url: "/audio/chandra.mp3",
    fallbackText:
      "Observatory telemetry locked on the Chandra X-ray Observatory. Following a high elliptical orbit reaching a third of the way to the Moon, its four nested grazing-incidence mirrors focus high-energy X-rays from black hole accretion disks, pulsar wind nebulae, supernova remnants, and hot galaxy clusters.",
  },
  spitzer: {
    label: "Spitzer",
    mp3Url: "/audio/spitzer.mp3",
    fallbackText:
      "Observatory telemetry locked on the Spitzer Space Telescope. Cryogenically cooled to just above absolute zero in an Earth-trailing solar orbit, Spitzer pierced dense cosmic dust clouds in infrared light. It revealed star-forming nurseries, mapped the Milky Way's spiral arms, and helped discover the seven Earth-sized exoplanets orbiting TRAPPIST-1.",
  },
  fermi: {
    label: "Fermi",
    mp3Url: "/audio/fermi.mp3",
    fallbackText:
      "Observatory telemetry locked on the Fermi Gamma-ray Space Telescope. Sweeping the entire sky every 3 hours from low Earth orbit, Fermi tracks the most violent phenomena in the universe — gamma-ray bursts, blazar jets, spinning pulsars, and the colossal Fermi Bubbles towering above the Milky Way's core.",
  },
  roman: {
    label: "Roman",
    mp3Url: "/audio/roman.mp3",
    fallbackText:
      "Observatory telemetry locked on the Nancy Grace Roman Space Telescope. Equipped with a 2.4-meter mirror matching Hubble's sharpness across a field of view 100 times wider, Roman surveys billions of galaxies from the Sun-Earth L2 point to probe dark energy, dark matter, and rogue exoplanets.",
  },
  soho: {
    label: "SOHO",
    mp3Url: "/audio/soho.mp3",
    fallbackText:
      "Observatory telemetry locked on SOHO, the Solar and Heliospheric Observatory. Positioned 1.5 million kilometers sunward at the L1 Lagrange point, SOHO keeps an uninterrupted watch on the Sun's interior vibrations, corona, and coronal mass ejections — while also discovering over 5,000 sungrazing comets.",
  },
  tess: {
    label: "TESS",
    mp3Url: "/audio/tess.mp3",
    fallbackText:
      "Observatory telemetry locked on TESS, the Transiting Exoplanet Survey Satellite. Locked in a stable two-to-one resonant orbit with the Moon, its four wide-field cameras scan nearly the entire sky for bright nearby stars, hunting small rocky exoplanets ideal for atmospheric study by James Webb.",
  },
  wmap: {
    label: "WMAP",
    mp3Url: "/audio/wmap.mp3",
    fallbackText:
      "Observatory telemetry locked on WMAP, the Wilkinson Microwave Anisotropy Probe. Operating at the Sun-Earth L2 point, WMAP measured minute temperature fluctuations in the Cosmic Microwave Background — the ancient afterglow of the Big Bang — pinning down the age of the universe to 13.8 billion years.",
  },

  /* ---------- Deep Space Probes ---------- */
  voyager: {
    label: "Voyager 1",
    mp3Url: "/audio/voyager.mp3",
    fallbackText:
      "Deep space telemetry locked on Voyager 1. Launched in 1977, Voyager 1 is the farthest human-made object from Earth, cruising through interstellar space beyond the heliopause at over 24 billion kilometers away. Carrying the Golden Record, it captured the iconic Pale Blue Dot portrait of Earth before leaving the Solar System.",
  },
  cassini: {
    label: "Cassini",
    mp3Url: "/audio/cassini.mp3",
    fallbackText:
      "Deep space telemetry locked on Cassini-Huygens. For 13 years in orbit around Saturn, Cassini unveiled the intricate dynamics of the rings, discovered icy water geysers erupting from Enceladus, and deployed the Huygens lander onto the hydrocarbon shores of Titan before its Grand Finale plunge into Saturn's atmosphere.",
  },
  juno: {
    label: "Juno",
    mp3Url: "/audio/juno.mp3",
    fallbackText:
      "Deep space telemetry locked on Juno. Powered by three massive solar arrays in a looping polar orbit around Jupiter, Juno peers beneath the gas giant's swirling ammonia clouds using microwave and gravity sensors. It has mapped Jupiter's chaotic polar cyclones, fuzzy dilute core, and dazzling ultraviolet auroras.",
  },
  newhorizons: {
    label: "New Horizons",
    mp3Url: "/audio/newhorizons.mp3",
    fallbackText:
      "Deep space telemetry locked on New Horizons. The fastest spacecraft ever launched from Earth, racing nearly 5 billion kilometers to perform the first flyby of Pluto and Charon in 2015 — revealing nitrogen glaciers and water-ice mountains — before exploring the ancient Kuiper Belt contact binary Arrokoth.",
  },
  parker: {
    label: "Parker Solar Probe",
    mp3Url: "/audio/parker.mp3",
    fallbackText:
      "Deep space telemetry locked on Parker Solar Probe. Shielded by a carbon-composite heat shield enduring over 1,300 degrees Celsius, Parker dives straight through the Sun's outer corona — becoming the fastest human-made object in history at nearly 700,000 kilometers per hour to unravel how the solar wind accelerates.",
  },
  galileo: {
    label: "Galileo",
    mp3Url: "/audio/galileo.mp3",
    fallbackText:
      "Deep space telemetry locked on Galileo. The first spacecraft to orbit Jupiter, studying the Jovian system for nearly 8 years and releasing an atmospheric entry probe into its clouds. Galileo discovered strong evidence of Europa's global subsurface saltwater ocean, Ganymede's magnetic field, and Io's relentless silicate volcanism.",
  },

  /* ---------- Dwarf Planets ---------- */
  ceres: {
    label: "Ceres",
    mp3Url: "/audio/ceres.mp3",
    fallbackText:
      "Dwarf planet telemetry locked on Ceres. Orbiting inside the main asteroid belt between Mars and Jupiter, Ceres is the only dwarf planet in the inner solar system and makes up nearly a third of the belt's total mass. NASA's Dawn spacecraft revealed bright sodium carbonate salt deposits inside Occator Crater, pointing to a salty briny ocean that once flowed beneath its cratered icy crust.",
  },
  pluto: {
    label: "Pluto",
    mp3Url: "/audio/pluto.mp3",
    fallbackText:
      "Dwarf planet telemetry locked on Pluto. Orbiting in the icy Kuiper Belt nearly 6 billion kilometers from the Sun, Pluto surprised astronomers during New Horizons' flyby with a surprisingly active geology. A vast heart-shaped glacier of convecting nitrogen ice called Sputnik Planitia sits beside towering mountains of water ice as hard as rock, all beneath a delicate blue haze of nitrogen and methane.",
  },
  haumea: {
    label: "Haumea",
    mp3Url: "/audio/haumea.mp3",
    fallbackText:
      "Dwarf planet telemetry locked on Haumea. One of the fastest-spinning large bodies in the solar system, Haumea completes a full rotation in less than 4 hours, stretching itself into a sleek, elongated ellipsoid shaped like a cosmic rugby ball. Coated in bright crystalline water ice, this distant Kuiper Belt world is also encircled by its own slender ring system and two small moons.",
  },
  makemake: {
    label: "Makemake",
    mp3Url: "/audio/makemake.mp3",
    fallbackText:
      "Dwarf planet telemetry locked on Makemake. Named after the creator deity of Rapa Nui, Makemake is the second-brightest object in the Kuiper Belt after Pluto, completing one distant orbit around the Sun every 306 Earth years. Its reddish-brown frozen surface is blanketed in pellets of methane and ethane ice at temperatures plummeting to minus 240 degrees Celsius.",
  },
  eris: {
    label: "Eris",
    mp3Url: "/audio/eris.mp3",
    fallbackText:
      "Dwarf planet telemetry locked on Eris. Orbiting in the far scattered disk up to 14 billion kilometers from the Sun, Eris is one of the most massive known dwarf planets, rivaling Pluto in size yet significantly denser and rockier. Its highly reflective surface gleams like fresh snow from frozen nitrogen and methane, taking 559 Earth years to complete a single orbit alongside its moon Dysnomia.",
  },

  /* ---------- Comets & Interstellar Visitors ---------- */
  halley: {
    label: "Halley's Comet",
    mp3Url: "/audio/halley.mp3",
    fallbackText:
      "Halley's Comet telemetry locked. This famous short-period comet is a dark, peanut-shaped mountain of ice and primordial dust left over from the birth of the solar system, returning to the inner planets roughly every 76 years. As it plunges toward the Sun, solar heat vaporizes its frozen surface into a glowing coma and two sweeping tails: a curved white dust tail and a razor-straight blue ion tail pushed directly away by the solar wind.",
  },
  oumuamua: {
    label: "'Oumuamua",
    mp3Url: "/audio/oumuamua.mp3",
    fallbackText:
      "Interstellar visitor telemetry locked. Oumuamua, meaning scout from afar in Hawaiian, is the first confirmed object ever detected passing through our solar system from another star. Tumbling end over end on a hyperbolic trajectory, this elongated, reddish body sped past the Sun far too fast to be captured by solar gravity, accelerating slightly as it departed back into the darkness of interstellar space.",
  },

  /* ---------- Deep Space Singularities & Remnants ---------- */
  "deep:blackhole": {
    label: "Black Hole · Singularity",
    mp3Url: "/audio/blackhole.mp3",
    fallbackText:
      "Entering deep space singularity telemetry. You are approaching a supermassive black hole, a region of spacetime where gravity is so extreme that not even light can escape beyond the event horizon. Surrounding the dark shadow is a glowing accretion disk of superheated plasma spiraling at relativistic speeds, warped by gravitational lensing so you can see both the front and the back of the disk at once. Near the photon sphere, light itself orbits in unstable rings before plunging inward forever.",
  },
  "deep:magnetar": {
    label: "Magnetar · SGR 1806-20",
    mp3Url: "/audio/magnetar.mp3",
    fallbackText:
      "Deep space alert. Magnetar telemetry locked. A magnetar is an ultra-dense neutron star forged in a supernova, packing more mass than our Sun into a sphere only 20 kilometers wide, with a magnetic field a quadrillion times stronger than Earth's. Twisting magnetic flux tubes stress its solid iron crust until it fractures in violent starquakes, unleashing bursts of X-rays and gamma rays bright enough to outshine an entire galaxy for a fraction of a second.",
  },
  "deep:pulsar": {
    label: "Pulsar · Cosmic Lighthouse",
    mp3Url: "/audio/pulsar.mp3",
    fallbackText:
      "Deep space telemetry acquired. This is a rapidly rotating pulsar, a magnetized neutron star spinning up to hundreds of times every second. Twin beams of intense electromagnetic radiation blast outward from its magnetic poles, sweeping across space like a cosmic lighthouse. Each time a beam flashes past Earth, radio telescopes detect a rhythmic pulse more precise than an atomic clock, while a turbulent wind nebula glows around its light cylinder.",
  },
  /* ---------- 3D Size Comparison Mode (100% Size & Mind-Boggling Scale Facts) ---------- */
  "compare:sun": {
    label: "Sun · 109× Earth",
    mp3Url: "/audio/compare_sun.mp3",
    fallbackText:
      "Scale telemetry locked on the Sun. Measuring 1.39 million kilometers across, you could line up 109 Earths straight across its glowing face. Inside its volume, 1.3 million Earths could fit, or nearly one thousand Jupiters. Mind-boggling fact: even if you piled all eight planets, every moon, and every asteroid together, the Sun would still outweigh them 700 times over!",
  },
  "compare:jupiter": {
    label: "Jupiter · 11.2× Earth",
    mp3Url: "/audio/compare_jupiter.mp3",
    fallbackText:
      "Scale telemetry locked on Jupiter, the undisputed giant of planets. At 142,984 kilometers wide, eleven Earths fit side by side across its equator, and 1,321 Earths could fit inside its volume. Mind-boggling fact: Jupiter spins so fast that its middle bulges outward by 9,276 kilometers, almost the entire width of Earth!",
  },
  "compare:saturn": {
    label: "Saturn · 9.5× Earth",
    mp3Url: "/audio/compare_saturn.mp3",
    fallbackText:
      "Scale telemetry locked on Saturn. Its body is 120,536 kilometers across, nine and a half times wider than Earth, holding 764 Earths inside. Mind-boggling fact: Saturn's rings stretch 282,000 kilometers wide, nearly three-quarters the distance from Earth to our Moon, yet average thinner than a three-story house!",
  },
  "compare:uranus": {
    label: "Uranus · 4.0× Earth",
    mp3Url: "/audio/compare_uranus.mp3",
    fallbackText:
      "Scale telemetry locked on Uranus. Spanning 51,118 kilometers across, this tilted ice giant is four times wider than Earth and could swallow 63 Earths inside. Mind-boggling fact: Uranus is actually wider than Neptune by nearly 1,600 kilometers, yet Neptune is heavier, making Uranus the lighter, puffier twin!",
  },
  "compare:neptune": {
    label: "Neptune · 3.9× Earth",
    mp3Url: "/audio/compare_neptune.mp3",
    fallbackText:
      "Scale telemetry locked on Neptune. At 49,528 kilometers across, nearly four Earths fit across its waist and 58 Earths fit inside its volume. Mind-boggling fact: even though Neptune is slightly smaller in diameter than Uranus, it packs 18 percent more mass, making it the densest giant planet in the Solar System!",
  },
  "compare:earth": {
    label: "Earth · 1.0× Scale",
    mp3Url: "/audio/compare_earth.mp3",
    fallbackText:
      "Scale telemetry locked on Earth, our cosmic measuring stick. Measuring 12,756 kilometers across, Earth is the largest and densest rocky planet in the Solar System. Mind-boggling fact: if you shrank Earth down to the size of a smooth billiard ball, Mount Everest and the deepest ocean trench would feel smoother than the finest sandpaper!",
  },
  "compare:venus": {
    label: "Venus · 0.95× Earth",
    mp3Url: "/audio/compare_venus.mp3",
    fallbackText:
      "Scale telemetry locked on Venus, Earth's almost-exact size twin. At 12,104 kilometers wide, Venus is 95 percent of Earth's diameter and 86 percent of its volume. Mind-boggling fact: because Venus spins so slowly, it barely bulges at all, making it the most nearly perfect sphere of any planet in the Solar System!",
  },
  "compare:mars": {
    label: "Mars · 0.53× Earth",
    mp3Url: "/audio/compare_mars.mp3",
    fallbackText:
      "Scale telemetry locked on Mars. Measuring 6,792 kilometers across, Mars is just 53 percent as wide as Earth, and nearly seven Marses could fit inside Earth's volume. Mind-boggling fact: because Mars has no oceans, its total dry land area equals almost all of Earth's continents combined, plus a volcano nearly three times taller than Mount Everest!",
  },
  "compare:mercury": {
    label: "Mercury · 0.38× Earth",
    mp3Url: "/audio/compare_mercury.mp3",
    fallbackText:
      "Scale telemetry locked on Mercury, the smallest major planet. At 4,881 kilometers wide, it is just 38 percent of Earth's diameter, meaning eighteen Mercuries fit inside Earth. Mind-boggling fact: Mercury is actually smaller than two moons, Ganymede and Titan, yet its giant iron core makes it more than twice as heavy!",
  },
  "compare:moon": {
    label: "Moon · 0.27× Earth",
    mp3Url: "/audio/compare_moon.mp3",
    fallbackText:
      "Scale telemetry locked on Earth's Moon. At 3,476 kilometers wide, it is just 27 percent of Earth's width, about the width of Australia, and 49 Moons fit inside Earth. Mind-boggling fact: every single other planet in the Solar System could fit side by side inside the space between Earth and the Moon!",
  },
  "compare:ganymede": {
    label: "Ganymede · 0.41× Earth",
    mp3Url: "/audio/compare_ganymede.mp3",
    fallbackText:
      "Scale telemetry locked on Ganymede, the largest moon in the Solar System. At 5,262 kilometers wide, it is 8 percent larger than the planet Mercury and over 50 percent wider than Earth's Moon. Mind-boggling fact: if Ganymede orbited the Sun directly instead of Jupiter, it would easily be classified as a planet!",
  },
  "compare:titan": {
    label: "Titan · 0.40× Earth",
    mp3Url: "/audio/compare_titan.mp3",
    fallbackText:
      "Scale telemetry locked on Titan, Saturn's giant moon. Measuring 5,149 kilometers across, Titan is wider than the planet Mercury and holds 96 percent of all the mass orbiting Saturn. Mind-boggling fact: Titan's hazy nitrogen atmosphere extends ten times higher into space than Earth's, making it look even larger from afar!",
  },
  "compare:callisto": {
    label: "Callisto · 0.38× Earth",
    mp3Url: "/audio/compare_callisto.mp3",
    fallbackText:
      "Scale telemetry locked on Callisto. Spanning 4,821 kilometers across, Callisto is 99 percent the width of the planet Mercury, yet has only a third of Mercury's mass because it is half water ice. Mind-boggling fact: 18 Callistos could fit inside Earth, and its Valhalla impact basin spans 3,800 kilometers — wider than our entire Moon!",
  },
  "compare:io": {
    label: "Io · 0.29× Earth",
    mp3Url: "/audio/compare_io.mp3",
    fallbackText:
      "Scale telemetry locked on Io. At 3,643 kilometers wide, Io is just 5 percent wider than Earth's Moon, and 43 Ios would fit inside Earth. Mind-boggling fact: despite its small size, Io's volcanic plumes shoot 500 kilometers high — nearly one-seventh of the moon's own diameter!",
  },
  "compare:europa": {
    label: "Europa · 0.24× Earth",
    mp3Url: "/audio/compare_europa.mp3",
    fallbackText:
      "Scale telemetry locked on Europa. Measuring 3,122 kilometers across, Europa is about 10 percent smaller than our Moon, and 68 Europas fit inside Earth. Mind-boggling fact: even though Europa is just a quarter of Earth's width, its hidden global ocean holds more than twice as much liquid water as all of Earth's oceans combined!",
  },
  "compare:triton": {
    label: "Triton · 0.21× Earth",
    mp3Url: "/audio/compare_triton.mp3",
    fallbackText:
      "Scale telemetry locked on Triton. At 2,707 kilometers across, Neptune's largest moon is 14 percent wider than Pluto and makes up 99.5 percent of all moon mass around Neptune. Mind-boggling fact: over 104 Tritons could fit inside Earth, yet it is still the seventh largest moon in the entire Solar System!",
  },
  "compare:pluto": {
    label: "Pluto · 0.19× Earth",
    mp3Url: "/audio/compare_pluto.mp3",
    fallbackText:
      "Scale telemetry locked on Pluto. Measuring 2,377 kilometers across, Pluto is smaller than Earth's Moon and just 18.6 percent of Earth's diameter — roughly half the width of the United States. Mind-boggling fact: 154 Plutos fit inside Earth, and its total surface area is slightly smaller than the country of Russia!",
  },
  "compare:eris": {
    label: "Eris · 0.18× Earth",
    mp3Url: "/audio/compare_eris.mp3",
    fallbackText:
      "Scale telemetry locked on Eris. Spanning 2,326 kilometers across, Eris is almost Pluto's exact size twin — just 51 kilometers narrower. Mind-boggling fact: even though Eris is slightly smaller in width than Pluto, it is 27 percent heavier because it is packed much tighter with rock!",
  },
  "compare:haumea": {
    label: "Haumea · Egg World",
    mp3Url: "/audio/compare_haumea.mp3",
    fallbackText:
      "Scale telemetry locked on Haumea. Spinning once every 3.9 hours, this dwarf planet is stretched into a giant cosmic rugby ball roughly 2,100 kilometers long by just 1,074 kilometers tall. Mind-boggling fact: Haumea is nearly twice as long as it is tall — the most stretched-out major world in the Solar System!",
  },
  "compare:makemake": {
    label: "Makemake · 0.11× Earth",
    mp3Url: "/audio/compare_makemake.mp3",
    fallbackText:
      "Scale telemetry locked on Makemake. At 1,430 kilometers across, it is about two-thirds the width of Pluto and only 11 percent of Earth's diameter. Mind-boggling fact: over 700 Makemakes could fit inside Earth, yet it is still one of the brightest distant worlds in the Kuiper Belt!",
  },
  "compare:charon": {
    label: "Charon · 0.095× Earth",
    mp3Url: "/audio/compare_charon.mp3",
    fallbackText:
      "Scale telemetry locked on Charon. Measuring 1,212 kilometers wide, Charon is just over half the width of Pluto itself. Mind-boggling fact: Charon is so huge compared to Pluto that they don't orbit Pluto's center — they waltz around an empty point in space between them like a double planet!",
  },
  "compare:ceres": {
    label: "Ceres · 0.074× Earth",
    mp3Url: "/audio/compare_ceres.mp3",
    fallbackText:
      "Scale telemetry locked on Ceres, the largest world in the Asteroid Belt. At 939 kilometers across, Ceres is about the width of Texas, and 2,400 Cereses fit inside Earth. Mind-boggling fact: even though Ceres is tiny compared to Earth, it alone holds nearly one-third of the mass of the entire Asteroid Belt!",
  },
  "compare:phobos": {
    label: "Phobos · 22 km Wide",
    mp3Url: "/audio/compare_phobos.mp3",
    fallbackText:
      "Scale telemetry locked on Phobos, Mars's larger moon. Measuring only 22 kilometers across, you could drive across the entire moon in 15 minutes on a highway. Mind-boggling fact: nearly 190 million Phoboses would fit inside Earth, and its gravity is so weak that a high jump would launch you over a skyscraper!",
  },
  "compare:deimos": {
    label: "Deimos · 12 km Wide",
    mp3Url: "/audio/compare_deimos.mp3",
    fallbackText:
      "Scale telemetry locked on Deimos, one of the tiniest moons in our Solar System. Spanning just 12.4 kilometers across, it is smaller than a single major city. Mind-boggling fact: over one billion Deimoses could fit inside Earth, and its escape velocity is so tiny you could launch into space on a bicycle!",
  },
};

export type CalloutKey =
  | "deepspace"
  | "tour_start"
  | "tour_complete";

const CALLOUT_URLS: Record<CalloutKey, { mp3: string; text: string }> = {
  deepspace: { mp3: "/audio/callout_deepspace.mp3", text: "Entering deep space telemetry." },
  tour_start: { mp3: "/audio/callout_tour_start.mp3", text: "Initiating grand solar system tour." },
  tour_complete: { mp3: "/audio/callout_tour_complete.mp3", text: "Grand tour complete. Returning to free navigation." },
};

export const TOUR_STOPS = [
  "sun",
  "mercury",
  "venus",
  "earth",
  "moon",
  "iss",
  "mars",
  "jupiter",
  "saturn",
  "uranus",
  "neptune",
] as const;

function readBoolPref(key: string, defaultVal: boolean): boolean {
  try {
    const saved = localStorage.getItem(key);
    if (saved === "0") return false;
    if (saved === "1") return true;
  } catch {
    /* session only */
  }
  return defaultVal;
}

interface VoiceState {
  enabled: boolean;
  ambientEnabled: boolean;
  subtitlesEnabled: boolean;
  speaking: boolean;
  paused: boolean;
  activeLabel: string | null;
  activeText: string | null;
  usingAudio: boolean;
  currentTime: number;
  duration: number;
  tourActive: boolean;
  tourIndex: number;
  setEnabled: (enabled: boolean) => void;
  toggleEnabled: () => void;
  setAmbientEnabled: (enabled: boolean) => void;
  toggleAmbient: () => void;
  toggleSubtitles: () => void;
  togglePause: () => void;
  rewind: (seconds?: number) => void;
  seekTo: (seconds: number) => void;
  stop: () => void;
}

export const useVoice = create<VoiceState>((set, get) => ({
  enabled: readBoolPref("sol.voice", true),
  ambientEnabled: readBoolPref("sol.ambient.v2", false),
  subtitlesEnabled: readBoolPref("sol.cc", true),
  speaking: false,
  paused: false,
  activeLabel: null,
  activeText: null,
  usingAudio: false,
  currentTime: 0,
  duration: 0,
  tourActive: false,
  tourIndex: 0,
  setEnabled: (enabled) => {
    try {
      localStorage.setItem("sol.voice", enabled ? "1" : "0");
    } catch {
      /* ignore */
    }
    if (!enabled) stopNarration();
    set({ enabled });
  },
  toggleEnabled: () => get().setEnabled(!get().enabled),
  setAmbientEnabled: (ambientEnabled) => {
    try {
      localStorage.setItem("sol.ambient.v2", ambientEnabled ? "1" : "0");
    } catch {
      /* ignore */
    }
    set({ ambientEnabled });
    if (ambientEnabled) ensureAmbientBed();
    updateAmbientGain();
  },
  toggleAmbient: () => {
    unlockVoiceAudio();
    get().setAmbientEnabled(!get().ambientEnabled);
  },
  toggleSubtitles: () => {
    const next = !get().subtitlesEnabled;
    try {
      localStorage.setItem("sol.cc", next ? "1" : "0");
    } catch {
      /* ignore */
    }
    set({ subtitlesEnabled: next });
  },
  togglePause: () => togglePauseNarration(),
  rewind: (seconds = 5) => rewindNarration(seconds),
  seekTo: (seconds) => seekNarration(seconds),
  stop: () => stopNarration(),
}));

/* ---------- Web Audio Engine: AnalyserNode Waveform + Ambient Space Ducking ---------- */
let audioCtx: AudioContext | null = null;
let sharedAudio: HTMLAudioElement | null = null;
let calloutAudio: HTMLAudioElement | null = null;
let audioUnlocked = false;
let activeMode: "none" | "audio" | "speech" = "none";

let analyser: AnalyserNode | null = null;
let mediaSourceConnected = false;
let freqBuf: Uint8Array | null = null;

// Procedural spacecraft bridge ambient drone (auto-ducks when Kore speaks)
let ambientGain: GainNode | null = null;
let ambientStarted = false;
let calloutPlaying = false;
const AMBIENT_FULL = 0.022;
const AMBIENT_DUCKED = 0.006;

function ensureAudioCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function ensureAmbientBed() {
  if (ambientStarted) return;
  const ctx = ensureAudioCtx();
  if (!ctx) return;
  try {
    ambientStarted = true;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.connect(ctx.destination);
    ambientGain = master;

    // Warm lowpass filter for silky spacecraft bridge hum
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(170, ctx.currentTime);
    lp.Q.setValueAtTime(0.9, ctx.currentTime);
    lp.connect(master);

    // Subtle breathing LFO modulating filter cutoff
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = "sine";
    lfo.frequency.setValueAtTime(0.075, ctx.currentTime);
    lfoGain.gain.setValueAtTime(38, ctx.currentTime);
    lfo.connect(lfoGain);
    lfoGain.connect(lp.frequency);
    lfo.start();

    // Two softly detuned deep space oscillators (A1 + E2 fifth)
    const freqs = [55.0, 82.41, 110.25];
    const types: OscillatorType[] = ["sine", "sine", "sine"];
    const gains = [0.55, 0.24, 0.16];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = types[i];
      osc.frequency.setValueAtTime(f, ctx.currentTime);
      g.gain.setValueAtTime(gains[i], ctx.currentTime);
      osc.connect(g);
      g.connect(lp);
      osc.start();
    });

    updateAmbientGain();
  } catch {
    ambientStarted = false;
  }
}

export function updateAmbientGain() {
  if (!ambientGain || !audioCtx) return;
  const st = useVoice.getState();
  const now = audioCtx.currentTime;
  const target = !st.ambientEnabled
    ? 0.0001
    : st.speaking || calloutPlaying
      ? AMBIENT_DUCKED
      : AMBIENT_FULL;
  const ramp = st.speaking || calloutPlaying ? 0.35 : 0.9;
  try {
    ambientGain.gain.cancelScheduledValues(now);
    ambientGain.gain.setValueAtTime(Math.max(0.0001, ambientGain.gain.value), now);
    ambientGain.gain.linearRampToValueAtTime(target, now + ramp);
  } catch {
    /* ignore */
  }
}

function connectAnalyser(audio: HTMLAudioElement) {
  if (mediaSourceConnected) return;
  const ctx = ensureAudioCtx();
  if (!ctx) return;
  try {
    const src = ctx.createMediaElementSource(audio);
    analyser = ctx.createAnalyser();
    analyser.fftSize = 64;
    analyser.smoothingTimeConstant = 0.74;
    freqBuf = new Uint8Array(analyser.frequencyBinCount);
    src.connect(analyser);
    analyser.connect(ctx.destination);
    mediaSourceConnected = true;
  } catch {
    /* fallback to animated waveform if browser restricts MediaElementSource */
  }
}

/**
 * Returns live normalized [0..1] frequency bar heights for the SOL AI waveform visualizer.
 */
export function getLivePlaybackTime(): number {
  if (activeMode === "audio" && sharedAudio) {
    return sharedAudio.currentTime || 0;
  }
  return useVoice.getState().currentTime;
}

export function getVoiceWaveformBins(barCount = 12): number[] {
  const out = new Array<number>(barCount).fill(0.14);
  const st = useVoice.getState();
  if (!st.speaking || st.paused) return out;

  if (analyser && freqBuf && activeMode === "audio") {
    analyser.getByteFrequencyData(freqBuf as Uint8Array<ArrayBuffer>);
    let sum = 0;
    for (let i = 1; i < Math.min(22, freqBuf.length); i++) sum += freqBuf[i];
    if (sum > 8) {
      // Map voice vocal bins (1..20) cleanly across barCount
      for (let b = 0; b < barCount; b++) {
        const idx = 1 + Math.floor((b / barCount) * 18);
        const v = (freqBuf[idx] || 0) / 255;
        out[b] = Math.min(1, Math.max(0.14, Math.pow(v, 0.82) * 1.15));
      }
      return out;
    }
  }

  // Smooth organic fallback (when SpeechSynthesis is active or audio element not yet routed)
  const t = performance.now() * 0.0065;
  for (let b = 0; b < barCount; b++) {
    const wave =
      0.42 +
      0.32 * Math.sin(t + b * 0.75) +
      0.22 * Math.cos(t * 1.7 - b * 1.15);
    out[b] = Math.min(1, Math.max(0.16, wave));
  }
  return out;
}

function getSharedAudio(): HTMLAudioElement {
  if (!sharedAudio) {
    sharedAudio = new Audio();
    sharedAudio.preload = "auto";
    sharedAudio.addEventListener("timeupdate", () => {
      if (activeMode !== "audio" || !sharedAudio) return;
      useVoice.setState({
        currentTime: sharedAudio.currentTime || 0,
        duration: Number.isFinite(sharedAudio.duration) ? sharedAudio.duration : 0,
      });
    });
    sharedAudio.addEventListener("loadedmetadata", () => {
      if (activeMode !== "audio" || !sharedAudio) return;
      useVoice.setState({
        duration: Number.isFinite(sharedAudio.duration) ? sharedAudio.duration : 0,
      });
    });
  }
  return sharedAudio;
}

function getCalloutAudio(): HTMLAudioElement {
  if (!calloutAudio) {
    calloutAudio = new Audio();
    calloutAudio.preload = "auto";
  }
  return calloutAudio;
}

export function unlockVoiceAudio() {
  if (typeof window === "undefined") return;
  ensureAudioCtx();
  if (useVoice.getState().ambientEnabled) ensureAmbientBed();

  if (!audioUnlocked) {
    audioUnlocked = true;
    const silence = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
    try {
      const a = getSharedAudio();
      a.muted = true;
      a.volume = 0;
      a.src = silence;
      const p = a.play();
      if (p) {
        p.then(() => {
          a.pause();
          a.currentTime = 0;
          a.muted = false;
          a.volume = 0.96;
          if (typeof window !== "undefined") {
            window.removeEventListener("pointerdown", unlockVoiceAudio);
            window.removeEventListener("keydown", unlockVoiceAudio);
          }
        }).catch(() => {
          a.muted = false;
          audioUnlocked = false;
        });
      }
    } catch {
      audioUnlocked = false;
    }
    try {
      const c = getCalloutAudio();
      c.muted = true;
      c.volume = 0;
      c.src = silence;
      const pc = c.play();
      if (pc) {
        pc.then(() => {
          c.pause();
          c.currentTime = 0;
          c.muted = false;
          c.volume = 0.92;
        }).catch(() => {
          c.muted = false;
        });
      }
    } catch {
      /* ignore */
    }
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("pointerdown", unlockVoiceAudio, { passive: true });
  window.addEventListener("keydown", unlockVoiceAudio, { passive: true });
}

function playFuturisticChime() {
  const ctx = ensureAudioCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(0.048, now + 0.025);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    master.connect(ctx.destination);

    const freqs = [880, 1318.5];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, now + idx * 0.07);
      g.gain.setValueAtTime(idx === 0 ? 0.7 : 0.55, now + idx * 0.07);
      osc.connect(g);
      g.connect(master);
      osc.start(now + idx * 0.07);
      osc.stop(now + 0.36);
    });
  } catch {
    /* optional */
  }
}

/**
 * Play a short futuristic bridge callout stinger (e.g. "True scale engaged.").
 * Non-blocking: plays on a dedicated channel and briefly ducks the ambient space hum.
 */
export function playCallout(key: CalloutKey) {
  if (!useVoice.getState().enabled) return;
  unlockVoiceAudio();
  const info = CALLOUT_URLS[key];
  if (!info) return;

  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  const url = `${base}${info.mp3}`;

  hasExternalAssets(`${base}/audio/sun.mp3`).then((hosted) => {
    if (!useVoice.getState().enabled) return;
    if (!hosted) {
      // Offline preview: subtle chime only so we don't collide with SpeechSynthesis
      playFuturisticChime();
      return;
    }
    const c = getCalloutAudio();
    c.onended = () => {
      calloutPlaying = false;
      updateAmbientGain();
    };
    c.onerror = () => {
      calloutPlaying = false;
      updateAmbientGain();
    };
    c.volume = 0.92;
    c.src = url;
    calloutPlaying = true;
    updateAmbientGain();
    c.play().catch(() => {
      calloutPlaying = false;
      updateAmbientGain();
    });
  });
}

/* ---------- Locked Female SpeechSynthesis Fallback ---------- */
const PREFERRED_FEMALE = [
  "google uk english female",
  "microsoft aria online",
  "microsoft sonia online",
  "microsoft jenny online",
  "samantha",
  "serena",
  "karen",
  "moira",
  "microsoft zira",
  "google us english",
];
let lockedVoiceURI: string | null = null;
let fallbackKeepalive: number | null = null;

function getFallbackFemaleVoice(): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  if (lockedVoiceURI) {
    const exact = voices.find((v) => v.voiceURI === lockedVoiceURI);
    if (exact) return exact;
  }
  for (const pref of PREFERRED_FEMALE) {
    const hit = voices.find((v) => v.name.toLowerCase().includes(pref));
    if (hit) {
      lockedVoiceURI = hit.voiceURI;
      return hit;
    }
  }
  const en = voices.find((v) => (v.lang || "").toLowerCase().startsWith("en")) ?? voices[0];
  if (en) lockedVoiceURI = en.voiceURI;
  return en ?? null;
}

/* ---------- Playback, Pause/Resume, Rewind -5s, Tour Listener & 2-Second Camera Delay ---------- */
let pendingTimer: number | null = null;
let chimeOffsetTimer: number | null = null;
let playSeq = 0;
let lastTriggeredId: string | null = null;
let lastTriggeredAt = 0;
let onNaturalFinishCb: (() => void) | null = null;
const naturalFinishListeners = new Set<() => void>();

export function setOnNarrationComplete(cb: (() => void) | null) {
  onNaturalFinishCb = cb;
}

export function addOnNarrationCompleteListener(cb: () => void): () => void {
  naturalFinishListeners.add(cb);
  return () => {
    naturalFinishListeners.delete(cb);
  };
}

export function hasVoiceScript(focusId: string | null): boolean {
  return Boolean(focusId && VOICE_SCRIPTS[focusId]);
}

function notifyNaturalFinish() {
  notifyNaturalFinish();
  for (const cb of Array.from(naturalFinishListeners)) {
    cb();
  }
}

function clearTimers() {
  if (pendingTimer !== null) {
    window.clearTimeout(pendingTimer);
    pendingTimer = null;
  }
  if (chimeOffsetTimer !== null) {
    window.clearTimeout(chimeOffsetTimer);
    chimeOffsetTimer = null;
  }
  if (fallbackKeepalive !== null) {
    window.clearInterval(fallbackKeepalive);
    fallbackKeepalive = null;
  }
}

export function stopNarration() {
  playSeq++;
  clearTimers();
  activeMode = "none";
  if (sharedAudio) {
    try {
      sharedAudio.onended = null;
      sharedAudio.onerror = null;
      sharedAudio.pause();
      sharedAudio.currentTime = 0;
    } catch {
      /* ignore */
    }
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      /* ignore */
    }
  }
  const st = useVoice.getState();
  if (st.speaking || st.paused || st.activeLabel || st.activeText) {
    useVoice.setState({
      speaking: false,
      paused: false,
      activeLabel: null,
      activeText: null,
      usingAudio: false,
      currentTime: 0,
      duration: 0,
    });
  }
  updateAmbientGain();
}

export function togglePauseNarration() {
  const st = useVoice.getState();
  if (!st.speaking && !st.paused) return;

  if (activeMode === "audio" && sharedAudio) {
    if (sharedAudio.paused) {
      sharedAudio.play().catch(() => {});
      useVoice.setState({ speaking: true, paused: false });
    } else {
      sharedAudio.pause();
      useVoice.setState({ speaking: false, paused: true });
    }
    updateAmbientGain();
    return;
  }

  if (activeMode === "speech" && typeof window !== "undefined" && "speechSynthesis" in window) {
    const synth = window.speechSynthesis;
    if (st.paused) {
      try {
        synth.resume();
      } catch {
        /* ignore */
      }
      useVoice.setState({ speaking: true, paused: false });
    } else {
      try {
        synth.pause();
      } catch {
        /* ignore */
      }
      useVoice.setState({ speaking: false, paused: true });
    }
    updateAmbientGain();
  }
}

export function rewindNarration(seconds = 5) {
  if (activeMode === "audio" && sharedAudio) {
    const next = Math.max(0, (sharedAudio.currentTime || 0) - seconds);
    sharedAudio.currentTime = next;
    useVoice.setState({ currentTime: next });
  }
}

export function seekNarration(seconds: number) {
  if (activeMode === "audio" && sharedAudio) {
    const dur = Number.isFinite(sharedAudio.duration) ? sharedAudio.duration : 0;
    const clamped = Math.max(0, dur > 0 ? Math.min(dur, seconds) : seconds);
    sharedAudio.currentTime = clamped;
    useVoice.setState({ currentTime: clamped });
  }
}

function speakFallback(entry: VoiceEntry, seq: number) {
  if (seq !== playSeq || !useVoice.getState().enabled) return;
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    activeMode = "none";
    useVoice.setState({ speaking: false, paused: false, activeLabel: null, activeText: null, usingAudio: false });
    updateAmbientGain();
    return;
  }
  const synth = window.speechSynthesis;
  try {
    synth.cancel();
  } catch {
    /* ignore */
  }
  activeMode = "speech";
  const utter = new SpeechSynthesisUtterance(entry.fallbackText);
  const v = getFallbackFemaleVoice();
  if (v) {
    utter.voice = v;
    utter.lang = v.lang || "en-US";
  } else {
    utter.lang = "en-US";
  }
  utter.rate = 0.96;
  utter.pitch = 1.06;
  utter.volume = 0.96;
  const finish = (natural: boolean) => {
    if (seq !== playSeq) return;
    clearTimers();
    activeMode = "none";
    useVoice.setState({ speaking: false, paused: false, activeLabel: null, activeText: null, usingAudio: false });
    updateAmbientGain();
    if (natural) notifyNaturalFinish();
  };
  utter.onend = () => finish(true);
  let visualTimer: number | null = null;
  const startVisualFallback = () => {
    if (seq !== playSeq || visualTimer !== null) return;
    const estMs = Math.max(10000, (entry.fallbackText.length / 14.5) * 1000);
    visualTimer = window.setTimeout(() => {
      visualTimer = null;
      finish(true);
    }, estMs);
  };
  utter.onerror = () => {
    // Keep synced flashcards & captions playing gracefully if the OS/browser lacks speechSynthesis voices
    startVisualFallback();
  };
  useVoice.setState({
    speaking: true,
    paused: false,
    activeLabel: entry.label,
    activeText: entry.fallbackText,
    usingAudio: false,
    currentTime: 0,
    duration: 0,
  });
  updateAmbientGain();
  synth.speak(utter);
  fallbackKeepalive = window.setInterval(() => {
    if (seq !== playSeq) {
      clearTimers();
      return;
    }
    if (useVoice.getState().paused) return;
    if (!synth.speaking) {
      clearTimers();
      return;
    }
    try {
      synth.resume();
    } catch {
      /* ignore */
    }
  }, 6000);
}

/**
 * Explicitly trigger narration from a side-menu or search click (unlocks audio synchronously
 * and works even when re-clicking an already-focused object).
 */
export function triggerFocusNarration(focusId: string | null, delayMs = DEFAULT_NARRATION_DELAY_MS) {
  unlockVoiceAudio();
  lastTriggeredId = focusId;
  lastTriggeredAt = performance.now();
  scheduleFocusNarration(focusId, delayMs, true);
}

export function scheduleFocusNarration(
  focusId: string | null,
  delayMs = DEFAULT_NARRATION_DELAY_MS,
  explicit = false,
) {
  if (!explicit && focusId && focusId === lastTriggeredId && performance.now() - lastTriggeredAt < 600) {
    return;
  }

  stopNarration();
  if (!focusId) return;
  if (!useVoice.getState().enabled) return;

  const entry = VOICE_SCRIPTS[focusId];
  if (!entry) return;

  const seq = ++playSeq;

  // Wait 2.0 seconds so the 3D camera finishes flying to the selected world before voice starts
  pendingTimer = window.setTimeout(() => {
    pendingTimer = null;
    if (seq !== playSeq || !useVoice.getState().enabled) return;

    playFuturisticChime();

    chimeOffsetTimer = window.setTimeout(() => {
      chimeOffsetTimer = null;
      if (seq !== playSeq || !useVoice.getState().enabled) return;

      const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
      const hostedMp3 = entry.mp3Url.startsWith("/") ? `${base}${entry.mp3Url}` : entry.mp3Url;

      hasExternalAssets(`${base}/audio/sun.mp3`).then((hosted) => {
        if (seq !== playSeq || !useVoice.getState().enabled) return;

        const audio = getSharedAudio();
        connectAnalyser(audio);
        audio.volume = 0.96;

        const candidates: string[] = [];
        if (hosted && entry.mp3Url) candidates.push(hostedMp3);
        if (entry.inlineUrl && audio.canPlayType('audio/webm; codecs="opus"') !== "") {
          candidates.push(entry.inlineUrl);
        }

        if (candidates.length === 0) {
          speakFallback(entry, seq);
          return;
        }

        let idx = 0;
        const finish = () => {
          if (seq !== playSeq) return;
          audio.onended = null;
          audio.onerror = null;
          activeMode = "none";
          useVoice.setState({
            speaking: false,
            paused: false,
            activeLabel: null,
            activeText: null,
            usingAudio: false,
            currentTime: 0,
            duration: 0,
          });
          updateAmbientGain();
          if (onNaturalFinishCb) onNaturalFinishCb();
        };

        const tryNext = () => {
          if (seq !== playSeq || !useVoice.getState().enabled) return;
          if (idx >= candidates.length) {
            audio.onended = null;
            audio.onerror = null;
            speakFallback(entry, seq);
            return;
          }
          const src = candidates[idx++];
          let failed = false;
          const onFail = () => {
            if (failed || seq !== playSeq) return;
            failed = true;
            audio.onerror = null;
            tryNext();
          };
          activeMode = "audio";
          audio.onended = finish;
          audio.onerror = onFail;
          audio.src = src;
          useVoice.setState({
            speaking: true,
            paused: false,
            activeLabel: entry.label,
            activeText: entry.fallbackText,
            usingAudio: true,
            currentTime: 0,
            duration: 0,
          });
          updateAmbientGain();
          audio.play().catch(onFail);
        };

        tryNext();
      });
    }, 180);
  }, delayMs);
}
