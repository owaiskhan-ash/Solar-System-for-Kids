import * as THREE from "three";
import { BODY_BY_ID } from "@/data/bodies";
import { getPovEnv } from "@/data/pov";
import { clock } from "@/lib/clock";
import { helioPosition, moonPosition, spinAngle } from "@/lib/orbit";
import { registry } from "@/store";

/**
 * The surface POV is rendered in a local scene parked far from the main system
 * (the system group is hidden while in POV). The Sun direction, site longitude
 * and local solar time are still derived from the real ephemeris every frame.
 */
export const POV_ORIGIN = new THREE.Vector3(0, 20000, 0);

const DEG = Math.PI / 180;
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);

const _tiltQ = new THREE.Quaternion();
const _q = new THREE.Quaternion();
const _spinQ = new THREE.Quaternion();
const _invQ = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _sunWorld = new THREE.Vector3();
const _sunBody = new THREE.Vector3();
const _eastL = new THREE.Vector3();
const _northL = new THREE.Vector3();
const _upL = new THREE.Vector3();
const _tmp = new THREE.Vector3();

export interface PovSite {
  bodyId: string;
  latRad: number;
  lonRad: number;
  latDeg: number;
  lonDeg: number;
  hourAngleDeg: number;
}

export const povSite: { current: PovSite | null } = { current: null };

/** Mutable look controls shared between the camera rig, pointer handler and HUD. */
export const povLook = {
  yaw: 0,
  pitch: -0.035,
  targetYaw: 0,
  targetPitch: -0.035,
  fov: 66,
  targetFov: 66,
  initializedFor: "" as string,
  dragging: false,
};

export const povTelemetry = {
  heading: 0,
  sunElevation: 0,
  sunAzimuth: 0,
  sunStage: new THREE.Vector3(0, 1, 0),
  localHours: 12,
  day: 1,
  updatedAt: 0,
};

/** Sun direction from the body centre, in heliocentric scene coordinates. */
function bodyPosition(id: string, days: number, out: THREE.Vector3): THREE.Vector3 {
  const entry = registry.get(id);
  if (entry) return entry.getPosition(out);
  const data = BODY_BY_ID.get(id);
  if (!data) return out.set(0, 0, 0);
  if (data.orbit.kind === "helio") return helioPosition(data.orbit, days, out);
  moonPosition(data.orbit, 1, days, out);
  return out;
}

/** Body-fixed rotation (tilt about Z, then spin about Y) — matches components/Body.tsx. */
function bodyQuaternion(id: string, days: number, out: THREE.Quaternion): THREE.Quaternion {
  const data = BODY_BY_ID.get(id);
  if (!data) return out.identity();
  _tiltQ.setFromAxisAngle(Z_AXIS, data.tilt * DEG);
  _spinQ.setFromAxisAngle(Y_AXIS, spinAngle(data.rotationHours, days));
  return out.copy(_tiltQ).multiply(_spinQ);
}

/** Convert a direction in body-fixed coordinates to (lat, lon) on the UV sphere. */
function directionToLatLon(dir: THREE.Vector3): { lat: number; lon: number } {
  const lat = Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1));
  const lon = Math.atan2(-dir.z, dir.x);
  return { lat, lon };
}

/** Local site vector in body-fixed coordinates. lon 0 sits on +X at zero spin. */
function siteVector(lat: number, lon: number, out: THREE.Vector3): THREE.Vector3 {
  const cl = Math.cos(lat);
  return out.set(cl * Math.cos(lon), Math.sin(lat), -cl * Math.sin(lon));
}

function siteBasis(lat: number, lon: number, q: THREE.Quaternion) {
  siteVector(lat, lon, _upL);
  const cl = Math.cos(lat);
  _eastL.set(-cl * Math.sin(lon), 0, -Math.cos(lon)).applyQuaternion(q);
  _northL.set(-Math.sin(lat) * Math.cos(lon), cl, Math.sin(lat) * Math.sin(lon)).applyQuaternion(q);
  _upL.applyQuaternion(q);
}

/**
 * Compute the Sun's direction in POV-stage coordinates.
 * Stage axes: +X = east, +Y = up, -Z = north (so yaw 0 looks north).
 */
export function getPovSunStage(id: string, site: PovSite, days: number, out: THREE.Vector3): THREE.Vector3 {
  bodyPosition(id, days, _p);
  _sunWorld.copy(_p).multiplyScalar(-1).normalize();
  bodyQuaternion(id, days, _q);
  siteBasis(site.latRad, site.lonRad, _q);
  out.set(_sunWorld.dot(_eastL), _sunWorld.dot(_upL), -_sunWorld.dot(_northL));
  if (out.lengthSq() < 1e-8) out.set(0, 1, 0);
  return out.normalize();
}

function sunElevationFor(id: string, lat: number, lon: number, days: number): number {
  bodyPosition(id, days, _p);
  _sunWorld.copy(_p).multiplyScalar(-1).normalize();
  bodyQuaternion(id, days, _q);
  siteBasis(lat, lon, _q);
  return Math.asin(THREE.MathUtils.clamp(_sunWorld.dot(_upL), -1, 1));
}

/**
 * Choose (once per body) a fixed body-fixed site on the day side, with the Sun
 * at a flattering mid-afternoon elevation. Because the site is fixed in the
 * planet's rotating frame, the Sun then moves across the sky with real time.
 */
export function ensurePovSite(id: string): PovSite | null {
  if (povSite.current?.bodyId === id) return povSite.current;
  const data = BODY_BY_ID.get(id);
  const env = getPovEnv(id);
  if (!data || !env) return null;

  const days = clock.days;
  bodyPosition(id, days, _p);
  _sunWorld.copy(_p).multiplyScalar(-1).normalize();
  bodyQuaternion(id, days, _q);
  _invQ.copy(_q).invert();
  _sunBody.copy(_sunWorld).applyQuaternion(_invQ);
  const { lat: subLat, lon: subLon } = directionToLatLon(_sunBody);

  // A site a little less polar than the subsolar point keeps the Sun comfortably high.
  const lat = THREE.MathUtils.clamp(subLat * 0.65, -36 * DEG, 36 * DEG);

  let chosenLon = subLon + env.hourAngle * DEG;
  let elev = sunElevationFor(id, lat, chosenLon, days);
  const fallbacks = [env.hourAngle, 52, 36, 22, 10];
  for (const h of fallbacks) {
    const lon = subLon + h * DEG;
    const e = sunElevationFor(id, lat, lon, days);
    if (e > 12 * DEG) {
      chosenLon = lon;
      elev = e;
      break;
    }
  }

  const lon = Math.atan2(Math.sin(chosenLon), Math.cos(chosenLon));
  const hourAngle = ((lon - subLon) * 180) / Math.PI;
  const site: PovSite = {
    bodyId: id,
    latRad: lat,
    lonRad: lon,
    latDeg: lat / DEG,
    lonDeg: lon / DEG,
    hourAngleDeg: ((hourAngle + 540) % 360) - 180,
  };
  povSite.current = site;

  // Initial look: put the Sun off-centre so the view has strong side-lighting.
  const sun = getPovSunStage(id, site, days, _tmp);
  const yawToSun = Math.atan2(-sun.x, -sun.z);
  const yaw = yawToSun - env.yawOffset;
  povLook.yaw = yaw;
  povLook.targetYaw = yaw;
  povLook.pitch = env.pitch;
  povLook.targetPitch = env.pitch;
  povLook.fov = env.fov;
  povLook.targetFov = env.fov;
  povLook.initializedFor = id;
  povTelemetry.sunElevation = (elev * 180) / Math.PI;
  povTelemetry.updatedAt = performance.now();
  return site;
}

/** Per-frame update of Sun direction, telemetry and site progress. */
export function refreshPov(id: string): PovSite | null {
  const site = ensurePovSite(id);
  if (!site) return null;
  const env = getPovEnv(id);
  const days = clock.days;
  const sun = getPovSunStage(id, site, days, povTelemetry.sunStage);
  const day = THREE.MathUtils.smoothstep(sun.y, -0.12, 0.08);
  povTelemetry.sunElevation = (Math.asin(THREE.MathUtils.clamp(sun.y, -1, 1)) * 180) / Math.PI;
  povTelemetry.sunAzimuth = ((Math.atan2(sun.x, -sun.z) * 180) / Math.PI + 360) % 360;
  povTelemetry.day = day;
  povTelemetry.heading = ((((-povLook.yaw * 180) / Math.PI) % 360) + 360) % 360;

  // Local apparent solar time from the current hour angle in the rotating frame.
  bodyPosition(id, days, _p);
  _sunWorld.copy(_p).multiplyScalar(-1).normalize();
  bodyQuaternion(id, days, _q);
  _invQ.copy(_q).invert();
  _sunBody.copy(_sunWorld).applyQuaternion(_invQ);
  const { lon: currentSubLon } = directionToLatLon(_sunBody);
  let hourAngle = (site.lonRad - currentSubLon) / DEG;
  hourAngle = ((hourAngle + 540) % 360) - 180;
  povTelemetry.localHours = (((12 + hourAngle / 15) % 24) + 24) % 24;
  povTelemetry.updatedAt = performance.now();

  // FOV smoothing is shared with the UI readout.
  if (!env) return site;
  return site;
}

/** Clamp look targets to a sensible range. */
export function clampPovLook() {
  povLook.targetPitch = THREE.MathUtils.clamp(povLook.targetPitch, -1.2, 1.2);
  povLook.targetFov = THREE.MathUtils.clamp(povLook.targetFov, 38, 86);
}

/** Reset the camera to the environment's curated hero angle. */
export function resetPovLook(id: string) {
  const env = getPovEnv(id);
  const site = povSite.current;
  if (!env || !site) return;
  getPovSunStage(id, site, clock.days, _tmp);
  const yawToSun = Math.atan2(-_tmp.x, -_tmp.z);
  povLook.targetYaw = yawToSun - env.yawOffset;
  povLook.targetPitch = env.pitch;
  povLook.targetFov = env.fov;
}

/** Degrees of heading (0 = north, 90 = east) for a given yaw. */
export function yawToHeading(yaw: number): number {
  return ((((-yaw * 180) / Math.PI) % 360) + 360) % 360;
}

export function headingToCompass(deg: number): string {
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

/** Human-readable format for local apparent solar time. */
export function formatSolarTime(hours: number): string {
  const h = Math.floor(hours);
  const m = Math.floor((hours - h) * 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
