import { Vector3 } from "three";
import { create } from "zustand";
import { BODY_BY_ID } from "@/data/bodies";
import { useStore } from "@/store";
import { clock } from "./clock";
import { AU_KM, SUN_RADIUS_KM, SUN_RADIUS, TRUE_AU_UNITS, auToUnits, helioPosition } from "./orbit";

// SI definition of the metre, vacuum c in km/s. Time starts at the photosphere.
export const C_KM_S = 299792.458;
const duration = (5.2 * AU_KM - SUN_RADIUS_KM) / C_KM_S;
const endDistance = auToUnits(5.2);

export function route(epoch: number) {
  const orbit = BODY_BY_ID.get("earth")!.orbit;
  if (orbit.kind !== "helio") throw new Error("Expected Earth orbit");
  const direction = new Vector3();
  let earthTime = 0;
  // Solve for the moving Earth's orbital radius at the instant of passage.
  for (let i = 0; i < 5; i++) {
    helioPosition(orbit, epoch + earthTime / 86400, direction, true);
    earthTime = (direction.length() / TRUE_AU_UNITS * AU_KM - SUN_RADIUS_KM) / C_KM_S;
  }
  const earthDistance = auToUnits(direction.length() / TRUE_AU_UNITS);
  direction.normalize();
  // Exaggerate the miss distance for visibility in the compressed orrery.
  const side = direction.clone().cross(new Vector3(0,1,0)).normalize();
  direction.multiplyScalar(earthDistance).addScaledVector(side, 2.3).normalize();
  return { direction, earthTime };
}

interface Flight {
  active: boolean;
  paused: boolean;
  speed: number;
  duration: number;
  earthTime: number;
  elapsed: number;
  direction: Vector3;
  position: Vector3;
  distance: number;
  endDistance: number;
  start(): void;
  exit(): void;
  togglePause(): void;
  setSpeed(n: number): void;
  seek(seconds: number): void;
}
let epoch = 0;
let restore: (() => void) | undefined;

export const usePhoton = create<Flight>((set,get) => ({
  active:false, paused:false, speed:20, duration, earthTime:0, elapsed:0,
  direction:new Vector3(), position:new Vector3(), distance:SUN_RADIUS, endDistance,
  start() {
    if (get().active) return;
    const {focus, trueScale, planetScale, showLabels, showOrbits, showGravity, tour, paused} = useStore.getState();
    epoch = clock.days;
    restore = () => {
      clock.days = epoch;
      useStore.setState({focus, trueScale, planetScale, showLabels, showOrbits, showGravity, tour, paused});
    };
    useStore.setState({focus:null, hovered:null, trueScale:false, planetScale:1,
      showLabels:false, showOrbits:false, showGravity:false, tour:false, paused:true});
    set({...route(epoch), active:true, paused:false, speed:20});
    get().seek(0);
  },
  exit() {
    restore?.();
    restore = undefined;
    set({active:false});
  },
  setSpeed(speed) {
    if (Number.isFinite(speed) && speed > 0) set({speed});
  },
  togglePause() {
    if (get().elapsed >= duration) {
      get().seek(0);
      set({paused:false});
    } else set({paused:!get().paused});
  },
  seek(seconds) {
    if (!get().active || !Number.isFinite(seconds)) return;
    const elapsed = Math.max(0, Math.min(duration, seconds));
    clock.days = epoch + elapsed / 86400;
    // Blend from the enlarged visual Sun to the normal orbital mapping.
    const au = (SUN_RADIUS_KM + elapsed * C_KM_S) / AU_KM;
    const distance = auToUnits(au) + (SUN_RADIUS - auToUnits(SUN_RADIUS_KM / AU_KM))
      * Math.max(0, 1 - elapsed / get().earthTime) ** 2;
    get().position.copy(get().direction).multiplyScalar(distance);
    set({elapsed, distance, paused: elapsed >= duration || get().paused});
  },
}));

export function advancePhoton(dt: number) {
  const state = usePhoton.getState();
  if (!state.paused) state.seek(state.elapsed + dt * state.speed);
}
