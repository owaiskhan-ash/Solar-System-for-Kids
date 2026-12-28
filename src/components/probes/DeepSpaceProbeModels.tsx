import { useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { useProbeEnv, type MatKit } from "./materials";

/* ================================================================== */
/*  Shared spacecraft primitives (all dimensions in metres)            */
/* ================================================================== */

const Y_AXIS = new THREE.Vector3(0, 1, 0);

/** A tube between two points. */
function Strut({
  a,
  b,
  r = 0.012,
  mat,
  radial = 6,
}: {
  a: [number, number, number];
  b: [number, number, number];
  r?: number;
  mat: THREE.Material;
  radial?: number;
}) {
  const [ax, ay, az] = a;
  const [bx, by, bz] = b;
  const { pos, quat, len } = useMemo(() => {
    const A = new THREE.Vector3(ax, ay, az);
    const B = new THREE.Vector3(bx, by, bz);
    const d = B.clone().sub(A);
    const length = Math.max(d.length(), 1e-4);
    const q = new THREE.Quaternion().setFromUnitVectors(Y_AXIS, d.normalize());
    return { pos: A.clone().add(B).multiplyScalar(0.5), quat: q, len: length };
  }, [ax, ay, az, bx, by, bz]);
  return (
    <mesh position={pos} quaternion={quat} material={mat}>
      <cylinderGeometry args={[r, r, len, radial, 1]} />
    </mesh>
  );
}

/** Shallow parabolic reflector (opens along +Y, vertex at the local origin). */
function useDishGeometry(radius: number, depth: number, thickness = 0.02, seg = 72) {
  return useMemo(() => {
    const pts: THREE.Vector2[] = [];
    const rings = 18;
    for (let i = 0; i <= rings; i++) {
      const r = (i / rings) * radius;
      pts.push(new THREE.Vector2(r, depth * (r / radius) ** 2));
    }
    pts.push(new THREE.Vector2(radius, depth - thickness));
    pts.push(new THREE.Vector2(radius - 0.004, depth - thickness));
    for (let i = rings; i >= 0; i--) {
      const r = (i / rings) * radius;
      pts.push(new THREE.Vector2(Math.max(r, 0.001), depth * (r / radius) ** 2 - thickness));
    }
    return new THREE.LatheGeometry(pts, seg);
  }, [radius, depth, thickness, seg]);
}

/** Group whose local +Y is aligned with `dir`. */
function Aligned({
  dir,
  pos,
  children,
}: {
  dir: [number, number, number];
  pos: [number, number, number];
  children: ReactNode;
}) {
  const [dx, dy, dz] = dir;
  const quat = useMemo(
    () => new THREE.Quaternion().setFromUnitVectors(Y_AXIS, new THREE.Vector3(dx, dy, dz).normalize()),
    [dx, dy, dz],
  );
  return (
    <group position={pos} quaternion={quat}>
      {children}
    </group>
  );
}

/** Radioisotope thermoelectric generator: finned cylinder, local +Y is its axis. */
function RTG({
  r = 0.203,
  len = 0.52,
  fins = 6,
  body,
  fin,
  band,
}: {
  r?: number;
  len?: number;
  fins?: number;
  body: THREE.Material;
  fin: THREE.Material;
  band: THREE.Material;
}) {
  const angles = useMemo(() => Array.from({ length: fins }, (_, i) => (i / fins) * Math.PI * 2), [fins]);
  return (
    <group>
      <mesh material={body}>
        <cylinderGeometry args={[r, r, len, 28, 1]} />
      </mesh>
      <mesh material={band} position={[0, len / 2 + 0.012, 0]}>
        <cylinderGeometry args={[r * 1.06, r * 1.06, 0.04, 28]} />
      </mesh>
      <mesh material={band} position={[0, -len / 2 - 0.012, 0]}>
        <cylinderGeometry args={[r * 1.06, r * 1.06, 0.04,28]} />
      </mesh>
      <mesh material={band} position={[0, 0, 0]}>
        <cylinderGeometry args={[r * 1.04, r * 1.04, 0.035, 28]} />
      </mesh>
      {angles.map((a, i) => (
        <mesh key={i} rotation={[0, a, 0]} material={fin}>
          <boxGeometry args={[r * 3.05, len * 0.92, 0.012]} />
        </mesh>
      ))}
    </group>
  );
}

/** Feed horn + subreflector on three struts above a dish. */
function Feed({
  rimR,
  rimY,
  feedY,
  strutMat,
  hornMat,
  capMat,
  hornR = 0.11,
}: {
  rimR: number;
  rimY: number;
  feedY: number;
  strutMat: THREE.Material;
  hornMat: THREE.Material;
  capMat: THREE.Material;
  hornR?: number;
}) {
  const angles = [90, 210, 330];
  return (
    <group>
      <mesh material={hornMat} position={[0, feedY, 0]}>
        <cylinderGeometry args={[hornR * 0.7, hornR, 0.26, 20]} />
      </mesh>
      <mesh material={capMat} position={[0, feedY + 0.135, 0]} rotation={[Math.PI, 0, 0]}>
        <sphereGeometry args={[hornR * 1.5, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.42]} />
      </mesh>
      {angles.map((deg) => {
        const a = (deg * Math.PI) / 180;
        return (
          <Strut
            key={deg}
            a={[Math.cos(a) * (rimR - 0.06), rimY, Math.sin(a) * (rimR - 0.06)]}
            b={[Math.cos(a) * hornR, feedY - 0.08, Math.sin(a) * hornR]}
            r={0.016}
            mat={strutMat}
          />
        );
      })}
    </group>
  );
}

/* ================================================================== */
/*  VOYAGER 1                                                          */
/*  Decagonal bus 1.78 m across, 3.7 m HGA, 3.7 m RTG boom,            */
/*  13 m magnetometer boom, 3 m science boom, two 10 m whips.          */
/* ================================================================== */

export function VoyagerModel({ kit, envMap }: { kit: MatKit; envMap: THREE.Texture | null }) {
  const root = useRef<THREE.Group>(null);
  useProbeEnv(root, envMap);
  const dishGeo = useDishGeometry(1.83, 0.46, 0.02, 84);

  const gold = kit.get("gold", 2, 1);
  const goldFlat = kit.get("gold", 2, 1, { flatShading: true });
  const goldFine = kit.get("gold", 1, 1);
  const metal = kit.get("metal", 1.5, 1.5, { color: "#d4d0c8" });
  const metalFlat = kit.get("metal", 1.5, 1.5, { color: "#b3aea5", flatShading: true });
  const dark = kit.get("metal", 1, 1, { color: "#67635e", envMapIntensity: 0.6 });
  const darkFlat = kit.get("metal", 1, 1, { color: "#55524e", flatShading: true, envMapIntensity: 0.6 });
  const whiteDish = kit.get("blanket", 2.6, 1.3, { color: "#f8f5ee", normalScale: 0.75, doubleSided: true });
  const white = kit.get("blanket", 2, 1, { color: "#e9e5d9" });
  const whiteFlat = kit.get("blanket", 2, 1, { color: "#cfc9ba", flatShading: true });

  const rtgBase: [number, number, number] = [-0.68, -0.12, 0.22];
  const rtgDir: [number, number, number] = [-0.823, -0.421, 0.381];
  const rtgTip: [number, number, number] = [
    rtgBase[0] + rtgDir[0] * 3.7,
    rtgBase[1] + rtgDir[1] * 3.7,
    rtgBase[2] + rtgDir[2] * 3.7,
  ];
  const rtgPositions: [number, number, number][] = [1.55, 2.18, 2.81].map((t) => [
    rtgBase[0] + rtgDir[0] * t,
    rtgBase[1] + rtgDir[1] * t,
    rtgBase[2] + rtgDir[2] * t,
  ]);

  const magBase: [number, number, number] = [-0.5, 0.28, -0.3];
  const magDirN = new THREE.Vector3(-0.16, 0.14, -1).normalize();
  const magDir: [number, number, number] = [magDirN.x, magDirN.y, magDirN.z];
  const magTip: [number, number, number] = [
    magBase[0] + magDir[0] * 13,
    magBase[1] + magDir[1] * 13,
    magBase[2] + magDir[2] * 13,
  ];
  const magPoint = (t: number): [number, number, number] => [
    magBase[0] + magDir[0] * t,
    magBase[1] + magDir[1] * t,
    magBase[2] + magDir[2] * t,
  ];

  const whipBase: [number, number, number] = [0.15, 0.16, 0.55];
  const whipA = new THREE.Vector3(0.8, 0.3, 0.5).normalize().multiplyScalar(10).add(new THREE.Vector3(...whipBase));
  const whipB = new THREE.Vector3(-0.6, 0.55, 0.55).normalize().multiplyScalar(10).add(new THREE.Vector3(...whipBase));
  const whipATip: [number, number, number] = [whipA.x, whipA.y, whipA.z];
  const whipBTip: [number, number, number] = [whipB.x, whipB.y, whipB.z];

  const bayAngles = useMemo(() => Array.from({ length: 10 }, (_, i) => ((i * 36 + 18) * Math.PI) / 180), []);
  const ribs = useMemo(() => Array.from({ length: 12 }, (_, i) => (i / 12) * Math.PI * 2), []);
  const rimY = 0.82 + 0.46;

  return (
    <group ref={root}>
      {/* decagonal bus */}
      <mesh material={metalFlat} position={[0, 0, 0]}>
        <cylinderGeometry args={[0.89, 0.89, 0.47, 10, 1]} />
      </mesh>
      <mesh material={goldFlat} position={[0, -0.02, 0]}>
        <cylinderGeometry args={[0.897, 0.897, 0.30, 10, 1]} />
      </mesh>
      {bayAngles.map((a, i) => (
        <mesh
          key={i}
          position={[Math.sin(a) * 0.872, i % 3 === 0 ? 0.005 : -0.03, Math.cos(a) * 0.872]}
          rotation={[0, a, 0]}
          material={i % 3 === 0 ? darkFlat : goldFlat}
        >
          <boxGeometry args={[0.3, i % 3 === 0 ? 0.16 : 0.13, 0.025]} />
        </mesh>
      ))}
      <mesh material={dark} position={[0, -0.255, 0]}>
        <cylinderGeometry args={[0.5, 0.42, 0.06, 10]} />
      </mesh>
      {[0, 90, 180, 270].map((deg) => {
        const a = (deg * Math.PI) / 180;
        return (
          <mesh key={deg} position={[Math.cos(a) * 0.55, -0.31, Math.sin(a) * 0.55]} material={dark}>
            <cylinderGeometry args={[0.055, 0.035, 0.11, 12]} />
          </mesh>
        );
      })}

      {/* HGA neck + reflector */}
      <mesh material={metal} position={[0, 0.48, 0]}>
        <cylinderGeometry args={[0.2, 0.27, 0.5, 20]} />
      </mesh>
      <mesh geometry={dishGeo} material={whiteDish} position={[0, 0.82, 0]} />
      {ribs.map((a, i) => (
        <Strut
          key={i}
          a={[Math.cos(a) * 0.12, 0.79, Math.sin(a) * 0.12]}
          b={[Math.cos(a) * 1.74, rimY - 0.06, Math.sin(a) * 1.74]}
          r={0.013}
          mat={metal}
          radial={5}
        />
      ))}
      <Feed rimR={1.8} rimY={rimY} feedY={1.98} strutMat={metal} hornMat={white} capMat={goldFine} hornR={0.105} />

      {/* golden record on the +Z bus face */}
      <mesh position={[0.18, -0.06, 0.9]} rotation={[Math.PI / 2, 0, 0]} material={goldFine}>
        <cylinderGeometry args={[0.155, 0.155, 0.014, 40]} />
      </mesh>
      <mesh position={[0.18, -0.06, 0.908]} rotation={[Math.PI / 2, 0, 0]} material={dark}>
        <cylinderGeometry args={[0.165, 0.165, 0.008, 40]} />
      </mesh>
      <mesh position={[0.18, -0.06, 0.906]} rotation={[Math.PI / 2, 0, 0]} material={gold}>
        <cylinderGeometry args={[0.1, 0.1, 0.006, 32]} />
      </mesh>

      {/* science boom + scan platform */}
      <Strut a={[0.8, 0.05, 0.25]} b={[2.65, 0.12, 0.25]} r={0.045} mat={metal} />
      <Strut a={[0.78, -0.2, 0.25]} b={[2.35, 0.02, 0.25]} r={0.022} mat={dark} />
      <mesh material={whiteFlat} position={[1.45, -0.3, 0.25]}>
        <boxGeometry args={[0.5, 0.025, 0.46]} />
      </mesh>
      <group position={[2.85, 0.12, 0.25]}>
        <mesh material={goldFine}>
          <boxGeometry args={[0.62, 0.36, 0.5]} />
        </mesh>
        <mesh material={darkFlat} position={[0, 0.185, 0.02]}>
          <boxGeometry args={[0.5, 0.03, 0.4]} />
        </mesh>
        {[-0.17, 0.17].map((z) => (
          <mesh key={z} position={[-0.06, 0.25, 0.62 + z * 0.9]} rotation={[Math.PI / 2, 0, 0]} material={metal}>
            <cylinderGeometry args={[0.085, 0.085, 0.95, 20]} />
          </mesh>
        ))}
        {[-0.17, 0.17].map((z) => (
          <mesh key={`b${z}`} position={[-0.06, 0.25, 0.62 + z * 0.9]} rotation={[Math.PI / 2, 0, 0]} material={dark}>
            <cylinderGeometry args={[0.098, 0.098, 0.09, 20]} />
          </mesh>
        ))}
        <mesh position={[0.16, 0.1, 0.52]} rotation={[Math.PI / 2, 0, 0]} material={goldFine}>
          <cylinderGeometry args={[0.13, 0.13, 0.34, 16]} />
        </mesh>
        <mesh position={[-0.22, 0.06, 0.6]} rotation={[Math.PI / 2, 0, 0]} material={dark}>
          <cylinderGeometry args={[0.09, 0.09, 0.5, 16]} />
        </mesh>
        <mesh position={[0.2, -0.05, 0.58]} material={white}>
          <boxGeometry args={[0.14, 0.2, 0.36]} />
        </mesh>
      </group>

      {/* RTG boom + 3 RTGs */}
      <Strut a={rtgBase} b={rtgTip} r={0.038} mat={metal} />
      <Strut a={[-0.4, 0.2, -0.15]} b={[-1.05, 0.03, 0.4]} r={0.022} mat={metal} />
      {rtgPositions.map((p, i) => (
        <group key={i}>
          <Aligned dir={rtgDir} pos={p}>
            <RTG r={0.203} len={0.51} fins={6} body={dark} fin={metal} band={goldFine} />
          </Aligned>
          <Strut
            a={i === 0 ? rtgBase : [rtgBase[0] + rtgDir[0] * (1.2 + i * 0.63), rtgBase[1] + rtgDir[1] * (1.2 + i * 0.63), rtgBase[2] + rtgDir[2] * (1.2 + i * 0.63)]}
            b={p}
            r={0.02}
            mat={dark}
          />
        </group>
      ))}

      {/* magnetometer boom (13 m) */}
      <Strut a={magBase} b={magTip} r={0.036} mat={dark} radial={8} />
      {[2.1, 5.4].map((t) => (
        <Strut key={t} a={magPoint(t)} b={magPoint(t + 0.9)} r={0.055} mat={metal} />
      ))}
      {[1.9, 5.2, 10.2, 12.9].map((t, i) => (
        <Aligned key={t} dir={magDir} pos={magPoint(t)}>
          <RTG
            r={i === 3 || i === 2 ? 0.075 : 0.09}
            len={i === 3 || i === 2 ? 0.26 : 0.3}
            fins={i >= 2 ? 4 : 6}
            body={goldFine}
            fin={goldFine}
            band={metal}
          />
        </Aligned>
      ))}

      {/* plasma-wave whips (10 m each) */}
      <Strut a={whipBase} b={whipATip} r={0.016} mat={dark} />
      <Strut a={whipBase} b={whipBTip} r={0.016} mat={dark} />
    </group>
  );
}

/* ================================================================== */
/*  CASSINI–HUYGENS                                                    */
/*  6.8 m tall, 4 m HGA, 12-bay bus, 3 RTGs, Huygens 2.7 m probe,      */
/*  10.5 m magnetometer boom.                                         */
/* ================================================================== */

export function CassiniModel({ kit, envMap }: { kit: MatKit; envMap: THREE.Texture | null }) {
  const root = useRef<THREE.Group>(null);
  useProbeEnv(root, envMap);
  const dishGeo = useDishGeometry(2.0, 0.42, 0.022, 96);
  const shieldGeo = useDishGeometry(1.35, 0.44, 0.035, 72);

  const gold = kit.get("gold", 2.5, 1.2);
  const goldFlat = kit.get("gold", 2.5, 1.2, { flatShading: true });
  const goldFine = kit.get("gold", 1, 1);
  const metal = kit.get("metal", 1.6, 1.6, { color: "#d0ccc3" });
  const metalFlat = kit.get("metal", 1.6, 1.6, { color: "#b3aea5", flatShading: true });
  const dark = kit.get("metal", 1, 1, { color: "#67635e", envMapIntensity: 0.6 });
  const darkFlat = kit.get("metal", 1, 1, { color: "#504d49", flatShading: true, envMapIntensity: 0.55 });
  const whiteDish = kit.get("blanket", 3, 1.4, { color: "#f7f3ea", normalScale: 0.7, doubleSided: true });
  const white = kit.get("blanket", 2, 1, { color: "#e9e4d7" });
  const shield = kit.get("gold", 0.9, 0.9, { color: "#b58a5e", roughness: 2.6, envMapIntensity: 0.55, doubleSided: true });
  const shieldBack = kit.get("blanket", 1.2, 1, { color: "#6f6557", roughness: 1.4, envMapIntensity: 0.5, doubleSided: true });
  const ribMat = kit.get("metal", 2, 1, { color: "#cbc7be" });

  const busR = 1.2;
  const apothem = busR * Math.cos(Math.PI / 12);
  const louvreAngles = [0, 60, 120, 180, 240, 300];
  const hgaY = 2.55;
  const rimY = hgaY + 0.42;

  const rtgAngles = [30, 150, 270];
  const magBase: [number, number, number] = [0.55, 2.05, 0.2];
  const magDirN = new THREE.Vector3(0.62, 0.42, 0.42).normalize();
  const magDir: [number, number, number] = [magDirN.x, magDirN.y, magDirN.z];
  const magTip: [number, number, number] = [
    magBase[0] + magDir[0] * 10.5,
    magBase[1] + magDir[1] * 10.5,
    magBase[2] + magDir[2] * 10.5,
  ];
  const magPoint = (t: number): [number, number, number] => [
    magBase[0] + magDir[0] * t,
    magBase[1] + magDir[1] * t,
    magBase[2] + magDir[2] * t,
  ];

  return (
    <group ref={root}>
      {/* HGA */}
      <mesh geometry={dishGeo} material={whiteDish} position={[0, hgaY, 0]} />
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return (
          <Strut
            key={i}
            a={[Math.cos(a) * 0.25, hgaY - 0.02, Math.sin(a) * 0.25]}
            b={[Math.cos(a) * 1.9, rimY - 0.05, Math.sin(a) * 1.9]}
            r={0.016}
            mat={ribMat}
            radial={5}
          />
        );
      })}
      <mesh material={white} position={[0, hgaY - 0.09, 0]}>
        <cylinderGeometry args={[0.55, 0.5, 0.16, 32]} />
      </mesh>
      <Feed rimR={1.95} rimY={rimY} feedY={3.42} strutMat={ribMat} hornMat={goldFine} capMat={white} hornR={0.15} />
      <mesh material={metal} position={[0, 3.62, 0]}>
        <cylinderGeometry args={[0.045, 0.06, 0.32, 14]} />
      </mesh>

      {/* neck + upper equipment module */}
      <mesh material={dark} position={[0, 2.3, 0]}>
        <cylinderGeometry args={[0.44, 0.52, 0.42, 28]} />
      </mesh>
      <mesh material={goldFlat} position={[0, 2.06, 0]}>
        <cylinderGeometry args={[1.08, 1.08, 0.28, 12]} />
      </mesh>

      {/* 12-bay electronics bus */}
      <mesh material={goldFlat} position={[0, 1.55, 0]}>
        <cylinderGeometry args={[busR, busR, 0.85, 12, 1]} />
      </mesh>
      <mesh material={metalFlat} position={[0, 1.98, 0]}>
        <cylinderGeometry args={[busR + 0.012, busR + 0.012, 0.055, 12]} />
      </mesh>
      <mesh material={metalFlat} position={[0, 1.12, 0]}>
        <cylinderGeometry args={[busR + 0.012, busR + 0.012, 0.06, 12]} />
      </mesh>
      {louvreAngles.map((deg, i) => {
        const a = (deg * Math.PI) / 180;
        const r = apothem - 0.01;
        return (
          <mesh
            key={deg}
            position={[Math.sin(a) * (r + 0.035), 1.55, Math.cos(a) * (r + 0.035)]}
            rotation={[0, a, 0]}
            material={i % 2 === 0 ? darkFlat : metal}
          >
            <boxGeometry args={[0.42, i % 2 === 0 ? 0.5 : 0.3, 0.035]} />
          </mesh>
        );
      })}
      {/* penthouse (radar electronics) on one bay */}
      <mesh material={gold} position={[apothem + 0.16, 2.22, 0.34]} rotation={[0, 0, 0.2]}>
        <boxGeometry args={[0.4, 0.28, 0.5]} />
      </mesh>

      {/* propulsion module / lower equipment module */}
      <mesh material={dark} position={[0, 0.99, 0]}>
        <cylinderGeometry args={[1.02, 1.02, 0.2, 12]} />
      </mesh>
      <mesh material={goldFlat} position={[0, 0.55, 0]}>
        <cylinderGeometry args={[1.05, 1.05, 0.72, 12]} />
      </mesh>
      <mesh material={metalFlat} position={[0, 0.19, 0]}>
        <cylinderGeometry args={[1.08, 1.08, 0.06, 12]} />
      </mesh>

      {/* twin main engines */}
      {[-0.34, 0.34].map((x) => (
        <group key={x} position={[x, 0.02, 0]}>
          <mesh material={dark}>
            <cylinderGeometry args={[0.1, 0.27, 0.44, 24, 1, true]} />
          </mesh>
          <mesh material={metal} position={[0, 0.24, 0]}>
            <cylinderGeometry args={[0.12, 0.12, 0.16, 16]} />
          </mesh>
        </group>
      ))}
      <mesh material={dark} position={[0, 0.16, 0]}>
        <cylinderGeometry args={[0.36, 0.3, 0.3, 16]} />
      </mesh>

      {/* Huygens probe on the +Z side */}
      <group position={[0, 1.42, 1.52]} rotation={[Math.PI / 2, 0, 0]}>
        <mesh geometry={shieldGeo} material={shield} />
        <mesh geometry={shieldGeo} material={shieldBack} position={[0, 0.1, 0]} scale={[0.985, 0.7, 0.985]} />
        <mesh material={white} position={[0, 0.5, 0]}>
          <cylinderGeometry args={[1.27, 1.33, 0.2, 48]} />
        </mesh>
        <mesh material={goldFine} position={[0, 0.54, 0]}>
          <cylinderGeometry args={[1.35, 1.35, 0.035, 48]} />
        </mesh>
      </group>
      <mesh material={metalFlat} position={[0, 1.42, 1.28]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[1.3, 1.38, 0.2, 48]} />
      </mesh>
      {[-60, 60, 180].map((deg) => {
        const a = (deg * Math.PI) / 180;
        return (
          <Strut
            key={deg}
            a={[Math.cos(a) * 0.95, 1.32, Math.sin(a) * 0.95]}
            b={[Math.cos(a) * 1.15, 1.42, 1.28 + 0.35 * Math.sin(a)]}
            r={0.03}
            mat={metal}
          />
        );
      })}

      {/* 3 RTGs around the lower module */}
      {rtgAngles.map((deg) => {
        const a = (deg * Math.PI) / 180;
        const p: [number, number, number] = [Math.cos(a) * 2.05, 0.42, Math.sin(a) * 2.05];
        const d: [number, number, number] = [Math.cos(a), -0.32, Math.sin(a)];
        return (
          <group key={deg}>
            <Aligned dir={d} pos={p}>
              <RTG r={0.215} len={0.62} fins={6} body={dark} fin={metal} band={goldFine} />
            </Aligned>
            <Strut a={[Math.cos(a) * 0.9, 0.62, Math.sin(a) * 0.9]} b={p} r={0.035} mat={dark} />
          </group>
        );
      })}

      {/* magnetometer boom (10.5 m) */}
      <Strut a={magBase} b={magTip} r={0.04} mat={dark} radial={8} />
      {[3.6, 7.1].map((t) => (
        <Aligned key={t} dir={magDir} pos={magPoint(t)}>
          <mesh material={goldFine}>
            <cylinderGeometry args={[0.075, 0.075, 0.26, 20]} />
          </mesh>
          <mesh material={dark} position={[0, 0.15, 0]}>
            <cylinderGeometry args={[0.085, 0.085, 0.05, 20]} />
          </mesh>
        </Aligned>
      ))}
      <mesh material={goldFine} position={magPoint(10.25)}>
        <boxGeometry args={[0.2, 0.2, 0.2]} />
      </mesh>

      {/* remote sensing pallet on the -Z side */}
      <group position={[0, 1.62, -1.45]}>
        <mesh material={gold}>
          <boxGeometry args={[1.15, 0.56, 0.5]} />
        </mesh>
        <mesh material={darkFlat} position={[0, 0.3, 0]}>
          <boxGeometry args={[0.9, 0.03, 0.42]} />
        </mesh>
        {[
          { x: 0.32, r: 0.16, py: 1.78, len: 0.7, m: metal },
          { x: -0.22, r: 0.15, py: 1.74, len: 0.56, m: dark },
          { x: -0.3, r: 0.13, py: 1.42, len: 0.46, m: white },
        ].map((c, i) => (
          <mesh key={i} position={[c.x, c.py - 1.62, -0.42 - c.len / 2]} rotation={[Math.PI / 2, 0, 0]} material={c.m}>
            <cylinderGeometry args={[c.r, c.r, c.len, 22]} />
          </mesh>
        ))}
        {[-0.5, 0.5].map((x) => (
          <Strut key={x} a={[x, -0.2, 0.2]} b={[x * 1.4, 0.55, 1.15]} r={0.028} mat={metal} />
        ))}
      </group>
    </group>
  );
}

/* ================================================================== */
/*  JUNO                                                              */
/*  3.5 m hex bus, 2.5 m HGA, three 9 × 2.7 m solar wings (20 m span)  */
/*  built from 11 panels, titanium vault, MAG boom on wing 3.          */
/* ================================================================== */

function SolarPanel({
  x,
  len,
  width,
  frame,
  cells,
  back,
  tilt = 0,
}: {
  x: number;
  len: number;
  width: number;
  frame: THREE.Material;
  cells: THREE.Material;
  back: THREE.Material;
  tilt?: number;
}) {
  return (
    <group position={[x, 0, 0]} rotation={[tilt, 0, 0]}>
      <mesh material={frame}>
        <boxGeometry args={[len, 0.085, width]} />
      </mesh>
      <mesh material={cells} position={[0, 0.052, 0]}>
        <boxGeometry args={[len - 0.07, 0.02, width - 0.06]} />
      </mesh>
      <mesh material={back} position={[0, -0.052, 0]}>
        <boxGeometry args={[len - 0.07, 0.02, width - 0.06]} />
      </mesh>
      {/* harness rail */}
      <mesh material={frame} position={[len * 0.5, -0.02, width * 0.5]}>
        <boxGeometry args={[len, 0.06, 0.07]} />
      </mesh>
      <mesh material={frame} position={[-len * 0.5, -0.02, width * 0.5]}>
        <boxGeometry args={[len, 0.06, 0.07]} />
      </mesh>
    </group>
  );
}

export function JunoModel({ kit, envMap }: { kit: MatKit; envMap: THREE.Texture | null }) {
  const root = useRef<THREE.Group>(null);
  useProbeEnv(root, envMap);
  const dishGeo = useDishGeometry(1.25, 0.3, 0.022, 96);

  const goldFlat = kit.get("gold", 2.5, 1.2, { flatShading: true });
  const gold = kit.get("gold", 2, 1);
  const goldFine = kit.get("gold", 1, 1);
  const metal = kit.get("metal", 2, 2, { color: "#cbc7be" });
  const metalFlat = kit.get("metal", 1.5, 1.5, { color: "#b0aba2", flatShading: true });
  const dark = kit.get("metal", 1, 1, { color: "#64605b", envMapIntensity: 0.6 });
  const darkFlat = kit.get("metal", 1, 1, { color: "#4c4945", flatShading: true, envMapIntensity: 0.55 });
  const whiteDish = kit.get("blanket", 2.5, 1.2, { color: "#f6f1e6", normalScale: 0.7, doubleSided: true });
  const blanket = kit.get("blanket", 2.5, 1.2, { color: "#e6e0d2" });
  const cells = kit.get("solar", 1, 1, { roughness: 2.1, envMapIntensity: 0.85 });
  const cellBack = kit.get("blanket", 1.5, 1, { color: "#d9d2c2" });
  const panelFrame = kit.get("metal", 2, 1, { color: "#c4c0b8" });

  const wingAngles = [0, 120, 240];
  const panelLen = 1.95;
  const panelGap = 0.055;
  const panelWidth = 2.65;
  const rootX = 2.15;
  const panelX = (i: number) => rootX + panelLen * (i + 0.5) + i * panelGap;
  const cellCount = (wing: number) => (wing === 2 ? 3 : 4);

  const sideFaces = useMemo(() => Array.from({ length: 6 }, (_, i) => ((i * 60 + 30) * Math.PI) / 180), []);

  return (
    <group ref={root}>
      {/* hexagonal two-deck bus */}
      <mesh material={blanket} position={[0, 0, 0]}>
        <cylinderGeometry args={[1.75, 1.75, 3.5, 6, 1]} />
      </mesh>
      <mesh material={goldFlat} position={[0, -0.35, 0]}>
        <cylinderGeometry args={[1.762, 1.762, 1.25, 6, 1]} />
      </mesh>
      <mesh material={metalFlat} position={[0, 1.76, 0]}>
        <cylinderGeometry args={[1.82, 1.82, 0.09, 6, 1]} />
      </mesh>
      <mesh material={metalFlat} position={[0, -1.76, 0]}>
        <cylinderGeometry args={[1.82, 1.82, 0.09, 6, 1]} />
      </mesh>
      <mesh material={metalFlat} position={[0, 0.78, 0]}>
        <cylinderGeometry args={[1.775, 1.775, 0.07, 6, 1]} />
      </mesh>
      {sideFaces.map((a, i) => {
        const r = 1.72;
        return (
          <group key={i}>
            {i % 2 === 0 ? (
              <mesh
                position={[Math.sin(a) * r, 0.95, Math.cos(a) * r]}
                rotation={[0, a, 0]}
                material={darkFlat}
              >
                <boxGeometry args={[0.62, 0.62, 0.04]} />
              </mesh>
            ) : null}
            <mesh
              position={[Math.sin(a) * r, -1.05, Math.cos(a) * r]}
              rotation={[0, a, 0]}
              material={gold}
            >
              <boxGeometry args={[0.72, 0.5, 0.035]} />
            </mesh>
          </group>
        );
      })}
      <mesh material={gold} position={[1.0, 0.2, 1.05]} rotation={[0, 0.6, 0]}>
        <boxGeometry args={[0.5, 0.8, 0.3]} />
      </mesh>

      {/* titanium radiation vault */}
      <mesh material={blanket} position={[0, 2.14, 0]}>
        <boxGeometry args={[0.86, 0.62, 0.86]} />
      </mesh>
      {[
        [0.45, 0.45],
        [-0.45, 0.45],
        [0.45, -0.45],
        [-0.45, -0.45],
      ].map(([x, z]) => (
        <mesh key={`${x}${z}`} material={metal} position={[x, 2.14, z]}>
          <boxGeometry args={[0.06, 0.66, 0.06]} />
        </mesh>
      ))}
      <mesh material={gold} position={[0, 2.47, 0]}>
        <boxGeometry args={[0.9, 0.035, 0.9]} />
      </mesh>

      {/* HGA 2.5 m + feed */}
      <mesh geometry={dishGeo} material={whiteDish} position={[0, 2.64, 0]} />
      <mesh material={whiteDish} position={[0, 2.56, 0]} rotation={[Math.PI, 0, 0]}>
        <sphereGeometry args={[0.55, 28, 12, 0, Math.PI * 2, 0, Math.PI * 0.36]} />
      </mesh>
      <Feed rimR={1.2} rimY={2.94} feedY={3.5} strutMat={metal} hornMat={whiteDish} capMat={goldFine} hornR={0.12} />
      <mesh material={metal} position={[0, 2.55, 0]}>
        <cylinderGeometry args={[0.46, 0.5, 0.16, 28]} />
      </mesh>

      {/* main engine (LEROS-1b) */}
      <mesh material={darkFlat} position={[0, -2.02, 0]}>
        <cylinderGeometry args={[0.5, 0.56, 0.42, 20]} />
      </mesh>
      <mesh material={dark} position={[0, -2.45, 0]}>
        <cylinderGeometry args={[0.26, 0.62, 0.62, 28, 1, true]} />
      </mesh>
      <mesh material={metal} position={[0, -2.8, 0]}>
        <cylinderGeometry args={[0.64, 0.64, 0.05, 28, 1, true]} />
      </mesh>
      {[0, 120, 240].map((deg) => {
        const a = (deg * Math.PI) / 180;
        return (
          <mesh key={deg} position={[Math.cos(a) * 0.62, 2.0, Math.sin(a) * 0.62]} material={dark}>
            <cylinderGeometry args={[0.07, 0.05, 0.2, 12]} />
          </mesh>
        );
      })}

      {/* three solar-array wings, 120° apart */}
      {wingAngles.map((deg, wi) => {
        const a = (deg * Math.PI) / 180;
        const n = cellCount(wi);
        const tip = rootX + panelLen * n + (n - 1) * panelGap;
        return (
          <group key={deg} rotation={[0, -a, 0]}>
            {/* bracket + gusset */}
            <mesh material={metal} position={[1.86, 0, 0]}>
              <boxGeometry args={[0.42, 0.5, 0.6]} />
            </mesh>
            <Strut a={[1.6, 0.55, 0.55]} b={[2.25, 0.1, 1.15]} r={0.045} mat={metal} />
            <Strut a={[1.6, 0.55, -0.55]} b={[2.25, 0.1, -1.15]} r={0.045} mat={metal} />
            {Array.from({ length: n }, (_, i) => (
              <SolarPanel
                key={i}
                x={panelX(i)}
                len={panelLen}
                width={panelWidth}
                frame={panelFrame}
                cells={cells}
                back={cellBack}
                tilt={wi === 1 && i === 3 ? 0.05 : 0}
              />
            ))}
            {/* hinges between panels */}
            {Array.from({ length: n - 1 }, (_, i) => {
              const xj = rootX + panelLen * (i + 1) + i * panelGap + panelGap * 0.5;
              return (
                <group key={i}>
                  <mesh material={metal} position={[xj, 0, 0.85]} rotation={[Math.PI / 2, 0, 0]}>
                    <cylinderGeometry args={[0.075, 0.075, 0.34, 14]} />
                  </mesh>
                  <mesh material={metal} position={[xj, 0, -0.85]} rotation={[Math.PI / 2, 0, 0]}>
                    <cylinderGeometry args={[0.075, 0.075, 0.34, 14]} />
                  </mesh>
                  <Strut a={[xj, 0.12, 0.7]} b={[xj + 0.22, 0.12, 0.7]} r={0.02} mat={panelFrame} />
                </group>
              );
            })}
            {/* third wing ends in the MAG boom instead of a fourth panel */}
            {wi === 2 ? (
              <group>
                <Strut a={[tip - 0.25, 0, 0]} b={[tip + 1.55, 0, 0]} r={0.05} mat={metal} />
                <Strut a={[tip - 0.2, 0, 0.55]} b={[tip + 0.9, 0.05, 0.18]} r={0.028} mat={dark} />
                <Strut a={[tip - 0.2, 0, -0.55]} b={[tip + 0.9, 0.05, -0.18]} r={0.028} mat={dark} />
                {[tip + 0.55, tip + 1.0, tip + 1.5].map((x, i) => (
                  <mesh key={x} material={i === 2 ? goldFine : dark} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[i === 2 ? 0.115 : 0.08, i === 2 ? 0.115 : 0.08, 0.22, 18]} />
                  </mesh>
                ))}
              </group>
            ) : null}
            <mesh material={cells} position={[rootX - 0.05, 0.07, 0]}>
              <boxGeometry args={[0.34, 0.02, 2.3]} />
            </mesh>
          </group>
        );
      })}
      {/* JunoCam + instrument deck */}
      <mesh material={darkFlat} position={[1.05, 2.0, 0.72]} rotation={[0, -0.9, 0]}>
        <boxGeometry args={[0.28, 0.24, 0.36]} />
      </mesh>
      <mesh material={dark} position={[1.24, 2.0, 0.86]} rotation={[Math.PI / 2, 0, -0.9]}>
        <cylinderGeometry args={[0.075, 0.075, 0.22, 16]} />
      </mesh>
    </group>
  );
}

/* ================================================================== */
/*  NEW HORIZONS                                                      */
/*  0.7 × 2.1 × 2.7 m triangular bus, 2.1 m HGA, RTG on a corner,      */
/*  LORRI / Ralph / Alice / SDC instruments.                           */
/* ================================================================== */

export function NewHorizonsModel({ kit, envMap }: { kit: MatKit; envMap: THREE.Texture | null }) {
  const root = useRef<THREE.Group>(null);
  useProbeEnv(root, envMap);
  const dishGeo = useDishGeometry(1.05, 0.24, 0.018, 96);

  const blanket = kit.get("blanket", 1.6, 1.1, { color: "#e4dfd3", normalScale: 0.9 });
  const metal = kit.get("metal", 1.5, 1.5, { color: "#cbc7be" });
  const metalFlat = kit.get("metal", 1.2, 1.2, { color: "#a9a49b", flatShading: true });
  const dark = kit.get("metal", 1, 1, { color: "#615d58", envMapIntensity: 0.6 });
  const gold = kit.get("gold", 1.5, 1.5);
  const whiteDish = kit.get("blanket", 2.2, 1.1, { color: "#f5f1e7", normalScale: 0.8, doubleSided: true });
  const cells = kit.get("solar", 1, 1, { roughness: 2.0, envMapIntensity: 0.8 });

  const busGeo = useMemo(() => {
    // flat front side (+X) 2.5 m across, apex at -X; 0.72 m thick
    const shape = new THREE.Shape();
    shape.moveTo(-1.3, 0);
    shape.lineTo(0.95, 1.25);
    shape.lineTo(0.95, -1.25);
    shape.lineTo(-1.3, 0);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.72,
      bevelEnabled: true,
      bevelSize: 0.035,
      bevelThickness: 0.035,
      bevelSegments: 2,
      curveSegments: 4,
    });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, -0.36, 0);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const dishX = 0.98; // dish vertex plane on the flat front side
  const rimX = dishX + 0.24;

  return (
    <group ref={root}>
      {/* triangular bus, blanket-covered honeycomb panels with alloy edges */}
      <mesh geometry={busGeo} material={[blanket, metalFlat]} />
      {/* gold MLI patches around the RTG mount */}
      <mesh material={gold} position={[-0.95, 0.0, 0.0]} rotation={[0, 0, 0]}>
        <boxGeometry args={[0.42, 0.78, 0.8]} />
      </mesh>
      <mesh material={gold} position={[-0.5, 0.0, 0.52]} rotation={[0, 0.35, 0]}>
        <boxGeometry args={[0.7, 0.76, 0.5]} />
      </mesh>

      {/* HGA 2.1 m, looking along +X */}
      <group position={[dishX, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <mesh geometry={dishGeo} material={whiteDish} />
        <mesh material={metal} position={[0, -0.08, 0]}>
          <cylinderGeometry args={[0.52, 0.46, 0.14, 32]} />
        </mesh>
        {Array.from({ length: 10 }, (_, i) => {
          const a = (i / 10) * Math.PI * 2;
          return (
            <Strut
              key={i}
              a={[Math.cos(a) * 0.18, -0.02, Math.sin(a) * 0.18]}
              b={[Math.cos(a) * 0.99, 0.2, Math.sin(a) * 0.99]}
              r={0.014}
              mat={metal}
              radial={5}
            />
          );
        })}
        <Feed rimR={1.0} rimY={rimX - dishX} feedY={0.72} strutMat={metal} hornMat={metal} capMat={gold} hornR={0.085} />
        {/* medium-gain antenna stacked on the feed */}
        <mesh material={metal} position={[0, 0.98, 0]}>
          <cylinderGeometry args={[0.13, 0.16, 0.22, 20]} />
        </mesh>
        <mesh material={dark} position={[0, 1.14, 0]}>
          <cylinderGeometry args={[0.035, 0.045, 0.14, 12]} />
        </mesh>
      </group>

      {/* instruments around the dish rim */}
      <group position={[0.72, 0.16, 1.13]}>
        <mesh material={metal} rotation={[0, 0, -Math.PI / 2]}>
          <cylinderGeometry args={[0.135, 0.135, 0.62, 26]} />
        </mesh>
        <mesh material={dark} position={[0.16, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
          <cylinderGeometry args={[0.15, 0.15, 0.08, 26]} />
        </mesh>
        <mesh material={dark} position={[0.32, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
          <cylinderGeometry args={[0.115, 0.115, 0.03, 24]} />
        </mesh>
      </group>
      <mesh material={gold} position={[0.72, -0.18, 1.12]}>
        <boxGeometry args={[0.34, 0.24, 0.3]} />
      </mesh>
      <mesh material={metal} position={[0.76, -0.36, -1.1]} rotation={[0, 0, -Math.PI / 2]}>
        <cylinderGeometry args={[0.105, 0.105, 0.44, 22]} />
      </mesh>
      <mesh material={dark} position={[0.74, 0.16, -1.12]} rotation={[0, 0, -Math.PI / 2]}>
        <cylinderGeometry args={[0.09, 0.09, 0.5, 20]} />
      </mesh>
      <mesh material={metal} position={[0.78, -0.12, 1.16]} rotation={[0, 0, -Math.PI / 2]}>
        <cylinderGeometry args={[0.075, 0.075, 0.3, 16]} />
      </mesh>

      {/* star trackers on the underside */}
      {[-0.42, -0.1].map((x) => (
        <mesh key={x} material={dark} position={[x, -0.42, -0.55]}>
          <cylinderGeometry args={[0.075, 0.09, 0.24, 16]} />
        </mesh>
      ))}
      {/* Student Dust Counter */}
      <mesh material={metalFlat} position={[0.05, -0.415, 0.55]}>
        <boxGeometry args={[0.3, 0.035, 0.26]} />
      </mesh>
      <mesh material={cells} position={[0.05, -0.435, 0.55]} rotation={[Math.PI / 2, 0, 0]}>
        <boxGeometry args={[0.24, 0.012, 0.2]} />
      </mesh>

      {/* GPHS-RTG on a boom from the apex vertex */}
      <Strut a={[-1.25, 0, 0]} b={[-1.55, 0, 0]} r={0.11} mat={metal} />
      <Aligned dir={[-1, 0, 0]} pos={[-2.05, 0, 0]}>
        <RTG r={0.21} len={1.05} fins={8} body={dark} fin={metal} band={gold} />
      </Aligned>
      <Strut a={[-1.3, 0.28, 0.3]} b={[-1.7, 0.12, 0.12]} r={0.032} mat={metal} />
      <Strut a={[-1.3, -0.28, -0.3]} b={[-1.7, -0.12, -0.12]} r={0.032} mat={metal} />

      {/* launch adapter ring + thrusters */}
      <mesh material={metalFlat} position={[0.1, -0.46, 0]}>
        <cylinderGeometry args={[0.46, 0.5, 0.16, 32, 1, true]} />
      </mesh>
      {[
        [-0.7, 0.5],
        [-0.7, -0.5],
        [0.45, 0.72],
        [0.45, -0.72],
      ].map(([x, z]) => (
        <mesh key={`${x}${z}`} material={dark} position={[x, -0.43, z]} rotation={[Math.PI, 0, 0]}>
          <cylinderGeometry args={[0.035, 0.06, 0.12, 12]} />
        </mesh>
      ))}
    </group>
  );
}

