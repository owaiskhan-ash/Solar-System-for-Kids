/**
 * Moon landmark flight bus (Moon-only).
 * MoonLab (outside Canvas) requests flights; MoonHyper (inside Canvas)
 * performs them using live marker world positions.
 */
type FlyFn = (lat: number, lon: number) => void;

let flyFn: FlyFn | null = null;

export function setMoonFlyTo(fn: FlyFn | null) {
  flyFn = fn;
}

export function requestMoonFlyTo(lat: number, lon: number) {
  flyFn?.(lat, lon);
}
