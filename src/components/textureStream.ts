import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { Vector3 } from "three";
import { registry, useStore } from "@/store";
import { stream } from "@/lib/texture";
import { useAssets } from "@/lib/assets";

export const constrained = ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4;
const position = new Vector3();

export function useMaps(id: string, urls: string[]) {
  const key = urls.join("|");
  const maps = useMemo(() => key.split("|").map(stream), [key]);
  const textures = useMemo(() => maps.map(m => m.texture), [maps]);
  useEffect(() => {
    maps.forEach(m => void m.set(512));
    const unsubscribe = useAssets.subscribe((s, prev) => {
      if (s.retry !== prev.retry) maps.forEach(m => m.retry());
    });
    return () => {
      unsubscribe();
      maps.forEach(m => m.dispose());
    };
  }, [maps]);

  const state = useMemo(() => ({ elapsed: 0, target: 512, current: 512 }), [maps]);
  useFrame(({ camera, size, gl }, dt) => {
    if (!useAssets.getState().ready) return;
    state.elapsed += dt;
    if (state.elapsed < 0.3) return;
    state.elapsed = 0;
    const { focus, quality, viewMode } = useStore.getState();
    const body = registry.get(id);
    const focused = focus === id;
    let target = 512;
    if (id === "sky") target = constrained ? 1024 : 2048;
    else if (id === "craft") {
      if (focus && focus !== "sun" && registry.get(focus) && !registry.get(focus)?.data) target = 2048;
    } else if (body && viewMode === "orbit") {
      const distance = Math.max(1e-10, camera.position.distanceTo(body.getPosition(position)));
      const pixels = size.height * camera.projectionMatrix.elements[5] * body.getRadius() / distance;
      if (pixels > (state.current >= 1024 ? 125 : 160)) target = 1024;
      if (focused) target = pixels > (state.current === 4096 ? 450 : 550) && quality !== "balanced" ? 4096 : 2048;
    }
    target = Math.min(target, constrained ? 1024 : gl.capabilities.maxTextureSize);
    // Require two consecutive samples to avoid transient fly-by allocations.
    if (target === state.target && target !== state.current) {
      if (state.current === 512 && urls.some(url => useAssets.getState().pending.has(url))) return;
      state.current = target;
      maps.forEach(m => void m.set(target));
    }
    state.target = target;
  });
  return textures;
}
