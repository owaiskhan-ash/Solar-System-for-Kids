/**
 * Custom GLSL physical shader enhancers (`onBeforeCompile`) for hyper-realistic
 * aerospace materials:
 *  - JWST 100 nm vapor-deposited 24k gold on hexagonal beryllium mirror segments
 *  - JWST 5-layer Kapton E + doped-silicon / aluminum thin-film sunshield
 *  - Triple-junction GaAs & silicon photovoltaic solar cells under AR coverglass
 */

import type * as THREE from "three";

/**
 * Enhances a MeshPhysicalMaterial for JWST's 18 hexagonal gold-beryllium segments:
 * subtle optical micro-polishing radial sheen + warm high-angle gold Fresnel boost.
 */
export function applyGoldMirrorShader(mat: THREE.MeshPhysicalMaterial): void {
  mat.customProgramCacheKey = () => "jwst-gold-mirror-v1";
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <common>",
      `#include <common>
      varying vec3 vLocalMirrorPos;`,
    ).replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      vLocalMirrorPos = position;`,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <common>",
      `#include <common>
      varying vec3 vLocalMirrorPos;`,
    ).replace(
      "#include <roughnessmap_fragment>",
      `#include <roughnessmap_fragment>
      // Subtle hex-segment radial polishing micro-variation (1.32 m hex pitch)
      float hexWave = sin(vLocalMirrorPos.x * 4.75) * cos(vLocalMirrorPos.y * 4.75);
      roughnessFactor = clamp(roughnessFactor + hexWave * 0.012, 0.022, 0.085);`,
    ).replace(
      "#include <lights_fragment_end>",
      `#include <lights_fragment_end>
      // Physical 24k gold brilliance + grazing Fresnel luster across the 18 segments
      vec3 viewDirM = normalize(vViewPosition);
      float ndvM = clamp(dot(normal, viewDirM), 0.0, 1.0);
      float fresnelGold = pow(1.0 - ndvM, 2.8);
      reflectedLight.indirectSpecular += vec3(1.0, 0.77, 0.22) * (0.22 + fresnelGold * 0.45);`,
    );
  };
}

/**
 * Enhances a MeshPhysicalMaterial for photovoltaic cell arrays:
 * adds angle-dependent anti-reflective SiNₓ coverglass bluish-violet sheen
 * and crisp micro-grid specular response.
 */
export function applySolarCellShader(mat: THREE.MeshPhysicalMaterial, warmSilicon = false): void {
  mat.customProgramCacheKey = () => (warmSilicon ? "pv-cell-warm-v1" : "pv-cell-gaas-v1");
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <lights_fragment_end>",
      `#include <lights_fragment_end>
      vec3 vDirPV = normalize(vViewPosition);
      float ndvPV = clamp(dot(normal, vDirPV), 0.0, 1.0);
      float arShift = pow(1.0 - ndvPV, 2.6);
      vec3 arTint = ${warmSilicon ? "vec3(0.42, 0.30, 0.16)" : "vec3(0.14, 0.34, 0.92)"};
      reflectedLight.indirectSpecular += arTint * arShift * 0.22;`,
    );
  };
}

/**
 * Enhances JWST's doped-silicon Kapton sunshield layers with subtle rose-violet
 * grazing thin-film sheen matching Northrop Grumman / GSFC flight photographs.
 */
export function applySunshieldShader(mat: THREE.MeshPhysicalMaterial, siliconSide: boolean): void {
  mat.customProgramCacheKey = () => (siliconSide ? "jwst-shield-si-v1" : "jwst-shield-al-v1");
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <lights_fragment_end>",
      `#include <lights_fragment_end>
      vec3 vDirS = normalize(vViewPosition);
      float ndvS = clamp(dot(normal, vDirS), 0.0, 1.0);
      float rimS = pow(1.0 - ndvS, 2.2);
      vec3 filmCol = ${siliconSide ? "vec3(0.76, 0.44, 0.68)" : "vec3(0.68, 0.74, 0.88)"};
      reflectedLight.indirectSpecular += filmCol * rimS * 0.18;`,
    );
  };
}
