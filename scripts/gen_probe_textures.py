#!/usr/bin/env python3
"""Generate tileable PBR material sets for the spacecraft gallery.

Outputs (into src/assets/probes):
  gold_{albedo(4096),normal(1024),orm(1024)}.webp
  blanket_*  — white quilted thermal blanket
  solar_*    — GaAs photovoltaic cell array + cover glass
  metal_*    — brushed titanium / spacecraft alloy

These are procedural, tileable and deterministic. The 4096 albedo maps are the
hero textures; the tangent-space normals and packed ORM maps keep the bundle
small while still driving full PBR shading.
"""
from __future__ import annotations

import gc
import os
import sys
import time

import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), "..", "src", "assets", "probes")
os.makedirs(OUT, exist_ok=True)
N = 2048            # working resolution for procedural fields
RES = N / 4096.0    # scale for pixel-space constants authored at 4K
OUT_SIZE = 4096     # final albedo resolution
T0 = time.time()


def log(msg: str) -> None:
    print(f"[{time.time() - T0:6.1f}s] {msg}", flush=True)


def spectral(n: int, beta: float, seed: int, lo: float = 0.004, hi: float = 0.45, sx: float = 1.0, sy: float = 1.0) -> np.ndarray:
    """Periodic fBm-ish noise via 1/f^beta filtered white noise. Unit variance."""
    rng = np.random.default_rng(seed)
    w = rng.standard_normal((n, n)).astype(np.float32)
    F = np.fft.rfft2(w)
    del w
    fy = (np.fft.fftfreq(n).astype(np.float32) * sy)[:, None]
    fx = (np.fft.rfftfreq(n).astype(np.float32) * sx)[None, :]
    r = np.sqrt(fx * fx + fy * fy)
    r[0, 0] = 1.0
    filt = r ** (-beta)
    filt *= np.exp(-((r / hi) ** 2))
    if lo > 0:
        filt *= 1.0 - np.exp(-((r / lo) ** 2))
    F *= filt
    F[0, 0] = 0
    del r, fx, fy, filt
    out = np.fft.irfft2(F, s=(n, n)).astype(np.float32)
    del F
    out -= out.mean()
    out /= out.std() + 1e-6
    return out


def normal_from_height(h: np.ndarray, target_rms: float = 0.26) -> np.ndarray:
    """Tangent-space normal map (OpenGL Y+) from a periodic height field."""
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5
    rms = float(np.sqrt((gx * gx + gy * gy).mean())) + 1e-6
    s = target_rms / rms
    nx = -gx * s
    ny = gy * s
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + 1.0)
    rgb = np.empty((h.shape[0], h.shape[1], 3), dtype=np.float32)
    rgb[..., 0] = nx * inv * 0.5 + 0.5
    rgb[..., 1] = ny * inv * 0.5 + 0.5
    rgb[..., 2] = inv * 0.5 + 0.5
    return rgb


def save_rgb(arr: np.ndarray, name: str, quality: int, size: int | None = None) -> None:
    a = np.clip(arr, 0.0, 255.0).astype(np.uint8)
    im = Image.fromarray(a, mode="RGB")
    if size and size != a.shape[0]:
        im = im.resize((size, size), Image.LANCZOS)
    path = os.path.join(OUT, name)
    im.save(path, "WEBP", quality=quality, method=4)
    log(f"wrote {name:24s} {im.size[0]}x{im.size[1]}  {os.path.getsize(path) / 1e6:5.2f} MB")


def save_gray(arr: np.ndarray, name: str, quality: int, size: int) -> None:
    a = np.clip(arr, 0.0, 255.0).astype(np.uint8)
    im = Image.fromarray(a, mode="L")
    if size != a.shape[0]:
        im = im.resize((size, size), Image.LANCZOS)
    path = os.path.join(OUT, name)
    im.save(path, "WEBP", quality=quality, method=4)
    log(f"wrote {name:24s} {im.size[0]}x{im.size[1]}  {os.path.getsize(path) / 1e6:5.2f} MB")



def save_albedo(arr: np.ndarray, name: str, quality: int, grain_amp: float = 2.4) -> None:
    """Upsample a working-resolution albedo to 4096² and add crisp 4K micro-grain."""
    a = np.clip(arr, 0.0, 255.0).astype(np.uint8)
    im = Image.fromarray(a, mode="RGB")
    if im.size[0] != OUT_SIZE:
        im = im.resize((OUT_SIZE, OUT_SIZE), Image.LANCZOS)
        arr2 = np.asarray(im, dtype=np.float32)
        del a
        rng = np.random.default_rng(abs(hash(name)) % (2**32))
        micro = rng.standard_normal((OUT_SIZE, OUT_SIZE)).astype(np.float32)
        arr2 += (micro * grain_amp)[..., None]
        # a faint cross-hatched weave breaks up any residual smoothness after upsampling
        weave = (np.sin(np.arange(OUT_SIZE, dtype=np.float32) * 1.7)[:, None] *
                 np.sin(np.arange(OUT_SIZE, dtype=np.float32) * 0.9)[None, :])
        arr2 += (weave * grain_amp * 0.35)[..., None]
        del micro, weave
        arr = arr2
        del arr2
    save_rgb(arr, name, quality)


def fit(a: np.ndarray, lo: float, hi: float) -> np.ndarray:
    a = np.clip(a, lo, hi)
    return (a - lo) / (hi - lo + 1e-6)


def smoothstep(e0: float, e1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - e0) / (e1 - e0 + 1e-9), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


# =====================================================================
# 1. Crinkled gold MLI foil — 3 × 2 overlapping blanket sections
# =====================================================================
def make_gold() -> None:
    log("gold: generating height fields")
    big = spectral(N, 1.95, 101, lo=0.0018, hi=0.055)     # broad billowing folds
    mid = spectral(N, 1.10, 102, lo=0.014, hi=0.30)       # crinkle ridges
    fine = spectral(N, 0.45, 103, lo=0.16, hi=0.5)        # micro grain
    rng = np.random.default_rng(104)
    grain = rng.standard_normal((N, N), dtype=np.float32)

    X = np.arange(N, dtype=np.float32)[None, :]
    Y = np.arange(N, dtype=np.float32)[:, None]
    sx, sy = N / 3.0, N / 2.0
    ddx = np.abs(((X + sx * 0.5) % sx) - sx * 0.5)
    ddy = np.abs(((Y + sy * 0.5) % sy) - sy * 0.5)
    seam = np.exp(-((ddx / (4.5 * RES)) ** 2)) + np.exp(-((ddy / (4.5 * RES)) ** 2))
    seam = np.clip(seam, 0.0, 1.0).astype(np.float32)

    crinkle = 1.0 - np.abs(mid) * 0.75
    crinkle = np.clip(crinkle, 0.0, 1.0) ** 2.0
    height = 0.62 * big + 0.30 * np.tanh(mid * 1.15) + 0.28 * crinkle + 0.035 * grain
    height -= seam * 0.85

    gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * 0.5
    gy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * 0.5
    shade = np.tanh((gx * 0.62 + gy * 0.80) * 1.9)  # baked crease highlight, used sparingly

    # ---- albedo (sRGB) ----
    base = np.array([211.0, 160.0, 86.0], dtype=np.float32)
    ridge = np.clip(crinkle * 1.3 + 0.25 * np.tanh(big), 0.0, 1.6)
    bright = 0.80 + 0.30 * shade + 0.20 * ridge + 0.09 * np.tanh(mid * 0.8) + 0.007 * grain
    col = np.empty((N, N, 3), dtype=np.float32)
    col[..., 0] = base[0] * bright
    col[..., 1] = base[1] * bright * (0.93 + 0.06 * ridge)
    col[..., 2] = base[2] * bright * (0.80 + 0.16 * ridge)
    # oxidized/browner valleys
    valley = np.clip(-height * 0.34, 0.0, 1.0).astype(np.float32)
    col[..., 0] *= 1.0 - 0.06 * valley
    col[..., 1] *= 1.0 - 0.15 * valley
    col[..., 2] *= 1.0 - 0.30 * valley
    # blanket seams and occasional darker adhesive residue
    residue = smoothstep(1.6, 2.6, spectral(N, 1.4, 105, lo=0.006, hi=0.09)) * 0.35
    col *= (1.0 - 0.50 * seam - residue * 0.22)[..., None]
    # tiny dust/deposit specks
    specks = (grain > 3.1).astype(np.float32) * 0.16 + (grain > 3.5).astype(np.float32) * 0.10
    col *= (1.0 - specks)[..., None]
    save_albedo(col, "gold_albedo.webp", 72, 0.5)
    del col

    # ---- normal ----
    nrm = normal_from_height(height, target_rms=0.285)
    save_rgb(nrm * 255.0, "gold_normal.webp", 82, size=1024)
    del nrm

    # ---- packed ORM: R=AO, G=roughness, B=metalness ----
    ao = np.clip(0.83 + 0.16 * np.tanh(height * 0.75) - 0.32 * seam, 0.35, 1.0)
    rough = np.clip(0.24 + 0.10 * crinkle + 0.06 * np.abs(mid) + 0.28 * seam + 0.65 * specks + 0.10 * residue, 0.12, 0.92)
    metal = np.clip(0.965 - 0.45 * specks - 0.35 * seam - 0.12 * residue, 0.25, 1.0)
    orm = np.stack([ao, rough, metal], axis=-1)
    save_rgb(orm * 255.0, "gold_orm.webp", 88, size=1024)
    del ao, rough, metal, orm, big, mid, fine, grain, crinkle, height, shade, seam, gx, gy, valley, ridge, bright, residue, specks
    gc.collect()


# =====================================================================
# 2. Quilted white thermal blanket
# =====================================================================
def make_blanket() -> None:
    log("blanket: generating fields")
    big = spectral(N, 2.0, 201, lo=0.002, hi=0.06)
    mid = spectral(N, 1.15, 202, lo=0.02, hi=0.36)
    stain_n = spectral(N, 1.7, 203, lo=0.002, hi=0.05)
    dirt_n = spectral(N, 2.1, 204, lo=0.0015, hi=0.03)
    rng = np.random.default_rng(205)
    grain = rng.standard_normal((N, N), dtype=np.float32)

    X = np.arange(N, dtype=np.float32)[None, :]
    Y = np.arange(N, dtype=np.float32)[:, None]
    cells = 9.0
    a = ((X + Y) / N) * cells
    b = ((X - Y) / N) * cells + 0.37
    da = a - np.round(a)
    db = b - np.round(b)
    seam_px = 5.2 * RES
    seam_a = np.exp(-((da * (N / cells) / seam_px) ** 2))
    seam_b = np.exp(-((db * (N / cells) / seam_px) ** 2))
    seam = np.clip(seam_a + seam_b, 0.0, 1.0).astype(np.float32)
    # pillowed centre of each quilt cell: raised in the middle, pinched at seams
    pillow = np.clip((1.0 - (2.0 * da) ** 2) * (1.0 - (2.0 * db) ** 2), 0.0, 1.0).astype(np.float32)
    pillow = pillow ** 0.55

    height = 0.48 * pillow + 0.26 * big + 0.15 * np.tanh(mid) + 0.012 * grain - 0.40 * seam
    gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * 0.5
    gy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * 0.5
    shade = np.tanh((gx * 0.55 + gy * 0.82) * 2.1)

    # albedo: warm beta-cloth / quilted beta-marquisette
    base = np.array([226.0, 220.0, 205.0], dtype=np.float32)
    tone = 0.88 + 0.085 * shade + 0.085 * pillow + 0.035 * np.tanh(big) + 0.008 * grain
    col = np.empty((N, N, 3), dtype=np.float32)
    # gentle warm/cool ageing
    stain = fit(stain_n + 0.6 * big, -2.0, 3.0)
    col[..., 0] = base[0] * tone * (1.01 + 0.05 * stain)
    col[..., 1] = base[1] * tone * (1.00 + 0.015 * stain)
    col[..., 2] = base[2] * tone * (0.98 - 0.065 * stain)
    # seams: slightly darker, with tiny stitch marks
    stitch = (((X + Y) * 0.085) % 2.0) < 0.85
    seam_dark = (0.72 + 0.28 * stitch) * seam
    col *= (1.0 - 0.40 * seam_dark)[..., None]
    # occasional scuff/dirt
    dirt = smoothstep(2.1, 3.2, dirt_n) * 0.16 + smoothstep(2.4, 3.4, mid) * 0.07
    col *= (1.0 - np.clip(dirt, 0, 0.2))[..., None]
    col[..., 2] *= 1.0 - 0.05 * np.clip(dirt, 0, 0.5)
    save_albedo(col, "blanket_albedo.webp", 72, 0.6)
    del col

    nrm = normal_from_height(height, target_rms=0.235)
    save_rgb(nrm * 255.0, "blanket_normal.webp", 82, size=1024)
    del nrm

    ao = np.clip(0.86 + 0.13 * np.tanh(height * 0.9) - 0.28 * seam - 0.12 * dirt, 0.35, 1.0)
    rough = np.clip(0.62 + 0.10 * np.tanh(mid) + 0.06 * grain + 0.14 * seam + 0.10 * stain + 0.25 * dirt, 0.42, 0.95)
    metal = np.clip(0.025 + 0.012 * np.tanh(big), 0.0, 0.08)
    orm = np.stack([ao, rough, metal], axis=-1)
    save_rgb(orm * 255.0, "blanket_orm.webp", 90, size=1024)
    del ao, rough, metal, orm, big, mid, stain_n, dirt_n, grain, pillow, height, shade, seam, gx, gy, tone, stain, dirt, stitch, seam_dark
    gc.collect()


# =====================================================================
# 3. Photovoltaic array (Juno's solar wings)
# =====================================================================
def make_solar() -> None:
    log("solar: building cell array")
    cells = 8
    cell = N / cells
    gap = 9.0 * RES
    finger_pitch = 14.0 * RES
    finger_w = 2.6 * RES
    bus_w = 5.0 * RES
    chamfer = 20.0 * RES

    X = np.arange(N, dtype=np.float32)[None, :]
    Y = np.arange(N, dtype=np.float32)[:, None]
    cx = X % cell
    cy = Y % cell
    ix = (X // cell).astype(np.int32)
    iy = (Y // cell).astype(np.int32)
    cell_id = (iy * cells + ix).astype(np.int32)
    rng = np.random.default_rng(301)
    tone = rng.uniform(0.80, 1.16, size=cells * cells).astype(np.float32)[cell_id]
    hue = rng.uniform(-1.0, 1.0, size=cells * cells).astype(np.float32)[cell_id]

    inside_x = (cx > gap) & (cx < cell - gap)
    inside_y = (cy > gap) & (cy < cell - gap)
    corner = ((cx < gap + chamfer) | (cx > cell - gap - chamfer)) & (
        (cy < gap + chamfer) | (cy > cell - gap - chamfer)
    )
    # true chamfer diagonal cut at the four corners
    tx = np.where(cx < cell * 0.5, gap + chamfer - cx, cx - (cell - gap - chamfer))
    ty = np.where(cy < cell * 0.5, gap + chamfer - cy, cy - (cell - gap - chamfer))
    chamfer_cut = corner & ((tx + ty) < chamfer * 1.15)
    inside = inside_x & inside_y & (~chamfer_cut)

    # busbars run along the long cell axis (vertical here) + fine fingers across
    bus = ((np.abs(cx - cell * 0.28) < bus_w * 0.5) | (np.abs(cx - cell * 0.72) < bus_w * 0.5)) & inside
    finger = ((cy % finger_pitch) < finger_w) & inside
    silver = np.clip(bus.astype(np.float32) + finger.astype(np.float32) * 0.55, 0.0, 1.0)

    # tiny per-cell micro-crack / grain variation
    micro = spectral(N, 0.6, 302, lo=0.05, hi=0.5)
    low = spectral(N, 1.8, 303, lo=0.002, hi=0.06)
    dust = spectral(N, 1.2, 304, lo=0.008, hi=0.2)

    # albedo: deep indigo / near-black GaAs cells with AR-coated sheen
    sheen = 0.78 + 0.22 * smoothstep(-0.35, 0.35, np.sin((cx / cell) * np.pi)) * smoothstep(-0.35, 0.35, np.sin((cy / cell) * np.pi))
    base_r = (13.0 + 7.0 * tone) * sheen
    base_g = (24.0 + 12.0 * tone) * sheen
    base_b = (46.0 + 24.0 * tone) * sheen
    col = np.empty((N, N, 3), dtype=np.float32)
    col[..., 0] = base_r * (1.0 + 0.10 * low + 0.035 * micro) + hue * 3.0
    col[..., 1] = base_g * (1.0 + 0.08 * low + 0.03 * micro)
    col[..., 2] = base_b * (1.0 + 0.08 * low + 0.03 * micro)
    # inter-cell substrate, backsheet and bond pads
    substrate = np.array([26.0, 29.0, 34.0], dtype=np.float32)[None, None, :] * (0.8 + 0.25 * (0.5 + 0.5 * np.tanh(low)))[..., None]
    col = np.where(inside[..., None], col, substrate)
    silver_col = np.array([188.0, 194.0, 197.0], dtype=np.float32)
    col = col * (1.0 - silver[..., None]) + silver_col * silver[..., None] * (0.82 + 0.16 * tone[..., None])
    # dust film and microscopic debris
    col *= (1.0 - 0.10 * smoothstep(0.8, 2.2, dust))[..., None]
    grit = (np.sin((X * 1.37 + Y * 2.11) * 0.5) * np.sin(Y * 0.77)) > 0.985
    col *= (1.0 - 0.20 * grit * inside)[..., None]
    save_albedo(col, "solar_albedo.webp", 80, 0.6)
    del col

    height = 0.42 * inside.astype(np.float32) + 0.26 * silver + 0.02 * np.tanh(low) + 0.004 * micro
    nrm = normal_from_height(height, target_rms=0.115)
    save_rgb(nrm * 255.0, "solar_normal.webp", 82, size=1024)
    del nrm

    ao = np.clip(0.80 + 0.20 * inside.astype(np.float32) + 0.04 * np.tanh(low), 0.5, 1.0)
    rough = np.clip(0.13 + 0.06 * np.tanh(micro) + 0.33 * (~inside) + 0.30 * smoothstep(0.9, 2.4, dust) + 0.10 * grit, 0.06, 0.8)
    metal = np.clip(0.04 + 0.88 * silver + 0.20 * (~inside), 0.0, 1.0)
    orm = np.stack([ao, rough, metal], axis=-1)
    save_rgb(orm * 255.0, "solar_orm.webp", 90, size=1024)
    del ao, rough, metal, orm, inside, inside_x, inside_y, corner, chamfer_cut, bus, finger, silver, micro, low, dust, height, base_r, base_g, base_b, substrate, silver_col, tone, hue, cell_id, cx, cy, grit
    gc.collect()


# =====================================================================
# 4. Brushed spacecraft metal / titanium with panel seams & rivets
# =====================================================================
def make_metal() -> None:
    log("metal: generating fields")
    patina = spectral(N, 1.85, 401, lo=0.002, hi=0.07)
    streak = spectral(N, 0.75, 402, lo=0.012, hi=0.46, sx=3.4, sy=0.24)
    blotch = spectral(N, 1.35, 403, lo=0.006, hi=0.15)
    rng = np.random.default_rng(404)
    grain = rng.standard_normal((N, N), dtype=np.float32)

    X = np.arange(N, dtype=np.float32)[None, :]
    Y = np.arange(N, dtype=np.float32)[:, None]
    gx0, gy0 = N / 4.0, N / 3.0
    # panel seams (slightly off-grid, routed like machined plates)
    seam_x = np.exp(-((((X + gx0 * 0.5) % gx0) - gx0 * 0.5) / (3.6 * RES)) ** 2)
    seam_y = np.exp(-((((Y + gy0 * 0.5) % gy0) - gy0 * 0.5) / (3.6 * RES)) ** 2)
    seam = np.clip(seam_x + seam_y, 0.0, 1.0).astype(np.float32)
    # rivets at seam intersections and along seams
    near_x = np.round((X - gx0 * 0.5) / gx0) * gx0 + gx0 * 0.5
    near_y = np.round((Y - gy0 * 0.5) / gy0) * gy0 + gy0 * 0.5
    dx = np.abs(((X - near_x + gx0 * 0.5) % gx0) - gx0 * 0.5)
    dy = np.abs(((Y - near_y + gy0 * 0.5) % gy0) - gy0 * 0.5)
    rivet = np.exp(-((np.sqrt(dx * dx + dy * dy) / (11.0 * RES)) ** 4))
    rivet2 = np.exp(-((np.sqrt((dx - 74 * RES) ** 2 + dy * dy) / (9.0 * RES)) ** 2)) * 0.6
    rivets = np.clip(rivet + rivet2, 0.0, 1.0).astype(np.float32)

    height = 0.30 * patina + 0.10 * np.tanh(streak) + 0.05 * blotch - 0.38 * seam + 0.48 * rivets + 0.006 * grain
    gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * 0.5
    gy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * 0.5
    shade = np.tanh((gx * 0.6 + gy * 0.8) * 1.7)

    # mid-grey alloy, neutral with a hint of warm titanium
    base = np.array([146.0, 143.0, 136.0], dtype=np.float32)
    brush = 0.5 + 0.5 * np.tanh(streak)
    tone = 0.70 + 0.30 * brush + 0.075 * shade + 0.035 * np.tanh(patina) + 0.018 * blotch
    col = np.empty((N, N, 3), dtype=np.float32)
    col[..., 0] = base[0] * tone * (1.0 + 0.035 * np.tanh(patina))
    col[..., 1] = base[1] * tone
    col[..., 2] = base[2] * tone * (0.97 + 0.03 * brush)
    # heat tint / oxidation smudges
    heat = smoothstep(1.5, 3.0, blotch + 0.3 * patina) * 0.18
    col[..., 0] *= 1.0 + 0.20 * heat
    col[..., 1] *= 1.0 + 0.03 * heat
    col[..., 2] *= 1.0 - 0.18 * heat
    col *= (1.0 - 0.45 * seam)[..., None]
    col = col * (1.0 - 0.20 * rivets[..., None]) + np.array([176.0, 174.0, 170.0], dtype=np.float32) * 0.32 * rivets[..., None]
    grime = smoothstep(2.5, 3.5, spectral(N, 1.5, 405, lo=0.005, hi=0.09)) * 0.14
    col *= (1.0 - grime)[..., None]
    save_albedo(col, "metal_albedo.webp", 74, 0.6)
    del col

    nrm = normal_from_height(height, target_rms=0.17)
    save_rgb(nrm * 255.0, "metal_normal.webp", 82, size=1024)
    del nrm

    ao = np.clip(0.88 + 0.10 * np.tanh(height) - 0.28 * seam - 0.08 * grime, 0.45, 1.0)
    rough = np.clip(0.31 + 0.14 * (1.0 - brush) + 0.045 * np.abs(patina) + 0.07 * blotch + 0.22 * seam + 0.25 * grime - 0.08 * rivets, 0.18, 0.86)
    metal = np.clip(0.93 - 0.25 * grime + 0.03 * rivets, 0.5, 1.0)
    orm = np.stack([ao, rough, metal], axis=-1)
    save_rgb(orm * 255.0, "metal_orm.webp", 90, size=1024)
    del ao, rough, metal, orm, patina, streak, blotch, grain, seam, rivets, height, shade, gx, gy, brush, tone, heat, grime, seam_x, seam_y, rivet, rivet2, dx, dy, near_x, near_y, X, Y
    gc.collect()


def contact_sheet() -> None:
    """Small preview for our own QA (not part of the app)."""
    thumbs = []
    for name in ("gold_albedo.webp", "blanket_albedo.webp", "solar_albedo.webp", "metal_albedo.webp"):
        im = Image.open(os.path.join(OUT, name)).convert("RGB").resize((512, 512), Image.LANCZOS)
        thumbs.append(im)
    sheet = Image.new("RGB", (1024, 1024), (6, 7, 12))
    for i, im in enumerate(thumbs):
        sheet.paste(im, ((i % 2) * 512, (i // 2) * 512))
    preview_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "probe_materials_preview.jpg")
    sheet.save(preview_path, "JPEG", quality=88)
    log(f"wrote preview {preview_path}")


if __name__ == "__main__":
    flags = [a for a in sys.argv[1:] if a.startswith("--")]
    which = [a for a in sys.argv[1:] if not a.startswith("--")] or ["gold", "blanket", "solar", "metal"]
    if "gold" in which:
        make_gold()
    if "blanket" in which:
        make_blanket()
    if "solar" in which:
        make_solar()
    if "metal" in which:
        make_metal()
    if "--preview" in flags:
        contact_sheet()
    log("done")
