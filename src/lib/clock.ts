/**
 * Mutable simulation clock (kept outside React state so the render loop can
 * advance it every frame without triggering re-renders).
 * `days` = days elapsed since the J2000 epoch (2000-01-01 12:00 TT).
 */
export const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0);

export const clock = {
  days: (Date.now() - J2000_MS) / 86400000,
};

export const simDate = () => new Date(J2000_MS + clock.days * 86400000);

export const resetClockToNow = () => {
  clock.days = (Date.now() - J2000_MS) / 86400000;
};

/** Shared lens-flare tracking state written by the 3D scene, read by the DOM overlay. */
export const flareState = {
  x: 0.5,
  y: 0.5,
  visible: false,
  intensity: 0,
  centerBias: 0,
};
