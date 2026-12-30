import { Vector3 } from "three";
import { create } from "zustand";
import { BODY_BY_ID, type BodyData } from "@/data/bodies";
import { useStore } from "@/store";
import { clock } from "./clock";
import {
  AU_KM,
  SUN_RADIUS_KM,
  TRUE_AU_UNITS,
  TRUE_SUN_RADIUS,
  kmToTrueUnits,
  helioDistanceAu,
  helioPosition,
} from "./orbit";
import { probeHelioPosition } from "./spacecraftOrbit";

// Exact SI definition of the metre: vacuum speed of light c in km/s.
export const C_KM_S = 299_792.458;
// Exact Earth volumetric mean radius (km), matching BODY_BY_ID.get("earth").info.radiusKm.
const EARTH_RADIUS_KM = BODY_BY_ID.get("earth")!.info.radiusKm;
// Skim 1.5x Earth radii from center (3,186 km above surface) so the marker passes visibly
// outside the atmospheric limb without clipping inside Earth's sphere.
// Pythagorean distance error over 1 AU is ~0.31 metres (0.0000000002%).
const EARTH_LIMB_OFFSET_UNITS = kmToTrueUnits(EARTH_RADIUS_KM * 1.5);

export type PhotonCamAngle = "chase" | "side" | "front" | "top" | "earth";

export interface PhotonMilestone {
  id: string;
  label: string;
  au: number;
  time: number; // seconds from Sun photosphere
}

const DEFAULT_END_AU = 172.8;

/** Compute the outermost object's live heliocentric AU (Voyager 1 at epoch, >= Eris). */
function computeOuterSystemTarget(epochDays: number): { label: string; au: number } {
  const tmp = new Vector3();
  let bestLabel = "Voyager 1";
  let bestAu = 0;

  try {
    probeHelioPosition("voyager", epochDays, true, 1, tmp);
    const voyagerAu = tmp.length() / TRUE_AU_UNITS;
    if (Number.isFinite(voyagerAu) && voyagerAu > bestAu) {
      bestAu = voyagerAu;
      bestLabel = "Voyager 1";
    }
  } catch {
    // Fallback below if spacecraft ephemeris isn't ready
  }

  for (const id of ["eris", "pluto", "neptune"]) {
    const body = BODY_BY_ID.get(id);
    if (!body || body.orbit.kind !== "helio") continue;
    helioPosition(body.orbit, epochDays, tmp, true);
    const au = tmp.length() / TRUE_AU_UNITS;
    if (au > bestAu) {
      bestAu = au;
      bestLabel = body.name;
    }
  }

  return bestAu > 10 ? { label: bestLabel, au: bestAu } : { label: "Voyager 1", au: DEFAULT_END_AU };
}

function buildMilestones(epochDays: number, outerLabel: string, outerAu: number): PhotonMilestone[] {
  const tmp = new Vector3();
  const timeAtAu = (au: number) => Math.max(0, (au * AU_KM - SUN_RADIUS_KM) / C_KM_S);
  const out: PhotonMilestone[] = [];
  for (const id of ["mercury", "venus", "earth", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto", "eris"]) {
    const body = BODY_BY_ID.get(id);
    if (!body || body.orbit.kind !== "helio") continue;
    helioPosition(body.orbit, epochDays, tmp, true);
    const au = tmp.length() / TRUE_AU_UNITS;
    out.push({ id, label: body.name, au, time: timeAtAu(au) });
  }
  out.push({ id: "outer", label: outerLabel, au: outerAu, time: timeAtAu(outerAu) });
  return out;
}

/**
 * Compute the exact 3D straight-line photon trajectory from the Sun's photosphere
 * (r = SUN_RADIUS_KM) to intercept moving Earth at its true Keplerian position
 * at time `epoch + earthTime / 86400`, continuing all the way to the outermost
 * object in the solar system (Voyager 1, ~172.8 AU).
 *
 * Strictly uses 1:1 true scale (1000 scene units = 1 AU, exact km -> units).
 */
export function route(epoch: number) {
  const orbit = BODY_BY_ID.get("earth")!.orbit;
  if (orbit.kind !== "helio") throw new Error("Expected Earth orbit");
  const earthPos = new Vector3();
  let earthTime = 0;
  // Fixed-point iteration converges to sub-millisecond accuracy in ~3 steps.
  for (let i = 0; i < 10; i++) {
    helioPosition(orbit, epoch + earthTime / 86400, earthPos, true);
    const rKm = (earthPos.length() / TRUE_AU_UNITS) * AU_KM;
    earthTime = (rKm - SUN_RADIUS_KM) / C_KM_S;
  }
  const earthDistanceKm = (earthPos.length() / TRUE_AU_UNITS) * AU_KM;
  const earthDistance = earthPos.length();
  const dir = earthPos.clone().normalize();
  const side = dir.clone().cross(new Vector3(0, 1, 0)).normalize();
  const direction = dir
    .multiplyScalar(earthDistance)
    .addScaledVector(side, EARTH_LIMB_OFFSET_UNITS)
    .normalize();

  const outer = computeOuterSystemTarget(epoch);
  const endAu = outer.au;
  const duration = (endAu * AU_KM - SUN_RADIUS_KM) / C_KM_S;
  const endDistance = endAu * TRUE_AU_UNITS;
  const milestones = buildMilestones(epoch, outer.label, endAu);
  // Keep Earth milestone synchronized with exact light-time intercept.
  const earthM = milestones.find((m) => m.id === "earth");
  if (earthM) {
    earthM.au = earthDistanceKm / AU_KM;
    earthM.time = earthTime;
  }

  return {
    direction,
    earthTime,
    earthDistanceKm,
    endAu,
    endLabel: outer.label,
    duration,
    endDistance,
    milestones,
  };
}

interface Flight {
  active: boolean;
  follow: boolean;
  alignPlanets: boolean;
  camAngle: PhotonCamAngle;
  paused: boolean;
  speed: number;
  duration: number;
  endAu: number;
  endLabel: string;
  milestones: PhotonMilestone[];
  recentBodyId: string;
  earthTime: number;
  earthDistanceKm: number;
  elapsed: number;
  distanceKm: number;
  direction: Vector3;
  position: Vector3;
  distance: number;
  endDistance: number;
  start(): void;
  exit(restoreScale?: boolean): void;
  setFollow(v: boolean): void;
  setAlignPlanets(v: boolean): void;
  setCamAngle(angle: PhotonCamAngle): void;
  togglePause(): void;
  setSpeed(n: number): void;
  seek(seconds: number): void;
}

const initDuration = (DEFAULT_END_AU * AU_KM - SUN_RADIUS_KM) / C_KM_S;
let epoch = 0;
let prevPaused = false;
let prevTrueScale = false;
let hasSnapshot = false;

export const usePhoton = create<Flight>((set, get) => ({
  active: false,
  follow: false,
  alignPlanets: false,
  camAngle: "chase",
  paused: false,
  speed: 1,
  duration: initDuration,
  endAu: DEFAULT_END_AU,
  endLabel: "Voyager 1",
  milestones: [],
  recentBodyId: "sun",
  earthTime: 0,
  earthDistanceKm: AU_KM,
  elapsed: 0,
  distanceKm: SUN_RADIUS_KM,
  direction: new Vector3(1, 0, 0),
  position: new Vector3(TRUE_SUN_RADIUS, 0, 0),
  distance: TRUE_SUN_RADIUS,
  endDistance: DEFAULT_END_AU * TRUE_AU_UNITS,
  start() {
    if (get().active) return;
    const st = useStore.getState();
    epoch = clock.days;
    prevPaused = st.paused;
    prevTrueScale = st.trueScale;
    hasSnapshot = true;
    // Photon journey ONLY operates in 1:1 true scale.
    // Keep all Exploration view overlays (labels, orbits, gravity grid, focus) intact.
    useStore.setState({ trueScale: true, paused: true });
    set({ ...route(epoch), active: true, follow: true, alignPlanets: true, camAngle: "chase", paused: false, speed: 1, recentBodyId: "sun" });
    get().seek(0);
  },
  exit(restoreScale = true) {
    if (!get().active) return;
    if (hasSnapshot) {
      clock.days = epoch;
      useStore.setState(
        restoreScale ? { paused: prevPaused, trueScale: prevTrueScale } : { paused: prevPaused },
      );
      hasSnapshot = false;
    }
    set({ active: false, follow: false, alignPlanets: false, recentBodyId: "sun" });
  },
  setFollow(follow) {
    set({ follow });
  },
  setAlignPlanets(alignPlanets) {
    set({ alignPlanets });
  },
  setCamAngle(camAngle) {
    // Picking any camera angle smoothly enables Follow mode with that angle.
    set({ camAngle, follow: true });
  },
  setSpeed(speed) {
    if (Number.isFinite(speed) && speed > 0) set({ speed });
  },
  togglePause() {
    const dur = get().duration;
    if (get().elapsed >= dur) {
      get().seek(0);
      set({ paused: false });
    } else set({ paused: !get().paused });
  },
  seek(seconds) {
    if (!get().active || !Number.isFinite(seconds)) return;
    const dur = get().duration;
    const elapsed = Math.max(0, Math.min(dur, seconds));
    // Keep simulation clock synced to exact light-travel epoch (days = seconds / 86400).
    clock.days = epoch + elapsed / 86400;
    // Exact linear 1:1 heliocentric distance from Sun centre (starting at photosphere).
    const distanceKm = SUN_RADIUS_KM + elapsed * C_KM_S;
    const distance = kmToTrueUnits(distanceKm);
    get().position.copy(get().direction).multiplyScalar(distance);
    let recentBodyId = "sun";
    for (const m of get().milestones) {
      if (elapsed >= m.time) recentBodyId = m.id;
      else break;
    }
    set({ elapsed, distanceKm, distance, recentBodyId, paused: elapsed >= dur || get().paused });
  },
}));

// Strictly enforce 1:1 scale: if the user switches back to Sightseeing mode
// (button or 'T' hotkey), exit the photon journey cleanly without reverting scale.
useStore.subscribe((state, prev) => {
  if (prev.trueScale && !state.trueScale && usePhoton.getState().active) {
    usePhoton.getState().exit(false);
  }
});

export function advancePhoton(dt: number) {
  const state = usePhoton.getState();
  if (!state.paused) state.seek(state.elapsed + dt * state.speed);
}

const _alignSide = new Vector3();
const _alignUp = new Vector3(0, 1, 0);

/**
 * When "Line up planets" is toggled on during Photon 1:1 mode, place each
 * heliocentric body along the photon's exact straight ray at its real 1:1
 * Keplerian distance, offset sideways just past its limb/rings so the photon
 * skims cleanly past every world in a line.
 */
export function alignedBodyPosition(body: BodyData, days: number, out: Vector3): boolean {
  const st = usePhoton.getState();
  if (!st.active || !st.alignPlanets || body.orbit.kind !== "helio") return false;
  const rAu = helioDistanceAu(body.orbit, days);
  const rUnits = rAu * TRUE_AU_UNITS;
  _alignSide.crossVectors(st.direction, _alignUp).normalize();
  const clearance = body.ring ? body.info.radiusKm * 2.6 : body.info.radiusKm * 1.5;
  const offsetUnits = kmToTrueUnits(clearance);
  out.copy(st.direction).multiplyScalar(rUnits).addScaledVector(_alignSide, -offsetUnits);
  return true;
}

/**
 * When "Line up planets" is active, place Voyager 1 cleanly at the end of the
 * photon's golden ray (offset slightly sideways so the photon skims past it).
 */
export function alignedProbePosition(id: string, out: Vector3): boolean {
  if (id !== "voyager") return false;
  const st = usePhoton.getState();
  if (!st.active || !st.alignPlanets) return false;
  _alignSide.crossVectors(st.direction, _alignUp).normalize();
  out.copy(st.direction).multiplyScalar(st.endDistance).addScaledVector(_alignSide, -0.06);
  return true;
}
