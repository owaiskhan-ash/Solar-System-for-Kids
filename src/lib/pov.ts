import * as THREE from "three";
import { ALL_BODIES, BODY_BY_ID, type BodyData } from "@/data/bodies";
import { getPovEnv } from "@/data/pov";
import { clock } from "@/lib/clock";
import { helioPosition, kmToTrueUnits, moonPlaneTiltRad, moonPosition, spinAngle, TRUE_AU_UNITS } from "@/lib/orbit";

/**
 * The surface POV is rendered in a local horizon stage parked at POV_ORIGIN
 * (the main orrery mesh group is hidden while in POV). Every celestial direction
 * — Sun, parent planet, moons, neighboring planets, ring planes and the Milky
 * Way — is projected directly from live heliocentric ephemeris into the
 * observer's exact East-Up-North tangent frame.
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
const _parentP = new THREE.Vector3();
const _local = new THREE.Vector3();
const _sunWorld = new THREE.Vector3();
const _sunBody = new THREE.Vector3();
const _eastL = new THREE.Vector3();
const _northL = new THREE.Vector3();
const _upL = new THREE.Vector3();
const _tmp = new THREE.Vector3();
const _tmpV = new THREE.Vector3();
const _tmpQ = new THREE.Quaternion();

/** Parent lookup for moons (computed once). */
export const PARENT_BY_MOON_ID = new Map<string, BodyData>();
for (const body of ALL_BODIES) {
  for (const m of body.moons ?? []) {
    PARENT_BY_MOON_ID.set(m.id, body);
  }
}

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

/** Real linear heliocentric position in km-consistent true-scale scene units (1000 units = 1 AU). */
export function bodyTrueHelio(id: string, days: number, out: THREE.Vector3): THREE.Vector3 {
  const data = BODY_BY_ID.get(id);
  if (!data) return out.set(0, 0, 0);
  if (data.orbit.kind === "helio") {
    return helioPosition(data.orbit, days, out, true);
  }
  const parent = PARENT_BY_MOON_ID.get(id);
  if (!parent || parent.orbit.kind !== "helio") return out.set(0, 0, 0);
  helioPosition(parent.orbit, days, _parentP, true);
  moonPosition(data.orbit, kmToTrueUnits(data.orbit.aKm), days, _local);
  _local.applyAxisAngle(Z_AXIS, moonPlaneTiltRad(parent.tilt, parent.id === "earth"));
  return out.copy(_parentP).add(_local);
}

/**
 * Body-fixed rotation matching Body.tsx's exact scene hierarchy:
 * parent orbit-plane container (RotZ(parentPlaneTilt)) → planet container (RotZ(data.tilt)) → spin (RotY).
 * Includes the parent orbit-plane tilt so tidally locked moons point the same face in POV as in 3D.
 */
export function bodyQuaternion(id: string, days: number, out: THREE.Quaternion): THREE.Quaternion {
  const data = BODY_BY_ID.get(id);
  if (!data) return out.identity();
  const parent = PARENT_BY_MOON_ID.get(id);
  const planeTilt = parent ? moonPlaneTiltRad(parent.tilt, parent.id === "earth") : 0;
  _tiltQ.setFromAxisAngle(Z_AXIS, planeTilt + data.tilt * DEG);
  _spinQ.setFromAxisAngle(Y_AXIS, spinAngle(data.rotationHours, days, data.spinOffsetDeg));
  return out.copy(_tiltQ).multiply(_spinQ);
}

/** World position of the observer standing on the surface/cloud deck (body centre + R along local up). */
export function observerWorldPos(id: string, site: PovSite, days: number, out: THREE.Vector3): THREE.Vector3 {
  const data = BODY_BY_ID.get(id);
  bodyTrueHelio(id, days, out);
  if (!data) return out;
  bodyQuaternion(id, days, _tmpQ);
  siteVector(site.latRad, site.lonRad, _tmpV).applyQuaternion(_tmpQ);
  return out.add(_tmpV.multiplyScalar(kmToTrueUnits(data.info.radiusKm)));
}

/** Convert a direction in body-fixed coordinates to (lat, lon) on the UV sphere. */
function directionToLatLon(dir: THREE.Vector3): { lat: number; lon: number } {
  const lat = Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1));
  const lon = Math.atan2(-dir.z, dir.x);
  return { lat, lon };
}

/** Local site unit vector in body-fixed coordinates. lon 0 sits on +X at zero spin. */
function siteVector(lat: number, lon: number, out: THREE.Vector3): THREE.Vector3 {
  const cl = Math.cos(lat);
  return out.set(cl * Math.cos(lon), Math.sin(lat), -cl * Math.sin(lon));
}

/**
 * Right-handed orthonormal ENU tangent basis on the body sphere in world space:
 *   _eastL  = unit east  = (-sin lon, 0, -cos lon)
 *   _northL = unit north = (-sin lat cos lon, cos lat, sin lat sin lon)
 *   _upL    = unit up    = (cos lat cos lon, sin lat, -cos lat sin lon)
 * Check: _eastL × _northL = _upL and all dot products are 0, lengths are 1.
 */
function siteBasis(lat: number, lon: number, q: THREE.Quaternion) {
  siteVector(lat, lon, _upL).applyQuaternion(q);
  _eastL.set(-Math.sin(lon), 0, -Math.cos(lon)).applyQuaternion(q);
  _northL.set(-Math.sin(lat) * Math.cos(lon), Math.cos(lat), Math.sin(lat) * Math.sin(lon)).applyQuaternion(q);
}

/**
 * Project a heliocentric world direction vector into POV-stage axes:
 *   stage +X = east, +Y = up, -Z = north (so yaw 0 looks due north).
 */
export function worldDirToStage(dirWorld: THREE.Vector3, id: string, site: PovSite, days: number, out: THREE.Vector3): THREE.Vector3 {
  bodyQuaternion(id, days, _q);
  siteBasis(site.latRad, site.lonRad, _q);
  out.set(dirWorld.dot(_eastL), dirWorld.dot(_upL), -dirWorld.dot(_northL));
  if (out.lengthSq() < 1e-12) return out.set(0, 1, 0);
  return out.normalize();
}

/**
 * Build the 3×3 world→stage rotation quaternion (maps world vectors straight into
 * POV stage coordinates: +X east, +Y up, -Z north).
 */
const _mat = new THREE.Matrix4();
export function worldToStageQuaternion(id: string, site: PovSite, days: number, out: THREE.Quaternion): THREE.Quaternion {
  bodyQuaternion(id, days, _q);
  siteBasis(site.latRad, site.lonRad, _q);
  // Rows are the stage basis vectors expressed in world space:
  // row 0 = +east, row 1 = +up, row 2 = -north (= south)
  _mat.makeBasis(_eastL, _upL, _northL.clone().negate()).transpose();
  return out.setFromRotationMatrix(_mat);
}

/** Compute the Sun's direction in POV-stage coordinates. */
export function getPovSunStage(id: string, site: PovSite, days: number, out: THREE.Vector3): THREE.Vector3 {
  bodyTrueHelio(id, days, _p);
  _sunWorld.copy(_p).multiplyScalar(-1).normalize();
  return worldDirToStage(_sunWorld, id, site, days, out);
}

function sunElevationFor(id: string, lat: number, lon: number, days: number): number {
  bodyTrueHelio(id, days, _p);
  _sunWorld.copy(_p).multiplyScalar(-1).normalize();
  bodyQuaternion(id, days, _q);
  siteBasis(lat, lon, _q);
  return Math.asin(THREE.MathUtils.clamp(_sunWorld.dot(_upL), -1, 1));
}

function updateTelemetryFromSite(id: string, site: PovSite) {
  const days = clock.days;
  const sun = getPovSunStage(id, site, days, povTelemetry.sunStage);
  const day = THREE.MathUtils.smoothstep(sun.y, -0.12, 0.08);
  povTelemetry.sunElevation = (Math.asin(THREE.MathUtils.clamp(sun.y, -1, 1)) * 180) / Math.PI;
  povTelemetry.sunAzimuth = ((Math.atan2(sun.x, -sun.z) * 180) / Math.PI + 360) % 360;
  povTelemetry.day = day;
  povTelemetry.heading = yawToHeading(povLook.yaw);

  // Local apparent solar time from the current hour angle in the rotating frame.
  bodyTrueHelio(id, days, _p);
  _sunWorld.copy(_p).multiplyScalar(-1).normalize();
  bodyQuaternion(id, days, _q);
  _invQ.copy(_q).invert();
  _sunBody.copy(_sunWorld).applyQuaternion(_invQ);
  const { lon: currentSubLon } = directionToLatLon(_sunBody);
  let hourAngle = (site.lonRad - currentSubLon) / DEG;
  hourAngle = ((hourAngle + 540) % 360) - 180;
  povTelemetry.localHours = (((12 + hourAngle / 15) % 24) + 24) % 24;
  povTelemetry.updatedAt = performance.now();
}

/**
 * Choose (once per visit to a body) a fixed body-fixed site.
 *  - For ringed worlds (Saturn, Uranus): mid-latitude (~26°–32°) so rings arc high across the sky.
 *  - For moons: facing their parent planet (offset slightly so the giant planet sits dramatically
 *    above the horizon in partial phase, rather than hidden on the far side!).
 *  - For Pluto: facing Charon (so Charon hangs permanently above the horizon!).
 *  - For other planets/dwarfs: sunlit dayside overlook with flattering side lighting.
 */
export function ensurePovSite(id: string): PovSite | null {
  if (povSite.current?.bodyId === id) return povSite.current;
  const data = BODY_BY_ID.get(id);
  const env = getPovEnv(id);
  if (!data || !env) return null;

  const days = clock.days;
  bodyTrueHelio(id, days, _p);
  _sunWorld.copy(_p).multiplyScalar(-1).normalize();
  bodyQuaternion(id, days, _q);
  _invQ.copy(_q).invert();
  _sunBody.copy(_sunWorld).applyQuaternion(_invQ);
  const { lat: subLat, lon: subLon } = directionToLatLon(_sunBody);

  const parent = PARENT_BY_MOON_ID.get(id);
  const featuredTargetId = parent?.id ?? (id === "pluto" ? "charon" : null);

  let lat = THREE.MathUtils.clamp(subLat * 0.65, -36 * DEG, 36 * DEG);
  let chosenLon = subLon + env.hourAngle * DEG;

  if (env.siteLatDeg !== undefined) {
    // Pick the hemisphere where the featured latitude is well-lit (or simply northern for rings)
    lat = env.siteLatDeg * DEG * (subLat < -15 * DEG ? -1 : 1);
  }

  if (featuredTargetId) {
    // Aim the landing site toward the parent planet (or Charon from Pluto) at a flattering low elevation
    // so the giant world sits right above the cratered horizon in one hero composition.
    bodyTrueHelio(featuredTargetId, days, _tmp);
    _tmp.sub(_p).normalize().applyQuaternion(_invQ);
    const { lat: tLat, lon: tLon } = directionToLatLon(_tmp);
    const elevOffset = env.featuredOffsetDeg ?? 60;
    lat = THREE.MathUtils.clamp(tLat + (tLat > 0 ? -elevOffset : elevOffset) * DEG, -72 * DEG, 72 * DEG);
    chosenLon = tLon + 18 * DEG;
  } else {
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
    void elev;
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

  // Initial look direction:
  //  - On moons / Pluto: look toward the parent planet (or Charon)!
  //  - On ringed planets: look toward the highest point of the rings (equatorward)!
  //  - Elsewhere: look near the Sun with yawOffset for dramatic side-lighting.
  let yaw: number;
  let pitch = env.pitch;
  if (featuredTargetId) {
    bodyTrueHelio(featuredTargetId, days, _tmp);
    _tmp.sub(_p).normalize();
    worldDirToStage(_tmp, id, site, days, _tmp);
    yaw = Math.atan2(-_tmp.x, -_tmp.z);
    // Keep the horizon solidly in the lower third while framing the parent world cleanly above it.
    pitch = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(_tmp.y, -1, 1)) * 0.42, 0.02, 0.24);
  } else if (data.ring) {
    // Look equatorward (south from northern hemisphere, north from southern) where the ring arch peaks
    yaw = lat >= 0 ? Math.PI : 0;
    yaw += 0.22; // slight diagonal for drama
    pitch = 0.22;
  } else {
    const sun = getPovSunStage(id, site, days, _tmp);
    yaw = Math.atan2(-sun.x, -sun.z) - env.yawOffset;
  }

  povLook.yaw = yaw;
  povLook.targetYaw = yaw;
  povLook.pitch = pitch;
  povLook.targetPitch = pitch;
  povLook.fov = env.fov;
  povLook.targetFov = env.fov;
  povLook.initializedFor = id;

  // Populate telemetry immediately so frame 1 renders with the exact Sun direction and day factor.
  updateTelemetryFromSite(id, site);
  return site;
}

/** Per-frame update of Sun direction, telemetry and site progress. */
export function refreshPov(id: string): PovSite | null {
  const site = ensurePovSite(id);
  if (!site) return null;
  updateTelemetryFromSite(id, site);
  return site;
}

/** Clear cached site when fully leaving POV so the next visit picks a fresh sunlit overlook. */
export function clearPovSite() {
  povSite.current = null;
  povLook.initializedFor = "";
}

/** Clamp look targets to a sensible range. */
export function clampPovLook() {
  povLook.targetPitch = THREE.MathUtils.clamp(povLook.targetPitch, -1.25, 1.48);
  povLook.targetFov = THREE.MathUtils.clamp(povLook.targetFov, 22, 92);
}

/** Reset the camera to the environment's curated hero angle. */
export function resetPovLook(id: string) {
  const env = getPovEnv(id);
  const site = povSite.current;
  if (!env || !site) return;
  const data = BODY_BY_ID.get(id);
  const parent = PARENT_BY_MOON_ID.get(id);
  const featured = parent?.id ?? (id === "pluto" ? "charon" : null);
  const days = clock.days;

  if (featured) {
    bodyTrueHelio(id, days, _p);
    bodyTrueHelio(featured, days, _tmp);
    _tmp.sub(_p).normalize();
    worldDirToStage(_tmp, id, site, days, _tmp);
    povLook.targetYaw = Math.atan2(-_tmp.x, -_tmp.z);
    povLook.targetPitch = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(_tmp.y, -1, 1)) * 0.42, 0.02, 0.24);
  } else if (data?.ring) {
    povLook.targetYaw = (site.latRad >= 0 ? Math.PI : 0) + 0.22;
    povLook.targetPitch = 0.22;
  } else {
    getPovSunStage(id, site, days, _tmp);
    povLook.targetYaw = Math.atan2(-_tmp.x, -_tmp.z) - env.yawOffset;
    povLook.targetPitch = env.pitch;
  }
  povLook.targetFov = env.fov;
}

/** Compute apparent angular radius (radians) of a celestial body seen from another body. */
export function apparentAngularRadius(radiusKm: number, distTrueUnits: number): number {
  const distKm = (distTrueUnits / TRUE_AU_UNITS) * 149_597_870.7;
  if (distKm <= radiusKm) return Math.PI * 0.45;
  return Math.asin(THREE.MathUtils.clamp(radiusKm / distKm, 0, 1));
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
