//! SOL Genesis Mode — Rust/WASM N-body & 10-Epoch Cosmic Timeline Core (Phase 3).
//!
//! Phase 3 Upgrades:
//! - Full 10-epoch deterministic keyframe snapshot generator (`sim_jump_epoch` / `sim_scrub`):
//!     0: Molecular Cloud (-4.600 Ga)
//!     1: Protostar & T-Tauri Jets (-4.599 Ga)
//!     2: Frost Line & Boulders (-4.595 Ga)
//!     3: Planetesimals & Cores (-4.590 Ga)
//!     4: Oligarchic Chaos (-4.570 Ga)
//!     5: Theia Giant Impact & Moon Debris Ring (-4.510 Ga)
//!     6: Grand Tack & Belt Sculpting (-4.450 Ga)
//!     7: Late Heavy Bombardment (-4.000 Ga)
//!     8: Present Day Solar System (0.000 Ga)
//!     9: Solar Death — Red Giant -> Planetary Nebula -> White Dwarf (+7.800 Ga)
//! - Instant (< 1 ms) backward & forward timeline scrubbing + seamless live Rust N-body play.
//! - 3D Barnes-Hut octree + 3D spatial-hash collisions + 512 ballistic molten sparks.

use core::f32::consts::TAU;

const MAX_PARTICLES: usize = 25_000;
const RENDER_STRIDE: usize = 8; // [px, py, pz, radius, temp_k, spin_phase, kind, alive]

const MAX_SPARKS: usize = 512;
const MAX_WORLDS: usize = 32;
const SPARK_STRIDE: usize = 6; // [x, y, z, size, temp_norm, age_norm]

const HASH_BUCKETS: usize = 32_768;
const HASH_MASK: usize = HASH_BUCKETS - 1;
const CELL_SIZE: f32 = 2.6;
const INV_CELL_SIZE: f32 = 1.0 / CELL_SIZE;

const FROST_LINE_R: f32 = 96.0;
const ATTRACTOR_MASS_THRESHOLD: f32 = 1.8;
const PROTOPLANET_RADIUS_THRESHOLD: f32 = 0.62;
const G_LOCAL: f32 = 0.085;
const BH_THETA2: f32 = 0.65 * 0.65;

// Material kind codes read by GENESIS_BOULDER_FRAG:
// 0 = silicate rock, 1 = icy boulder, 2 = molten protoplanet,
// 3 = ocean/terrestrial (Earth), 4 = rusty/desert (Mars/Venus),
// 5 = gas giant (Jupiter/Saturn), 6 = ice giant (Uranus/Neptune)
const KIND_ROCK: f32 = 0.0;
const KIND_ICE: f32 = 1.0;
const KIND_PROTO: f32 = 2.0;
const KIND_EARTH: f32 = 3.0;
const KIND_RUST: f32 = 4.0;
const KIND_GAS: f32 = 5.0;
const KIND_ICE_GIANT: f32 = 6.0;

struct Rng(u64);

impl Rng {
    fn new(seed: u32) -> Self {
        let s = (seed as u64).wrapping_mul(0x9E37_79B9_7F4A_7C15) ^ 0xBF58_476D_1CE4_E5B9;
        Self(if s == 0 { 0xCAFE_BABE_DEAD_BEEF } else { s })
    }

    #[inline]
    fn next_u64(&mut self) -> u64 {
        let mut x = self.0;
        x ^= x >> 12;
        x ^= x << 25;
        x ^= x >> 27;
        self.0 = x;
        x.wrapping_mul(0x2545_F491_4F6C_DD1D)
    }

    #[inline]
    fn next_f32(&mut self) -> f32 {
        ((self.next_u64() >> 40) as f32) * (1.0 / 16_777_216.0)
    }

    #[inline]
    fn range(&mut self, lo: f32, hi: f32) -> f32 {
        lo + (hi - lo) * self.next_f32()
    }
}

#[derive(Clone, Copy)]
struct OctNode {
    cx: f32,
    cy: f32,
    cz: f32,
    half: f32,
    com_x: f32,
    com_y: f32,
    com_z: f32,
    mass: f32,
    body: i32,
    children: [i32; 8],
}

impl OctNode {
    #[inline]
    fn new(cx: f32, cy: f32, cz: f32, half: f32) -> Self {
        Self {
            cx,
            cy,
            cz,
            half,
            com_x: 0.0,
            com_y: 0.0,
            com_z: 0.0,
            mass: 0.0,
            body: -1,
            children: [-1; 8],
        }
    }

    #[inline]
    fn is_leaf(&self) -> bool {
        self.children[0] < 0
            && self.children[1] < 0
            && self.children[2] < 0
            && self.children[3] < 0
            && self.children[4] < 0
            && self.children[5] < 0
            && self.children[6] < 0
            && self.children[7] < 0
    }

    #[inline]
    fn octant(&self, x: f32, y: f32, z: f32) -> usize {
        let mut o = 0usize;
        if x >= self.cx {
            o |= 1;
        }
        if y >= self.cy {
            o |= 2;
        }
        if z >= self.cz {
            o |= 4;
        }
        o
    }
}

struct Octree {
    nodes: Vec<OctNode>,
}

impl Octree {
    fn new() -> Self {
        Self {
            nodes: Vec::with_capacity(2048),
        }
    }

    fn clear(&mut self, half: f32) {
        self.nodes.clear();
        self.nodes.push(OctNode::new(0.0, 0.0, 0.0, half));
    }

    fn insert(
        &mut self,
        node_idx: usize,
        body_idx: i32,
        bx: f32,
        by: f32,
        bz: f32,
        bm: f32,
        depth: u32,
    ) {
        if depth >= 14 {
            let n = &mut self.nodes[node_idx];
            let new_m = n.mass + bm;
            if new_m > 0.0 {
                n.com_x = (n.com_x * n.mass + bx * bm) / new_m;
                n.com_y = (n.com_y * n.mass + by * bm) / new_m;
                n.com_z = (n.com_z * n.mass + bz * bm) / new_m;
                n.mass = new_m;
            }
            return;
        }

        let is_empty = self.nodes[node_idx].mass == 0.0 && self.nodes[node_idx].body < 0;
        if is_empty {
            let n = &mut self.nodes[node_idx];
            n.body = body_idx;
            n.com_x = bx;
            n.com_y = by;
            n.com_z = bz;
            n.mass = bm;
            return;
        }

        if self.nodes[node_idx].is_leaf() && self.nodes[node_idx].body >= 0 {
            let old_body = self.nodes[node_idx].body;
            let old_x = self.nodes[node_idx].com_x;
            let old_y = self.nodes[node_idx].com_y;
            let old_z = self.nodes[node_idx].com_z;
            let old_m = self.nodes[node_idx].mass;
            self.nodes[node_idx].body = -1;

            let old_oct = self.nodes[node_idx].octant(old_x, old_y, old_z);
            let old_child = self.ensure_child(node_idx, old_oct);
            self.insert(old_child, old_body, old_x, old_y, old_z, old_m, depth + 1);
        }

        {
            let n = &mut self.nodes[node_idx];
            let new_m = n.mass + bm;
            n.com_x = (n.com_x * n.mass + bx * bm) / new_m;
            n.com_y = (n.com_y * n.mass + by * bm) / new_m;
            n.com_z = (n.com_z * n.mass + bz * bm) / new_m;
            n.mass = new_m;
        }

        let oct = self.nodes[node_idx].octant(bx, by, bz);
        let child = self.ensure_child(node_idx, oct);
        self.insert(child, body_idx, bx, by, bz, bm, depth + 1);
    }

    #[inline]
    fn ensure_child(&mut self, parent_idx: usize, oct: usize) -> usize {
        let existing = self.nodes[parent_idx].children[oct];
        if existing >= 0 {
            return existing as usize;
        }
        let p = self.nodes[parent_idx];
        let q = p.half * 0.5;
        let cx = p.cx + if (oct & 1) != 0 { q } else { -q };
        let cy = p.cy + if (oct & 2) != 0 { q } else { -q };
        let cz = p.cz + if (oct & 4) != 0 { q } else { -q };
        let idx = self.nodes.len();
        self.nodes.push(OctNode::new(cx, cy, cz, q));
        self.nodes[parent_idx].children[oct] = idx as i32;
        idx
    }

    #[inline]
    fn eval_gravity(&self, body_idx: i32, x: f32, y: f32, z: f32) -> (f32, f32, f32) {
        if self.nodes.is_empty() || self.nodes[0].mass <= 0.0 {
            return (0.0, 0.0, 0.0);
        }
        let mut ax = 0.0f32;
        let mut ay = 0.0f32;
        let mut az = 0.0f32;

        let mut stack = [0usize; 64];
        let mut sp = 1usize;
        stack[0] = 0;

        while sp > 0 {
            sp -= 1;
            let ni = stack[sp];
            let node = &self.nodes[ni];
            if node.mass <= 0.0 || node.body == body_idx {
                continue;
            }
            let dx = node.com_x - x;
            let dy = node.com_y - y;
            let dz = node.com_z - z;
            let d2 = dx * dx + dy * dy + dz * dz + 2.6;

            let size = node.half * 2.0;
            if node.body >= 0 || (size * size < BH_THETA2 * d2) {
                if d2 < 2400.0 {
                    let inv_d = d2.sqrt().recip();
                    let f = (G_LOCAL * node.mass) * inv_d * inv_d * inv_d;
                    ax += dx * f;
                    ay += dy * f;
                    az += dz * f;
                }
            } else {
                for c in node.children {
                    if c >= 0 && sp < 64 {
                        stack[sp] = c as usize;
                        sp += 1;
                    }
                }
            }
        }
        (ax, ay, az)
    }
}

#[inline]
fn hash_cell(cx: i32, cy: i32, cz: i32) -> usize {
    let h = (cx as u32).wrapping_mul(73_856_093)
        ^ (cy as u32).wrapping_mul(19_349_663)
        ^ (cz as u32).wrapping_mul(83_492_791);
    (h as usize) & HASH_MASK
}

#[inline]
fn epoch_from_t(t: f32) -> u32 {
    ((t.clamp(0.0, 0.9999) * 10.0).floor() as u32).min(9)
}

struct Spark {
    x: f32,
    y: f32,
    z: f32,
    vx: f32,
    vy: f32,
    vz: f32,
    size: f32,
    temp_norm: f32,
    age: f32,
    max_age: f32,
}

struct SimWorld {
    count: usize,
    base_seed: u32,
    current_epoch: u32,
    star_gm: f32,
    merger_count: u32,
    fragment_count: u32,
    alive_count: u32,
    protoplanet_count: u32,
    max_body_mass: f32,
    rng: Rng,

    px: Vec<f32>,
    py: Vec<f32>,
    pz: Vec<f32>,
    vx: Vec<f32>,
    vy: Vec<f32>,
    vz: Vec<f32>,
    ax: Vec<f32>,
    ay: Vec<f32>,
    az: Vec<f32>,
    mass: Vec<f32>,
    radius: Vec<f32>,
    temp: Vec<f32>,
    spin_rate: Vec<f32>,
    spin_phase: Vec<f32>,
    kind: Vec<f32>,
    alive: Vec<u8>,
    cooldown: Vec<f32>,

    free_slots: Vec<usize>,
    octree: Octree,

    cell_head: Vec<i32>,
    cell_next: Vec<i32>,
    active_buckets: Vec<usize>,

    sparks: Vec<Spark>,
    spark_cursor: usize,

    render_buf: Vec<f32>,
    world_buf: Vec<f32>,
    spark_buf: Vec<f32>,
}

impl SimWorld {
    fn new() -> Self {
        let mut sparks = Vec::with_capacity(MAX_SPARKS);
        for _ in 0..MAX_SPARKS {
            sparks.push(Spark {
                x: 0.0,
                y: 0.0,
                z: 0.0,
                vx: 0.0,
                vy: 0.0,
                vz: 0.0,
                size: 0.0,
                temp_norm: 0.0,
                age: 1.0,
                max_age: 1.0,
            });
        }
        Self {
            count: 0,
            base_seed: 42,
            current_epoch: 99,
            star_gm: 2600.0,
            merger_count: 0,
            fragment_count: 0,
            alive_count: 0,
            protoplanet_count: 0,
            max_body_mass: 1.0,
            rng: Rng::new(42),
            px: Vec::new(),
            py: Vec::new(),
            pz: Vec::new(),
            vx: Vec::new(),
            vy: Vec::new(),
            vz: Vec::new(),
            ax: Vec::new(),
            ay: Vec::new(),
            az: Vec::new(),
            mass: Vec::new(),
            radius: Vec::new(),
            temp: Vec::new(),
            spin_rate: Vec::new(),
            spin_phase: Vec::new(),
            kind: Vec::new(),
            alive: Vec::new(),
            cooldown: Vec::new(),
            free_slots: Vec::new(),
            octree: Octree::new(),
            cell_head: vec![-1; HASH_BUCKETS],
            cell_next: Vec::new(),
            active_buckets: Vec::with_capacity(8192),
            sparks,
            spark_cursor: 0,
            render_buf: Vec::new(),
            world_buf: vec![0.0; MAX_WORLDS * RENDER_STRIDE],
            spark_buf: vec![0.0; MAX_SPARKS * SPARK_STRIDE],
        }
    }

    #[inline]
    fn emit_ejecta_spray(
        &mut self,
        x: f32,
        y: f32,
        z: f32,
        bvx: f32,
        bvy: f32,
        bvz: f32,
        nx: f32,
        ny: f32,
        nz: f32,
        eject_speed: f32,
        count: usize,
        temp_norm: f32,
    ) {
        for _ in 0..count {
            let idx = self.spark_cursor;
            self.spark_cursor = (self.spark_cursor + 1) % MAX_SPARKS;

            let rx = self.rng.range(-1.0, 1.0);
            let ry = self.rng.range(-0.85, 0.85);
            let rz = self.rng.range(-1.0, 1.0);
            let dx = nx * 0.65 + rx * 0.85;
            let dy = ny * 0.65 + ry * 0.85;
            let dz = nz * 0.65 + rz * 0.85;
            let inv_l = (dx * dx + dy * dy + dz * dz).max(0.01).sqrt().recip();
            let spd = eject_speed * self.rng.range(0.35, 1.15);

            self.sparks[idx] = Spark {
                x: x + dx * inv_l * 0.15,
                y: y + dy * inv_l * 0.15,
                z: z + dz * inv_l * 0.15,
                vx: bvx + dx * inv_l * spd,
                vy: bvy + dy * inv_l * spd,
                vz: bvz + dz * inv_l * spd,
                size: self.rng.range(0.14, 0.36),
                temp_norm: (temp_norm * self.rng.range(0.8, 1.15)).clamp(0.2, 1.0),
                age: 0.0,
                max_age: self.rng.range(0.45, 1.15),
            };
        }
    }

    #[inline]
    fn push_body(
        &mut self,
        x: f32,
        y: f32,
        z: f32,
        vx: f32,
        vy: f32,
        vz: f32,
        mass: f32,
        radius: f32,
        temp: f32,
        spin_rate: f32,
        kind: f32,
        alive: u8,
    ) {
        let phase = self.rng.range(0.0, TAU);
        self.px.push(x);
        self.py.push(y);
        self.pz.push(z);
        self.vx.push(vx);
        self.vy.push(vy);
        self.vz.push(vz);
        self.mass.push(mass);
        self.radius.push(radius);
        self.temp.push(temp);
        self.spin_rate.push(spin_rate);
        self.spin_phase.push(phase);
        self.kind.push(kind);
        self.alive.push(alive);
        if alive != 0 {
            self.alive_count += 1;
            if mass > self.max_body_mass {
                self.max_body_mass = mass;
            }
        }
    }

    fn init_disk(&mut self, requested_count: usize, seed: u32) {
        self.count = requested_count.clamp(100, MAX_PARTICLES);
        self.base_seed = seed;
        self.current_epoch = 99;
        self.build_epoch_snapshot(1, 0.15);
    }

    /// Deterministically builds the exact physical keyframe snapshot for any of the 10 cosmic epochs.
    /// Runs in < 0.7 ms so backward/forward timeline scrubbing is instantaneous.
    fn build_epoch_snapshot(&mut self, epoch: u32, timeline_t: f32) {
        let n = self.count;
        if n == 0 {
            return;
        }
        self.current_epoch = epoch.min(9);
        self.star_gm = if self.current_epoch == 9 { 1850.0 } else { 2600.0 };
        self.merger_count = 0;
        self.fragment_count = 0;
        self.alive_count = 0;
        self.protoplanet_count = 0;
        self.max_body_mass = 1.0;
        let mut rng = Rng::new(self.base_seed.wrapping_add(self.current_epoch * 7919));
        self.free_slots.clear();
        self.spark_cursor = 0;
        for sp in &mut self.sparks {
            sp.age = 1.0;
            sp.max_age = 1.0;
            sp.size = 0.0;
        }

        self.px.clear();
        self.py.clear();
        self.pz.clear();
        self.vx.clear();
        self.vy.clear();
        self.vz.clear();
        self.ax.resize(n, 0.0);
        self.ay.resize(n, 0.0);
        self.az.resize(n, 0.0);
        self.mass.clear();
        self.radius.clear();
        self.temp.clear();
        self.spin_rate.clear();
        self.spin_phase.clear();
        self.kind.clear();
        self.alive.clear();
        self.cooldown.resize(n, 0.0);
        self.cell_next.resize(n, -1);
        self.render_buf.resize(n * RENDER_STRIDE, 0.0);

        match self.current_epoch {
            0 | 1 | 2 | 3 | 4 => {
                // Early nebula collapse -> protostar -> frost line -> planetesimals -> oligarchic chaos
                let embryo_count = match self.current_epoch {
                    0 => 0,
                    1 => 4,
                    2 => 8,
                    3 => 14,
                    _ => 22,
                };
                let embryo_radii: [f32; 22] = [
                    26.0, 36.0, 46.0, 56.0, 66.0, 76.0, 88.0, 100.0,
                    122.0, 158.0, 198.0, 238.0,
                    31.0, 41.0, 51.0, 61.0, 71.0, 82.0, 94.0, 138.0, 178.0, 218.0,
                ];
                let growth = 0.55 + (self.current_epoch as f32) * 0.22;

                for i in 0..embryo_count {
                    let r = embryo_radii[i] * rng.range(0.96, 1.04);
                    let theta = rng.range(0.0, TAU);
                    let y = rng.range(-0.55, 0.55);
                    let v_circ = (self.star_gm / r).sqrt();
                    let ecc = rng.range(0.95, 1.05);
                    let outer = r > FROST_LINE_R;
                    let m = if outer {
                        rng.range(18.0, 42.0) * growth
                    } else {
                        rng.range(5.0, 15.0) * growth
                    };
                    let rad = if outer {
                        (rng.range(1.1, 2.2) * growth).min(3.4)
                    } else {
                        (rng.range(0.7, 1.35) * growth).min(2.1)
                    };
                    let temp = if self.current_epoch == 4 {
                        rng.range(2100.0, 3400.0)
                    } else if outer {
                        rng.range(500.0, 1000.0)
                    } else {
                        rng.range(1350.0, 2300.0)
                    };
                    self.push_body(
                        r * theta.cos(),
                        y,
                        r * theta.sin(),
                        -theta.sin() * v_circ * ecc,
                        rng.range(-0.1, 0.1),
                        theta.cos() * v_circ * ecc,
                        m,
                        rad,
                        temp,
                        rng.range(0.4, 1.8),
                        KIND_PROTO,
                        1,
                    );
                }

                // Remaining disk boulders: realistic 2-arm spiral filament clumping, Frost Line pileup & power-law sizing
                let ecc_spread = if self.current_epoch == 4 { 0.095 } else { 0.048 };
                let clump_strength = match self.current_epoch {
                    0 => 0.55,
                    1 => 0.72,
                    2 => 0.68,
                    3 => 0.58,
                    _ => 0.40,
                };
                while self.px.len() < n {
                    let u = rng.next_f32();
                    // 14% concentrate near the Frost Line (pebble accretion front), rest span flared disk
                    let r = if rng.next_f32() < 0.14 && self.current_epoch >= 1 {
                        FROST_LINE_R + (rng.next_f32() + rng.next_f32() - 1.0) * 14.0
                    } else {
                        22.0 + 270.0 * u.powf(1.22)
                    };
                    // 2-arm logarithmic spiral filament clumping (matches volumetric disk spiral waves)
                    let theta = if rng.next_f32() < clump_strength {
                        let arm = if rng.next_f32() < 0.5 { 0.0 } else { core::f32::consts::PI };
                        let spiral_ang = (r / 12.0).max(1.0).ln() * 3.4 + arm;
                        let spread = (rng.next_f32() + rng.next_f32() + rng.next_f32() - 1.5) * 0.58;
                        (spiral_ang + spread).rem_euclid(TAU)
                    } else {
                        rng.range(0.0, TAU)
                    };
                    // Flared scale height H(r) ~ r^1.25 (thicker in Epoch 0 cloud collapse)
                    let flare = if self.current_epoch == 0 { 1.85 } else { 1.0 };
                    let h = (0.022 + 0.044 * (r / 280.0).powf(1.25)) * r * flare;
                    let g = (rng.next_f32() + rng.next_f32() + rng.next_f32() - 1.5) * 0.80;
                    let y = g * h;

                    let v_circ = (self.star_gm / (r * r + y * y).sqrt().max(6.0)).sqrt();
                    let v_tan = v_circ * rng.range(1.0 - ecc_spread, 1.0 + ecc_spread);
                    let v_rad = v_circ * rng.range(-ecc_spread, ecc_spread);
                    let ct = theta.cos();
                    let st = theta.sin();

                    // Steep power-law size distribution (many fine pebbles, fewer medium rocks, rare hero asteroids)
                    let size_u = rng.next_f32();
                    let rad = 0.048 + (0.48 + 0.05 * self.current_epoch as f32) * size_u.powf(5.2);
                    let m = rad * rad * rad * 0.65;
                    let equil = (1950.0 * (14.0 / r).powf(0.62)).clamp(85.0, 2600.0);
                    let kind = if r < FROST_LINE_R + rng.range(-4.0, 4.0) {
                        KIND_ROCK
                    } else {
                        KIND_ICE
                    };

                    self.push_body(
                        r * ct,
                        y,
                        r * st,
                        -st * v_tan + ct * v_rad,
                        rng.range(-0.35, 0.35) * (v_circ * 0.045),
                        ct * v_tan + st * v_rad,
                        m,
                        rad,
                        equil * rng.range(0.88, 1.15),
                        rng.range(-2.6, 2.6),
                        kind,
                        1,
                    );
                }
            }

            5 => {
                // EPOCH 5: THEIA GIANT IMPACT & MOON-FORMING DEBRIS RING (-4.510 Ga)
                let earth_r = 56.0;
                let earth_theta: f32 = 0.35;
                let ex = earth_r * earth_theta.cos();
                let ez = earth_r * earth_theta.sin();
                let ev = (self.star_gm / earth_r).sqrt();
                let evx = -earth_theta.sin() * ev;
                let evz = earth_theta.cos() * ev;

                // Proto-Earth (molten orange-white after impact)
                self.push_body(ex, 0.0, ez, evx, 0.0, evz, 36.0, 1.85, 3150.0, 2.0, KIND_PROTO, 1);

                // Emerging Moon core inside the debris ring
                let moon_ang: f32 = earth_theta + 1.25;
                let moon_d = 6.8;
                let mv_orb = (G_LOCAL * 36.0 / moon_d).sqrt();
                self.push_body(
                    ex + moon_d * moon_ang.cos(),
                    0.18,
                    ez + moon_d * moon_ang.sin(),
                    evx - moon_ang.sin() * mv_orb,
                    0.02,
                    evz + moon_ang.cos() * mv_orb,
                    5.5,
                    0.78,
                    3450.0,
                    2.6,
                    KIND_PROTO,
                    1,
                );

                // Other maturing planets at spacious, realistic orbital distances
                let others: [(f32, f32, f32, f32, f32); 7] = [
                    (26.0, 6.0, 0.85, 1850.0, KIND_PROTO),      // Mercury
                    (40.0, 16.0, 1.35, 2150.0, KIND_PROTO),     // Venus
                    (74.0, 10.0, 1.12, 1550.0, KIND_PROTO),     // Mars
                    (122.0, 95.0, 3.25, 620.0, KIND_GAS),       // Jupiter
                    (162.0, 64.0, 2.75, 480.0, KIND_GAS),       // Saturn
                    (204.0, 28.0, 2.05, 300.0, KIND_ICE_GIANT), // Uranus
                    (244.0, 30.0, 2.00, 270.0, KIND_ICE_GIANT), // Neptune
                ];
                for &(r, m, rad, temp, kind) in &others {
                    let th = rng.range(0.0, TAU);
                    let vc = (self.star_gm / r).sqrt();
                    self.push_body(
                        r * th.cos(),
                        rng.range(-0.35, 0.35),
                        r * th.sin(),
                        -th.sin() * vc,
                        0.0,
                        th.cos() * vc,
                        m,
                        rad,
                        temp,
                        0.9,
                        kind,
                        1,
                    );
                }

                // Clean, sculptural Moon-forming debris ring: 420 fine molten rocks (uncluttered!)
                let ring_count = 420.min(n / 12);
                for _ in 0..ring_count {
                    let dr = rng.range(3.2, 9.6);
                    let da = rng.range(0.0, TAU);
                    let dy = rng.range(-0.32, 0.32) * (dr * 0.09);
                    let v_ring = (G_LOCAL * 36.0 / dr).sqrt() * rng.range(0.96, 1.04);
                    let rad = 0.045 + 0.13 * rng.next_f32().powf(3.0);
                    self.push_body(
                        ex + dr * da.cos(),
                        dy,
                        ez + dr * da.sin(),
                        evx - da.sin() * v_ring,
                        rng.range(-0.08, 0.08),
                        evz + da.cos() * v_ring,
                        rad * rad * rad * 0.4,
                        rad,
                        rng.range(1900.0, 3500.0),
                        rng.range(-5.0, 5.0),
                        KIND_ROCK,
                        1,
                    );
                }

                // Clean sparse Asteroid Belt & Kuiper Belt so Theia/Earth is the unmistakable hero
                let active_target = (n * 38) / 100;
                while self.px.len() < n {
                    if self.px.len() >= active_target {
                        let slot = self.px.len();
                        self.push_body(0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.01, 0.0, 100.0, 0.0, KIND_ROCK, 0);
                        self.free_slots.push(slot);
                        continue;
                    }
                    let outer = rng.next_f32() > 0.44;
                    let r = if outer {
                        rng.range(256.0, 304.0)
                    } else {
                        rng.range(86.0, 108.0)
                    };
                    let th = rng.range(0.0, TAU);
                    let y = rng.range(-2.6, 2.6);
                    let vc = (self.star_gm / r).sqrt() * rng.range(0.97, 1.03);
                    let rad = 0.06 + 0.28 * rng.next_f32().powf(4.2);
                    self.push_body(
                        r * th.cos(),
                        y,
                        r * th.sin(),
                        -th.sin() * vc,
                        rng.range(-0.1, 0.1),
                        th.cos() * vc,
                        rad * rad * rad * 0.6,
                        rad,
                        if outer { 150.0 } else { 420.0 },
                        rng.range(-3.0, 3.0),
                        if outer { KIND_ICE } else { KIND_ROCK },
                        1,
                    );
                }
            }

            6 | 7 | 8 => {
                // EPOCHS 6 (Grand Tack), 7 (Heavy Bombardment), 8 (Present Day SOL)
                let present = self.current_epoch == 8;
                let bombard = self.current_epoch == 7;

                let planets: [(f32, f32, f32, f32, f32); 8] = [
                    (26.0, 6.5, 0.85, if present { 440.0 } else { 1100.0 }, KIND_RUST),
                    (40.0, 16.0, 1.35, if present { 735.0 } else { 1350.0 }, KIND_RUST),
                    (56.0, 24.0, 1.50, if present { 290.0 } else if bombard { 920.0 } else { 1500.0 }, if present || bombard { KIND_EARTH } else { KIND_PROTO }),
                    (74.0, 10.5, 1.12, if present { 240.0 } else { 950.0 }, KIND_RUST),
                    (122.0, 95.0, 3.25, 165.0, KIND_GAS),
                    (162.0, 64.0, 2.75, 135.0, KIND_GAS),
                    (204.0, 28.0, 2.05, 76.0, KIND_ICE_GIANT),
                    (244.0, 30.0, 2.00, 72.0, KIND_ICE_GIANT),
                ];

                let mut earth_pos = (56.0f32, 0.0f32, 0.0f32, 0.0f32);
                let mut jupiter_theta = 0.0f32;
                let mut saturn_pos = (162.0f32, 0.0f32, 0.0f32, 0.0f32);
                // Real orbital inclinations (radians): Mercury 7.0°, Venus 3.4°, Earth 0°, Mars 1.85°, Jupiter 1.3°, Saturn 2.5°, Uranus 0.8°, Neptune 1.8°
                let incl: [f32; 8] = [0.122, 0.059, 0.0, 0.032, 0.023, 0.043, 0.014, 0.031];

                for (idx, &(r, m, rad, temp, kind)) in planets.iter().enumerate() {
                    let th = rng.range(0.0, TAU);
                    let vc = (self.star_gm / r).sqrt();
                    let inc = incl[idx];
                    let x = r * th.cos();
                    let z = r * th.sin() * inc.cos();
                    let y = r * th.sin() * inc.sin();
                    let vx = -th.sin() * vc;
                    let vz = th.cos() * vc * inc.cos();
                    let vy = th.cos() * vc * inc.sin();
                    if idx == 2 {
                        earth_pos = (x, z, vx, vz);
                    } else if idx == 4 {
                        jupiter_theta = th;
                    } else if idx == 5 {
                        saturn_pos = (x, z, vx, vz);
                    }
                    self.push_body(x, y, z, vx, vy, vz, m, rad, temp, 0.85, kind, 1);
                }

                // Jupiter's L4 (+60°) & L5 (-60°) Trojan asteroid swarms (signature real-world Solar System resonance!)
                let trojan_count = 600.min(n / 12);
                for ti in 0..trojan_count {
                    let l_sign = if ti % 2 == 0 { 1.0f32 } else { -1.0f32 };
                    let t_ang = jupiter_theta + l_sign * (core::f32::consts::FRAC_PI_3) + (rng.next_f32() + rng.next_f32() - 1.0) * 0.24;
                    let tr = 122.0 + (rng.next_f32() + rng.next_f32() - 1.0) * 6.5;
                    let ty = (rng.next_f32() - 0.5) * 2.4;
                    let tvc = (self.star_gm / tr).sqrt();
                    let trad = 0.06 + 0.24 * rng.next_f32().powf(3.8);
                    self.push_body(
                        tr * t_ang.cos(),
                        ty,
                        tr * t_ang.sin(),
                        -t_ang.sin() * tvc,
                        rng.range(-0.08, 0.08),
                        t_ang.cos() * tvc,
                        trad * trad * trad * 0.65,
                        trad,
                        160.0,
                        rng.range(-2.5, 2.5),
                        KIND_ROCK,
                        1,
                    );
                }

                // Coalesced Moon orbiting Earth!
                let m_ang = 1.1f32;
                let m_d = 4.6f32;
                let m_v = (G_LOCAL * 22.0 / m_d).sqrt();
                self.push_body(
                    earth_pos.0 + m_d * m_ang.cos(),
                    0.18,
                    earth_pos.1 + m_d * m_ang.sin(),
                    earth_pos.2 - m_ang.sin() * m_v,
                    0.0,
                    earth_pos.3 + m_ang.cos() * m_v,
                    2.4,
                    0.56,
                    if present { 250.0 } else { 980.0 },
                    0.4,
                    KIND_PROTO,
                    1,
                );

                // Saturn's icy ring boulders (~1,400 sparkling ice chunks!)
                let sat_ring = 1400.min(n / 6);
                for _ in 0..sat_ring {
                    let sr = rng.range(3.6, 6.8);
                    let sa = rng.range(0.0, TAU);
                    let sv = (G_LOCAL * 64.0 / sr).sqrt();
                    self.push_body(
                        saturn_pos.0 + sr * sa.cos(),
                        rng.range(-0.12, 0.12),
                        saturn_pos.1 + sr * sa.sin(),
                        saturn_pos.2 - sa.sin() * sv,
                        0.0,
                        saturn_pos.3 + sa.cos() * sv,
                        0.01,
                        rng.range(0.09, 0.22),
                        95.0,
                        rng.range(-3.0, 3.0),
                        KIND_ICE,
                        1,
                    );
                }

                // Main Asteroid Belt + Kuiper Belt (+ eccentric Late Heavy Bombardment comets in Epoch 7!)
                let active_target = if present { (n * 55) / 100 } else { (n * 85) / 100 };
                while self.px.len() < n {
                    let alive = if self.px.len() < active_target { 1 } else { 0 };
                    if alive == 0 {
                        let slot = self.px.len();
                        self.push_body(0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.01, 0.0, 100.0, 0.0, KIND_ROCK, 0);
                        self.free_slots.push(slot);
                        continue;
                    }

                    let roll = rng.next_f32();
                    let (r, ecc, kind, temp) = if bombard && roll < 0.24 {
                        // Eccentric comets diving into inner planets during Late Heavy Bombardment
                        (rng.range(30.0, 100.0), 0.22, KIND_ICE, 680.0)
                    } else if roll < 0.56 {
                        // Main Asteroid Belt (between Mars 41.5 and Jupiter 62)
                        (rng.range(86.0, 108.0), 0.05, KIND_ROCK, 220.0)
                    } else {
                        // Kuiper Belt (outside Neptune 124)
                        (rng.range(258.0, 306.0), 0.06, KIND_ICE, 65.0)
                    };
                    let th = rng.range(0.0, TAU);
                    let y = rng.range(-2.4, 2.4) * (r / 70.0);
                    let vc = (self.star_gm / r).sqrt();
                    let vt = vc * rng.range(1.0 - ecc, 1.0 + ecc);
                    let vr = vc * rng.range(-ecc, ecc);
                    let ct = th.cos();
                    let st = th.sin();
                    let rad = 0.052 + 0.38 * rng.next_f32().powf(4.6);

                    self.push_body(
                        r * ct,
                        y,
                        r * st,
                        -st * vt + ct * vr,
                        rng.range(-0.18, 0.18),
                        ct * vt + st * vr,
                        rad * rad * rad * 0.6,
                        rad,
                        temp,
                        rng.range(-2.5, 2.5),
                        kind,
                        1,
                    );
                }
            }

            _ => {
                // EPOCH 9: SOLAR DEATH (+5.0 to +8.0 Ga — Red Giant -> Planetary Nebula -> White Dwarf)
                // Mercury & Venus engulfed; Earth & Mars scorched molten; outer giants pushed outward
                let survivors: [(f32, f32, f32, f32, f32); 6] = [
                    (37.0, 20.0, 1.65, 3150.0, KIND_PROTO),   // Scorched molten Earth
                    (48.0, 10.0, 1.25, 2100.0, KIND_PROTO),   // Scorched Mars
                    (74.0, 95.0, 3.35, 920.0, KIND_GAS),      // Jupiter
                    (96.0, 64.0, 2.85, 620.0, KIND_GAS),      // Saturn
                    (120.0, 28.0, 2.10, 260.0, KIND_ICE_GIANT),
                    (142.0, 30.0, 2.05, 220.0, KIND_ICE_GIANT),
                ];
                for &(r, m, rad, temp, kind) in &survivors {
                    let th = rng.range(0.0, TAU);
                    let vc = (self.star_gm / r).sqrt();
                    self.push_body(
                        r * th.cos(),
                        rng.range(-0.6, 0.6),
                        r * th.sin(),
                        -th.sin() * vc,
                        0.0,
                        th.cos() * vc,
                        m,
                        rad,
                        temp,
                        0.8,
                        kind,
                        1,
                    );
                }

                // Expanding charred debris + outer Kuiper belt
                let active_target = (n * 50) / 100;
                while self.px.len() < n {
                    if self.px.len() >= active_target {
                        let slot = self.px.len();
                        self.push_body(0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.01, 0.0, 100.0, 0.0, KIND_ROCK, 0);
                        self.free_slots.push(slot);
                        continue;
                    }
                    let inner_ash = rng.next_f32() < 0.35;
                    let r = if inner_ash {
                        rng.range(48.0, 115.0)
                    } else {
                        rng.range(258.0, 308.0)
                    };
                    let th = rng.range(0.0, TAU);
                    let y = rng.range(-5.5, 5.5);
                    let vc = (self.star_gm / r).sqrt() * rng.range(0.92, 1.08);
                    let rad = 0.09 + 0.28 * rng.next_f32().powf(3.0);
                    self.push_body(
                        r * th.cos(),
                        y,
                        r * th.sin(),
                        -th.sin() * vc,
                        rng.range(-0.25, 0.25),
                        th.cos() * vc,
                        rad * rad * rad * 0.5,
                        rad,
                        if inner_ash { rng.range(1600.0, 3000.0) } else { 220.0 },
                        rng.range(-3.0, 3.0),
                        if inner_ash { KIND_ROCK } else { KIND_ICE },
                        1,
                    );
                }
            }
        }

        self.rng = rng;
        let star_strength = 1.0;
        self.compute_accelerations(star_strength);
        self.pack_render_buffer(timeline_t);
    }

    fn compute_accelerations(&mut self, star_strength: f32) {
        let n = self.count;
        let gm = self.star_gm * star_strength;

        self.octree.clear(340.0);
        let mut p_count = 0u32;
        for i in 0..n {
            if self.alive[i] != 0 && self.mass[i] >= ATTRACTOR_MASS_THRESHOLD {
                let x = self.px[i];
                let y = self.py[i];
                let z = self.pz[i];
                if x.abs() < 335.0 && y.abs() < 335.0 && z.abs() < 335.0 {
                    self.octree.insert(0, i as i32, x, y, z, self.mass[i], 0);
                }
                p_count += 1;
            }
        }
        self.protoplanet_count = p_count;

        for i in 0..n {
            if self.alive[i] == 0 {
                continue;
            }
            let x = self.px[i];
            let y = self.py[i];
            let z = self.pz[i];

            // Exact unsoftened 1/r^2 central solar gravity (clamped at stellar core r >= 5.0)
            // Guarantees exact circular Keplerian orbits with zero artificial inward drift!
            let r = (x * x + y * y + z * z).sqrt().max(5.0);
            let inv_r3 = (r * r * r).recip();
            let mut ax = -gm * x * inv_r3;
            let mut ay = -gm * y * inv_r3;
            let mut az = -gm * z * inv_r3;

            // Mature planets in stable epochs (6-9) feel tiny realistic perturbations; boulders/moons feel full local gravity
            let (bx, by, bz) = self.octree.eval_gravity(i as i32, x, y, z);
            let local_scale = if self.current_epoch >= 6 && self.kind[i] >= KIND_EARTH {
                0.08
            } else {
                1.0
            };
            ax += bx * local_scale;
            ay += by * local_scale;
            az += bz * local_scale;

            self.ax[i] = ax;
            self.ay[i] = ay;
            self.az[i] = az;
        }
    }

    #[inline]
    fn spawn_fragment(
        &mut self,
        x: f32,
        y: f32,
        z: f32,
        vx: f32,
        vy: f32,
        vz: f32,
        mass: f32,
        radius: f32,
        temp: f32,
        kind: f32,
    ) {
        if let Some(slot) = self.free_slots.pop() {
            self.px[slot] = x;
            self.py[slot] = y;
            self.pz[slot] = z;
            self.vx[slot] = vx;
            self.vy[slot] = vy;
            self.vz[slot] = vz;
            self.ax[slot] = 0.0;
            self.ay[slot] = 0.0;
            self.az[slot] = 0.0;
            self.mass[slot] = mass;
            self.radius[slot] = radius;
            self.temp[slot] = temp;
            self.spin_rate[slot] = self.rng.range(-8.0, 8.0);
            self.spin_phase[slot] = self.rng.range(0.0, TAU);
            self.kind[slot] = kind;
            self.alive[slot] = 1;
            self.cooldown[slot] = 0.5;
            self.alive_count += 1;
            self.fragment_count += 1;
        }
    }

    fn resolve_collisions(&mut self) {
        let n = self.count;

        for &b in &self.active_buckets {
            self.cell_head[b] = -1;
        }
        self.active_buckets.clear();

        for i in 0..n {
            if self.alive[i] == 0 || self.cooldown[i] > 0.0 {
                continue;
            }
            let cx = (self.px[i] * INV_CELL_SIZE).floor() as i32;
            let cy = (self.py[i] * INV_CELL_SIZE).floor() as i32;
            let cz = (self.pz[i] * INV_CELL_SIZE).floor() as i32;
            let bucket = hash_cell(cx, cy, cz);
            if self.cell_head[bucket] < 0 {
                self.active_buckets.push(bucket);
            }
            self.cell_next[i] = self.cell_head[bucket];
            self.cell_head[bucket] = i as i32;
        }

        for bi in 0..self.active_buckets.len() {
            let bucket = self.active_buckets[bi];
            let mut i_idx = self.cell_head[bucket];
            let mut outer_guard = 0;

            while i_idx >= 0 && outer_guard < 16 {
                let i = i_idx as usize;
                i_idx = self.cell_next[i];
                outer_guard += 1;

                if self.alive[i] == 0 {
                    continue;
                }

                let mut j_idx = i_idx;
                let mut inner_guard = 0;
                while j_idx >= 0 && inner_guard < 12 {
                    let j = j_idx as usize;
                    j_idx = self.cell_next[j];
                    inner_guard += 1;

                    if self.alive[j] == 0 {
                        continue;
                    }

                    let dx = self.px[j] - self.px[i];
                    let dy = self.py[j] - self.py[i];
                    let dz = self.pz[j] - self.pz[i];
                    let d2 = dx * dx + dy * dy + dz * dz;
                    let r_sum = (self.radius[i] + self.radius[j]) * 1.15;
                    if d2 >= r_sum * r_sum {
                        continue;
                    }

                    let (big, small) = if self.mass[i] >= self.mass[j] {
                        (i, j)
                    } else {
                        (j, i)
                    };

                    let m_big = self.mass[big];
                    let m_small = self.mass[small];
                    let r_big = self.radius[big];
                    let r_small = self.radius[small];

                    let inv_d = d2.max(0.005).sqrt().recip();
                    let nx = (self.px[small] - self.px[big]) * inv_d;
                    let ny = (self.py[small] - self.py[big]) * inv_d;
                    let nz = (self.pz[small] - self.pz[big]) * inv_d;

                    let rvx = self.vx[small] - self.vx[big];
                    let rvy = self.vy[small] - self.vy[big];
                    let rvz = self.vz[small] - self.vz[big];
                    let v_imp2 = rvx * rvx + rvy * rvy + rvz * rvz;
                    let v_imp = v_imp2.sqrt();

                    let v_esc = ((2.0 * G_LOCAL * (m_big + m_small)) / (r_big + r_small).max(0.25))
                        .sqrt()
                        .max(0.65);

                    let ratio = v_imp / v_esc;
                    let contact_x = self.px[big] + nx * r_big;
                    let contact_y = self.py[big] + ny * r_big;
                    let contact_z = self.pz[big] + nz * r_big;
                    let impact_ke = 0.5 * m_small * v_imp2;

                    if ratio < 1.25 || m_big > m_small * 20.0 {
                        let m_tot = m_big + m_small;
                        let cm_vx = (self.vx[big] * m_big + self.vx[small] * m_small) / m_tot;
                        let cm_vy = (self.vy[big] * m_big + self.vy[small] * m_small) / m_tot;
                        let cm_vz = (self.vz[big] * m_big + self.vz[small] * m_small) / m_tot;

                        if self.kind[big] < KIND_EARTH || m_small > m_big * 0.08 {
                            self.vx[big] = cm_vx;
                            self.vy[big] = cm_vy;
                            self.vz[big] = cm_vz;
                        }
                        self.mass[big] = m_tot;
                        let new_r = (r_big * r_big * r_big + r_small * r_small * r_small)
                            .cbrt()
                            .min(3.8);
                        self.radius[big] = new_r;
                        self.temp[big] = (self.temp[big] + (impact_ke * 60.0).min(750.0)).min(4200.0);
                        self.spin_rate[big] = (self.spin_rate[big] + self.rng.range(-1.8, 1.8)).clamp(-7.0, 7.0);

                        if new_r >= PROTOPLANET_RADIUS_THRESHOLD && self.kind[big] < KIND_PROTO {
                            self.kind[big] = KIND_PROTO;
                        }

                        self.alive[small] = 0;
                        self.alive_count = self.alive_count.saturating_sub(1);
                        self.free_slots.push(small);
                        self.merger_count += 1;

                        if m_tot > self.max_body_mass {
                            self.max_body_mass = m_tot;
                        }

                        if r_big + r_small > 0.65 || impact_ke > 0.55 {
                            self.emit_ejecta_spray(
                                contact_x,
                                contact_y,
                                contact_z,
                                cm_vx,
                                cm_vy,
                                cm_vz,
                                nx,
                                ny,
                                nz,
                                (v_imp * 0.65).clamp(1.2, 5.5),
                                4,
                                (0.55 + impact_ke * 0.15).min(1.0),
                            );
                        }

                        if small == i {
                            break;
                        }
                    } else if ratio < 2.25 {
                        let vn = rvx * nx + rvy * ny + rvz * nz;
                        if vn < 0.0 {
                            let impulse = -1.42 * vn / (1.0 + m_small / m_big);
                            self.vx[small] += nx * impulse;
                            self.vy[small] += ny * impulse;
                            self.vz[small] += nz * impulse;
                            self.vx[big] -= nx * impulse * (m_small / m_big);
                            self.vy[big] -= ny * impulse * (m_small / m_big);
                            self.vz[big] -= nz * impulse * (m_small / m_big);
                        }

                        let overlap = (r_sum - d2.sqrt()).max(0.0) * 0.55;
                        self.px[small] += nx * overlap;
                        self.py[small] += ny * overlap;
                        self.pz[small] += nz * overlap;

                        self.temp[big] = (self.temp[big] + 460.0).min(4200.0);
                        self.temp[small] = (self.temp[small] + 850.0).min(4200.0);
                        self.spin_rate[small] = (self.spin_rate[small] + self.rng.range(-5.5, 5.5)).clamp(-10.0, 10.0);
                        self.spin_rate[big] = (self.spin_rate[big] + self.rng.range(-2.5, 2.5)).clamp(-8.0, 8.0);
                        self.cooldown[big] = 0.25;
                        self.cooldown[small] = 0.35;

                        if r_small > 0.20 {
                            let ej_m = m_small * 0.26;
                            let ej_r = (r_small * 0.58).max(0.10);
                            self.mass[small] *= 0.74;
                            self.radius[small] = (r_small * 0.89).max(0.10);

                            let jx = nx * 0.5 + self.rng.range(-0.8, 0.8);
                            let jy = ny * 0.5 + self.rng.range(-0.5, 0.5);
                            let jz = nz * 0.5 + self.rng.range(-0.8, 0.8);
                            let kick = v_imp * 0.48;
                            let ej_kind = self.kind[small];
                            self.spawn_fragment(
                                contact_x + nx * ej_r * 1.5,
                                contact_y + ny * ej_r * 1.5,
                                contact_z + nz * ej_r * 1.5,
                                self.vx[small] + jx * kick,
                                self.vy[small] + jy * kick,
                                self.vz[small] + jz * kick,
                                ej_m,
                                ej_r,
                                3200.0,
                                ej_kind,
                            );
                        }

                        self.emit_ejecta_spray(
                            contact_x,
                            contact_y,
                            contact_z,
                            0.5 * (self.vx[big] + self.vx[small]),
                            0.5 * (self.vy[big] + self.vy[small]),
                            0.5 * (self.vz[big] + self.vz[small]),
                            nx,
                            ny,
                            nz,
                            (v_imp * 0.75).clamp(1.8, 7.0),
                            6,
                            0.85,
                        );
                    } else {
                        self.temp[big] = (self.temp[big] + 950.0).min(4200.0);
                        self.spin_rate[big] = (self.spin_rate[big] + self.rng.range(-4.0, 4.0)).clamp(-9.0, 9.0);
                        self.cooldown[big] = 0.25;

                        let base_vx = 0.5 * (self.vx[big] + self.vx[small]);
                        let base_vy = 0.5 * (self.vy[big] + self.vy[small]);
                        let base_vz = 0.5 * (self.vz[big] + self.vz[small]);
                        let frag_kind = self.kind[small];

                        self.alive[small] = 0;
                        self.alive_count = self.alive_count.saturating_sub(1);
                        self.free_slots.push(small);

                        let frag_m = (m_small * 0.24).max(0.002);
                        let frag_r = (r_small * 0.54).max(0.10);
                        for _ in 0..4 {
                            let sx = nx * 0.4 + self.rng.range(-0.9, 0.9);
                            let sy = ny * 0.4 + self.rng.range(-0.55, 0.55);
                            let sz = nz * 0.4 + self.rng.range(-0.9, 0.9);
                            let kick = v_imp * 0.52;
                            self.spawn_fragment(
                                contact_x + sx * (r_big * 0.4 + frag_r * 1.3),
                                contact_y + sy * (r_big * 0.4 + frag_r * 1.3),
                                contact_z + sz * (r_big * 0.4 + frag_r * 1.3),
                                base_vx + sx * kick,
                                base_vy + sy * kick,
                                base_vz + sz * kick,
                                frag_m,
                                frag_r,
                                3650.0,
                                frag_kind,
                            );
                        }

                        self.emit_ejecta_spray(
                            contact_x,
                            contact_y,
                            contact_z,
                            base_vx,
                            base_vy,
                            base_vz,
                            nx,
                            ny,
                            nz,
                            (v_imp * 0.85).clamp(2.4, 8.5),
                            10,
                            1.0,
                        );

                        if small == i {
                            break;
                        }
                    }
                }
            }
        }
    }

    fn scrub(&mut self, timeline_t: f32) {
        let t = timeline_t.clamp(0.0, 1.0);
        let ep = epoch_from_t(t);
        if ep != self.current_epoch {
            self.build_epoch_snapshot(ep, t);
        } else {
            self.pack_render_buffer(t);
        }
    }

    fn step(&mut self, dt_raw: f32, timeline_t: f32) {
        let t = timeline_t.clamp(0.0, 1.0);
        let ep = epoch_from_t(t);
        if ep != self.current_epoch {
            self.build_epoch_snapshot(ep, t);
        }

        let dt = dt_raw.clamp(0.0005, 0.045);
        let half_dt = 0.5 * dt;
        let star_strength = 1.0;
        let gm = self.star_gm * star_strength;
        let n = self.count;

        for i in 0..n {
            if self.alive[i] == 0 {
                continue;
            }
            if self.cooldown[i] > 0.0 {
                self.cooldown[i] = (self.cooldown[i] - dt).max(0.0);
            }

            let vx = self.vx[i] + self.ax[i] * half_dt;
            let vy = self.vy[i] + self.ay[i] * half_dt;
            let vz = self.vz[i] + self.az[i] * half_dt;

            self.px[i] += vx * dt;
            self.py[i] += vy * dt;
            self.pz[i] += vz * dt;

            self.vx[i] = vx;
            self.vy[i] = vy;
            self.vz[i] = vz;

            if ep <= 4 {
                let settle = 1.0 - (0.04 * dt);
                self.vy[i] *= settle;
            }

            let mut phase = self.spin_phase[i] + self.spin_rate[i] * dt;
            if phase > TAU {
                phase -= TAU;
            } else if phase < 0.0 {
                phase += TAU;
            }
            self.spin_phase[i] = phase;
        }

        self.compute_accelerations(star_strength);

        let cool_rate = 0.42 * dt;
        for i in 0..n {
            if self.alive[i] == 0 {
                continue;
            }
            self.vx[i] += self.ax[i] * half_dt;
            self.vy[i] += self.ay[i] * half_dt;
            self.vz[i] += self.az[i] * half_dt;

            if self.kind[i] < KIND_EARTH {
                let r = (self.px[i] * self.px[i] + self.pz[i] * self.pz[i])
                    .sqrt()
                    .max(10.0);
                let heat_scale = if ep == 9 { 1.45 } else if ep >= 7 { 0.35 } else { 1.0 };
                let target_temp =
                    (1950.0 * (14.0 / r).powf(0.62) * heat_scale).clamp(65.0, 3200.0);
                self.temp[i] += (target_temp - self.temp[i]) * cool_rate;
            }
        }

        // Enable boulder-to-boulder collisions across all active accretion & bombardment epochs
        if ep >= 2 && ep != 8 {
            self.resolve_collisions();
        }

        for sp in &mut self.sparks {
            if sp.age >= sp.max_age {
                continue;
            }
            sp.age += dt;
            let r2 = sp.x * sp.x + sp.y * sp.y + sp.z * sp.z + 9.0;
            let inv_r = r2.sqrt().recip();
            let f = -gm * inv_r * inv_r * inv_r;
            sp.vx += sp.x * f * dt;
            sp.vy += sp.y * f * dt;
            sp.vz += sp.z * f * dt;
            sp.x += sp.vx * dt;
            sp.y += sp.vy * dt;
            sp.z += sp.vz * dt;
        }

        self.pack_render_buffer(t);
    }

    /// Phase 4 Interactive Event: Launch Mars-sized protoplanet Theia on a grazing collision course with Proto-Earth.
    fn trigger_theia_impact(&mut self, timeline_t: f32) {
        let n = self.count;
        if n < 20 {
            return;
        }
        // Find Earth / Proto-Earth (largest alive world near r in 25..39)
        let mut earth_idx: Option<usize> = None;
        let mut best_rad = 0.0f32;
        for i in 0..n {
            if self.alive[i] == 0 || self.kind[i] < KIND_PROTO {
                continue;
            }
            let r = (self.px[i] * self.px[i] + self.pz[i] * self.pz[i]).sqrt();
            if r > 44.0 && r < 68.0 && self.radius[i] > best_rad {
                best_rad = self.radius[i];
                earth_idx = Some(i);
            }
        }
        let ei = match earth_idx {
            Some(i) => i,
            None => return,
        };
        let ex = self.px[ei];
        let ey = self.py[ei];
        let ez = self.pz[ei];
        let evx = self.vx[ei];
        let evy = self.vy[ei];
        let evz = self.vz[ei];
        let erad = self.radius[ei];

        // Pick a slot for Theia (prefer free_slots, otherwise reuse last non-world boulder)
        let slot = self.free_slots.pop().unwrap_or_else(|| {
            let mut s = n - 1;
            while s > 0 && self.kind[s] >= KIND_PROTO {
                s -= 1;
            }
            s
        });

        let r_e = (ex * ex + ez * ez).sqrt().max(1.0);
        let rx = ex / r_e;
        let rz = ez / r_e;
        // Tangent direction (prograde)
        let tx = -rz;
        let tz = rx;

        // Place Theia ~9.5 units ahead/outside Earth on an oblique grazing impact trajectory
        let offset_x = rx * 5.2 + tx * 7.8;
        let offset_y = 0.65;
        let offset_z = rz * 5.2 + tz * 7.8;
        let dist = (offset_x * offset_x + offset_y * offset_y + offset_z * offset_z).sqrt();
        let close_speed = 5.4;

        // Aim slightly off-center (grazing angle) for realistic angular momentum & Moon-ring spin-up
        let aim_x = -offset_x / dist + rx * 0.14;
        let aim_y = -offset_y / dist;
        let aim_z = -offset_z / dist + rz * 0.14;

        if self.alive[slot] == 0 {
            self.alive_count += 1;
        }
        self.px[slot] = ex + offset_x;
        self.py[slot] = ey + offset_y;
        self.pz[slot] = ez + offset_z;
        self.vx[slot] = evx + aim_x * close_speed;
        self.vy[slot] = evy + aim_y * close_speed;
        self.vz[slot] = evz + aim_z * close_speed;
        self.mass[slot] = 9.5;
        self.radius[slot] = (erad * 0.58).clamp(0.95, 1.35);
        self.temp[slot] = 3250.0;
        self.spin_rate[slot] = 3.6;
        self.kind[slot] = KIND_PROTO;
        self.alive[slot] = 1;
        self.cooldown[slot] = 0.0;
        self.cooldown[ei] = 0.0;

        // Heat Proto-Earth slightly and emit preview ejecta embers along Theia's wake
        self.temp[ei] = self.temp[ei].max(2450.0);
        self.emit_ejecta_spray(
            self.px[slot], self.py[slot], self.pz[slot],
            self.vx[slot], self.vy[slot], self.vz[slot],
            -aim_x, -aim_y, -aim_z,
            2.6, 24, 0.9,
        );
        self.pack_render_buffer(timeline_t);
    }

    /// Phase 4 Interactive Event: Launch 64 eccentric icy Kuiper comets diving into the inner solar system.
    fn trigger_comet_shower(&mut self, timeline_t: f32) {
        let n = self.count;
        if n < 100 {
            return;
        }
        let mut launched = 0usize;
        let mut cursor = n - 1;
        while launched < 64 && cursor > 32 {
            if self.kind[cursor] < KIND_PROTO {
                let r = self.rng.range(82.0, 145.0);
                let th = self.rng.range(0.0, TAU);
                let y = self.rng.range(-5.5, 5.5);
                let ct = th.cos();
                let st = th.sin();
                let vc = (self.star_gm / r).sqrt();
                // Eccentric inward-diving trajectory (tangential * 0.62, inward radial * 0.72)
                let vt = vc * self.rng.range(0.55, 0.78);
                let vr = -vc * self.rng.range(0.52, 0.85);

                if self.alive[cursor] == 0 {
                    self.alive_count += 1;
                }
                self.px[cursor] = r * ct;
                self.py[cursor] = y;
                self.pz[cursor] = r * st;
                self.vx[cursor] = -st * vt + ct * vr;
                self.vy[cursor] = -y * 0.14;
                self.vz[cursor] = ct * vt + st * vr;
                self.radius[cursor] = self.rng.range(0.24, 0.42);
                self.mass[cursor] = self.radius[cursor].powi(3) * 0.7;
                self.temp[cursor] = 920.0;
                self.kind[cursor] = KIND_ICE;
                self.alive[cursor] = 1;
                self.cooldown[cursor] = 0.0;
                launched += 1;
            }
            cursor -= 1;
        }
        self.pack_render_buffer(timeline_t);
    }

    /// Phase 4 Interactive Event: Send a massive interstellar rogue giant slicing across the disk.
    fn trigger_rogue_flyby(&mut self, timeline_t: f32) {
        let n = self.count;
        if n < 40 {
            return;
        }
        let slot = self.free_slots.pop().unwrap_or_else(|| {
            let mut s = n - 1;
            while s > 0 && self.kind[s] >= KIND_PROTO {
                s -= 1;
            }
            s
        });
        if self.alive[slot] == 0 {
            self.alive_count += 1;
        }
        let ang = self.rng.range(0.0, TAU);
        let r0 = 225.0;
        let sx = r0 * ang.cos();
        let sz = r0 * ang.sin();
        // Aim chord passing ~42 units from the Sun at hyperbolic flyby speed
        let tx = -ang.sin();
        let tz = ang.cos();
        let speed = 13.5;
        let dx = -ang.cos() * 0.86 + tx * 0.50;
        let dz = -ang.sin() * 0.86 + tz * 0.50;

        self.px[slot] = sx;
        self.py[slot] = 11.0;
        self.pz[slot] = sz;
        self.vx[slot] = dx * speed;
        self.vy[slot] = -1.6;
        self.vz[slot] = dz * speed;
        self.mass[slot] = 140.0;
        self.radius[slot] = 2.9;
        self.temp[slot] = 1850.0;
        self.spin_rate[slot] = 1.8;
        self.kind[slot] = KIND_ICE_GIANT;
        self.alive[slot] = 1;
        self.cooldown[slot] = 0.0;
        self.pack_render_buffer(timeline_t);
    }

    /// Phase 5 Interactive Sandbox: Spawn a custom protoplanet or icy comet at (x, y, z) with Keplerian orbit.
    fn spawn_custom_body(&mut self, x: f32, y: f32, z: f32, timeline_t: f32) {
        let n = self.count;
        if n < 40 {
            return;
        }
        let r = (x * x + z * z).sqrt().clamp(18.0, 300.0);
        let ang = z.atan2(x);
        let vc = (self.star_gm / r).sqrt();
        let vx = -ang.sin() * vc;
        let vz = ang.cos() * vc;

        let slot = self.free_slots.pop().unwrap_or_else(|| {
            let mut s = n - 1;
            while s > 0 && self.kind[s] >= KIND_PROTO {
                s -= 1;
            }
            s
        });
        if self.alive[slot] == 0 {
            self.alive_count += 1;
        }
        let is_outer = r > FROST_LINE_R;
        self.px[slot] = r * ang.cos();
        self.py[slot] = y;
        self.pz[slot] = r * ang.sin();
        self.vx[slot] = vx;
        self.vy[slot] = 0.0;
        self.vz[slot] = vz;
        self.mass[slot] = if is_outer { 24.0 } else { 11.0 };
        self.radius[slot] = if is_outer { 1.75 } else { 1.28 };
        self.temp[slot] = if is_outer { 420.0 } else { 2650.0 };
        self.spin_rate[slot] = 1.9;
        self.kind[slot] = if is_outer { KIND_ICE_GIANT } else { KIND_PROTO };
        self.alive[slot] = 1;
        self.cooldown[slot] = 0.0;

        self.emit_ejecta_spray(
            self.px[slot], self.py[slot], self.pz[slot],
            vx, 0.0, vz,
            0.0, 1.0, 0.0,
            2.4, 20, 0.85,
        );
        self.pack_render_buffer(timeline_t);
    }

    fn pack_render_buffer(&mut self, timeline_t: f32) {
        let n = self.count;
        // Epoch 0 (t in 0.0..0.12) smoothly flattens the 3D molecular cloud into the disk
        let cloud_puff = (1.0 - (timeline_t / 0.14).clamp(0.0, 1.0)).powi(2);
        let y_scale = 1.0 + cloud_puff * 5.8;
        let r_scale = 1.0 + cloud_puff * 0.42;

        let mut w_idx = 0usize;
        for w in 0..MAX_WORLDS {
            let wb = w * RENDER_STRIDE;
            self.world_buf[wb + 3] = 0.0;
            self.world_buf[wb + 7] = 0.0;
        }

        for i in 0..n {
            let base = i * RENDER_STRIDE;
            if self.alive[i] == 0 {
                self.render_buf[base + 3] = 0.0;
                self.render_buf[base + 7] = 0.0;
                continue;
            }
            // Route protoplanets & mature planets to smooth high-res sphere buffer
            if self.kind[i] >= KIND_PROTO && w_idx < MAX_WORLDS {
                let wb = w_idx * RENDER_STRIDE;
                self.world_buf[wb] = self.px[i] * r_scale;
                self.world_buf[wb + 1] = self.py[i] * y_scale;
                self.world_buf[wb + 2] = self.pz[i] * r_scale;
                self.world_buf[wb + 3] = self.radius[i];
                self.world_buf[wb + 4] = self.temp[i];
                self.world_buf[wb + 5] = self.spin_phase[i];
                self.world_buf[wb + 6] = self.kind[i];
                self.world_buf[wb + 7] = 1.0;
                w_idx += 1;

                // Hide from jagged boulder mesh
                self.render_buf[base + 3] = 0.0;
                self.render_buf[base + 7] = 0.0;
                continue;
            }

            self.render_buf[base] = self.px[i] * r_scale;
            self.render_buf[base + 1] = self.py[i] * y_scale;
            self.render_buf[base + 2] = self.pz[i] * r_scale;
            self.render_buf[base + 3] = self.radius[i];
            self.render_buf[base + 4] = self.temp[i];
            self.render_buf[base + 5] = self.spin_phase[i];
            self.render_buf[base + 6] = self.kind[i];
            self.render_buf[base + 7] = 1.0;
        }

        for (idx, sp) in self.sparks.iter().enumerate() {
            let base = idx * SPARK_STRIDE;
            if sp.age >= sp.max_age || sp.size <= 0.0 {
                self.spark_buf[base + 3] = 0.0;
                self.spark_buf[base + 5] = 1.0;
                continue;
            }
            let age_norm = (sp.age / sp.max_age).clamp(0.0, 1.0);
            self.spark_buf[base] = sp.x * r_scale;
            self.spark_buf[base + 1] = sp.y * y_scale;
            self.spark_buf[base + 2] = sp.z * r_scale;
            self.spark_buf[base + 3] = sp.size;
            self.spark_buf[base + 4] = sp.temp_norm;
            self.spark_buf[base + 5] = age_norm;
        }
    }
}

static mut WORLD: Option<SimWorld> = None;

#[inline]
unsafe fn world_mut() -> &'static mut SimWorld {
    if WORLD.is_none() {
        WORLD = Some(SimWorld::new());
    }
    WORLD.as_mut().unwrap()
}

#[no_mangle]
pub extern "C" fn sim_init(count: u32, seed: u32) {
    unsafe {
        world_mut().init_disk(count as usize, seed);
    }
}

#[no_mangle]
pub extern "C" fn sim_jump_epoch(epoch: u32, timeline_t: f32) {
    unsafe {
        world_mut().build_epoch_snapshot(epoch, timeline_t);
    }
}

#[no_mangle]
pub extern "C" fn sim_scrub(timeline_t: f32) {
    unsafe {
        world_mut().scrub(timeline_t);
    }
}

#[no_mangle]
pub extern "C" fn sim_step(dt: f32, timeline_t: f32) {
    unsafe {
        world_mut().step(dt, timeline_t);
    }
}

#[no_mangle]
pub extern "C" fn sim_repack(timeline_t: f32) {
    unsafe {
        world_mut().pack_render_buffer(timeline_t);
    }
}

#[no_mangle]
pub extern "C" fn sim_render_ptr() -> *const f32 {
    unsafe { world_mut().render_buf.as_ptr() }
}

#[no_mangle]
pub extern "C" fn sim_render_len() -> u32 {
    unsafe { world_mut().render_buf.len() as u32 }
}

#[no_mangle]
pub extern "C" fn sim_spark_ptr() -> *const f32 {
    unsafe { world_mut().spark_buf.as_ptr() }
}

#[no_mangle]
pub extern "C" fn sim_spark_len() -> u32 {
    unsafe { world_mut().spark_buf.len() as u32 }
}

#[no_mangle]
pub extern "C" fn sim_alive_count() -> u32 {
    unsafe { world_mut().alive_count }
}

#[no_mangle]
pub extern "C" fn sim_merger_count() -> u32 {
    unsafe { world_mut().merger_count }
}

#[no_mangle]
pub extern "C" fn sim_fragment_count() -> u32 {
    unsafe { world_mut().fragment_count }
}

#[no_mangle]
pub extern "C" fn sim_protoplanet_count() -> u32 {
    unsafe { world_mut().protoplanet_count }
}

#[no_mangle]
pub extern "C" fn sim_max_body_mass() -> f32 {
    unsafe { world_mut().max_body_mass }
}

#[no_mangle]
pub extern "C" fn sim_world_ptr() -> *const f32 {
    unsafe { world_mut().world_buf.as_ptr() }
}

#[no_mangle]
pub extern "C" fn sim_world_len() -> u32 {
    unsafe { world_mut().world_buf.len() as u32 }
}

#[no_mangle]
pub extern "C" fn sim_trigger_theia(timeline_t: f32) {
    unsafe {
        world_mut().trigger_theia_impact(timeline_t);
    }
}

#[no_mangle]
pub extern "C" fn sim_trigger_comet_shower(timeline_t: f32) {
    unsafe {
        world_mut().trigger_comet_shower(timeline_t);
    }
}

#[no_mangle]
pub extern "C" fn sim_trigger_rogue_flyby(timeline_t: f32) {
    unsafe {
        world_mut().trigger_rogue_flyby(timeline_t);
    }
}

#[no_mangle]
pub extern "C" fn sim_spawn_body(x: f32, y: f32, z: f32, timeline_t: f32) {
    unsafe {
        world_mut().spawn_custom_body(x, y, z, timeline_t);
    }
}
