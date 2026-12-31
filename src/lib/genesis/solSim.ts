import { SOL_SIM_WASM_BASE64 } from "./solSimWasm";

export const RENDER_STRIDE = 8; // [px, py, pz, radius, temp_k, spin_phase, kind, alive]
export const SPARK_STRIDE = 6;  // [x, y, z, size, temp_norm, age_norm]
export const MAX_WORLDS = 32;
export const MAX_SPARKS = 512;

interface SolSimExports {
  memory: WebAssembly.Memory;
  sim_init: (count: number, seed: number) => void;
  sim_jump_epoch: (epoch: number, timelineT: number) => void;
  sim_scrub: (timelineT: number) => void;
  sim_step: (dt: number, timelineT: number) => void;
  sim_repack: (timelineT: number) => void;
  sim_trigger_theia: (timelineT: number) => void;
  sim_trigger_comet_shower: (timelineT: number) => void;
  sim_trigger_rogue_flyby: (timelineT: number) => void;
  sim_spawn_body: (x: number, y: number, z: number, timelineT: number) => void;
  sim_render_ptr: () => number;
  sim_render_len: () => number;
  sim_world_ptr: () => number;
  sim_world_len: () => number;
  sim_spark_ptr: () => number;
  sim_spark_len: () => number;
  sim_alive_count: () => number;
  sim_merger_count: () => number;
  sim_fragment_count: () => number;
  sim_protoplanet_count: () => number;
  sim_max_body_mass: () => number;
}

function decodeBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export interface GenesisStats {
  total: number;
  alive: number;
  protoplanets: number;
  mergers: number;
  fragments: number;
  maxBodyMass: number;
  stepMs: number;
}

export class SolSimEngine {
  private exports: SolSimExports;
  private totalCount = 0;
  public lastStepMs = 0;

  private constructor(exports: SolSimExports) {
    this.exports = exports;
  }

  static async create(): Promise<SolSimEngine> {
    const bytes = decodeBase64(SOL_SIM_WASM_BASE64);
    const { instance } = await WebAssembly.instantiate(bytes.buffer as ArrayBuffer, {});
    return new SolSimEngine(instance.exports as unknown as SolSimExports);
  }

  init(count: number, seed: number): void {
    this.totalCount = count;
    this.exports.sim_init(count, seed >>> 0);
  }

  scrub(timelineT: number): void {
    const t0 = performance.now();
    this.exports.sim_scrub(timelineT);
    this.lastStepMs = performance.now() - t0;
  }

  jumpEpoch(epoch: number, timelineT: number): void {
    const t0 = performance.now();
    this.exports.sim_jump_epoch(epoch, timelineT);
    this.lastStepMs = performance.now() - t0;
  }

  step(dt: number, timelineT: number): void {
    const t0 = performance.now();
    this.exports.sim_step(dt, timelineT);
    this.lastStepMs = performance.now() - t0;
  }

  repack(timelineT: number): void {
    this.exports.sim_repack(timelineT);
  }

  triggerTheia(timelineT: number): void {
    this.exports.sim_trigger_theia(timelineT);
  }

  triggerCometShower(timelineT: number): void {
    this.exports.sim_trigger_comet_shower(timelineT);
  }

  triggerRogueFlyby(timelineT: number): void {
    this.exports.sim_trigger_rogue_flyby(timelineT);
  }

  spawnBody(x: number, y: number, z: number, timelineT: number): void {
    this.exports.sim_spawn_body(x, y, z, timelineT);
  }

  getRenderView(): Float32Array {
    return new Float32Array(
      this.exports.memory.buffer,
      this.exports.sim_render_ptr(),
      this.exports.sim_render_len()
    );
  }

  getWorldView(): Float32Array {
    return new Float32Array(
      this.exports.memory.buffer,
      this.exports.sim_world_ptr(),
      this.exports.sim_world_len()
    );
  }

  getSparkView(): Float32Array {
    return new Float32Array(
      this.exports.memory.buffer,
      this.exports.sim_spark_ptr(),
      this.exports.sim_spark_len()
    );
  }

  getStats(): GenesisStats {
    return {
      total: this.totalCount,
      alive: this.exports.sim_alive_count(),
      protoplanets: this.exports.sim_protoplanet_count(),
      mergers: this.exports.sim_merger_count(),
      fragments: this.exports.sim_fragment_count(),
      maxBodyMass: this.exports.sim_max_body_mass(),
      stepMs: this.lastStepMs,
    };
  }
}
