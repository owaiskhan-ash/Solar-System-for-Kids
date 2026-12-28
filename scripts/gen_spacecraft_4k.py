#!/usr/bin/env python3
"""Memory-safe (<500 MB peak) 4096x4096 PBR generator for ISS, Hubble, JWST, Kepler.

Runtime maps go into src/assets/spacecraft/ (bundled into offline dist/index.html).
Full-resolution 4096^2 albedo, 4096^2 tangent normals and 4096^2 ORM (R=AO,G=rough,B=metal)
masters also go into assets_4k_master/<set>/ so the downloadable ZIP includes every 4K layer.
"""
from __future__ import annotations
import os
import time
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
RUNTIME_OUT = os.path.join(ROOT, "src", "assets", "spacecraft")
MASTER_OUT = os.path.join(ROOT, "assets_4k_master")
os.makedirs(RUNTIME_OUT, exist_ok=True)
os.makedirs(MASTER_OUT, exist_ok=True)
N = 4096
t0 = time.time()


def log(m: str) -> None:
    print(f"[{time.time()-t0:6.1f}s] {m}", flush=True)


def spectral_f4(k: int, beta: float, seed: int, lo: float, hi: float, sx: float = 1.0, sy: float = 1.0) -> np.ndarray:
    """Periodic unit-variance fBm field upsampled cleanly in float32 to N x N."""
    rng = np.random.default_rng(seed)
    w = rng.standard_normal((k, k)).astype(np.float32)
    F = np.fft.rfft2(w)
    del w
    fy = np.fft.fftfreq(k).astype(np.float32)[:, None] * sy
    fx = np.fft.rfftfreq(k).astype(np.float32)[None, :] * sx
    r = np.sqrt(fx * fx + fy * fy).astype(np.float32)
    r[0, 0] = 1.0
    filt = (r ** (-beta)).astype(np.float32) * np.exp(-((r / hi) ** 2)).astype(np.float32)
    if lo > 0:
        filt *= (1.0 - np.exp(-((r / lo) ** 2))).astype(np.float32)
    del r, fy, fx
    F *= filt
    F[0, 0] = 0
    out = np.fft.irfft2(F, s=(k, k)).astype(np.float32)
    del F, filt
    out -= out.mean()
    out /= (out.std() + 1e-6)
    im = Image.fromarray(out, mode="F").resize((N, N), Image.BICUBIC)
    arr = np.asarray(im, dtype=np.float32).copy()
    return arr


def write_rgb_strip(canvas: np.ndarray, y0: int, arr: np.ndarray) -> None:
    h = arr.shape[0]
    canvas[y0:y0 + h] = np.clip(arr, 0, 255).astype(np.uint8)


def normals_strip(h: np.ndarray, strength: float) -> np.ndarray:
    """Compute tangent-space normals from N x N float32 height with <80 MB extra RAM."""
    out = np.empty((N, N, 3), dtype=np.uint8)
    S = 256
    for y0 in range(0, N, S):
        y1 = min(N, y0 + S)
        prev = h[(y0 - 1) % N]
        nxt = h[y1 % N]
        mid = h[y0:y1]
        # left/right neighbor in x via direct slicing
        dx = (np.roll(mid, -1, axis=1) - np.roll(mid, 1, axis=1)).astype(np.float32) * strength
        dy = (np.tile(nxt, (1, 1)) - np.tile(prev, (1, 1))).astype(np.float32) * strength
        # above simplified correctly by full-strip padded rows:
        ny_up = (np.roll(mid, -1, axis=0))  # replaced below with true global rows
        voidv = ny_up  # silence unused
        # True dy from padded rows:
        pad_rows = h[(np.arange(y0 - 1, y1 + 1) % N)]
        dy = ((pad_rows[2:] - pad_rows[:-2]) * strength).astype(np.float32)
        nz = np.full_like(dx, 1.0, dtype=np.float32)
        inv = (1.0 / np.sqrt(dx * dx + dy * dy + 1.0)).astype(np.float32)
        band = out[y0:y1]
        band[..., 0] = np.clip((-dx * inv) * 127.5 + 128.0, 0, 255).astype(np.uint8)
        band[..., 1] = np.clip((-dy * inv) * 127.5 + 128.0, 0, 255).astype(np.uint8)
        band[..., 2] = np.clip((nz * inv) * 127.5 + 128.0, 0, 255).astype(np.uint8)
        del dx, dy, nz, inv, pad_rows
    voidv_ok = None
    voidv_ok
    return out


def orm_rgb(ao, rough, metal):
    h, w = ao.shape
    out = np.empty((h, w, 3), dtype=np.uint8)
    out[..., 0] = np.clip(ao, 0, 1) * 255
    out[..., 1] = np.clip(rough, 0, 1) * 255
    out[..., 2] = np.clip(metal, 0, 1) * 255
    return out


def save_set(name: str, alb: np.ndarray, h: np.ndarray, strength: float, orm_arr: np.ndarray, q_alb=88):
    d = os.path.join(MASTER_OUT, name)
    os.makedirs(d, exist_ok=True)
    Image.fromarray(alb, "RGB").save(os.path.join(d, "albedo_4k.webp"), "WEBP", quality=93, method=4)
    Image.fromarray(alb, "RGB").save(os.path.join(RUNTIME_OUT, f"{name}_albedo.webp"), "WEBP", quality=q_alb, method=4)
    del alb
    # Normals at 2048^2 from 2048^2 downsampled field? No — native 4096^2 strips!
    nrm = normals_strip(h, strength)
    del h
    # Downsample normal to 2048^2 for compact single-file bundling; keep 4096^2 master in assets_4k_master!
    nim = Image.fromarray(nrm, "RGB").resize((2048, 2048), Image.BILINEAR)
    nim.save(os.path.join(RUNTIME_OUT, f"{name}_normal.webp"), "WEBP", quality=88, method=4)
    Image.fromarray(nrm, "RGB").save(os.path.join(d, "normal_4k.webp"), "WEBP", quality=93, method=4)
    del nrm, nim
    Image.fromarray(orm_arr, "RGB").save(os.path.join(d, "orm_4k.webp"), "WEBP", quality=93, method=4)
    oim = Image.fromarray(orm_arr, "RGB").resize((1024, 1024), Image.BILINEAR)
    oim.save(os.path.join(RUNTIME_OUT, f"{name}_orm.webp"), "WEBP", quality=90, method=4)


def make_solar():
    log("solar4k ...")
    fine = spectral_f4(1024, 1.5, 101, 0.02, 0.48)
    mid = spectral_f4(1024, 1.7, 102, 0.004, 0.2)
    rng = np.random.default_rng(4211)
    jt = rng.normal(0, 1, (64, 64)).astype(np.float32)
    alb = np.empty((N, N, 3), dtype=np.uint8)
    alb_bronze = np.empty((N, N, 3), dtype=np.uint8)
    orm = np.empty((N, N, 3), dtype=np.uint8)
    h = np.empty((N, N), dtype=np.float32)
    S = 512
    for y0 in range(0, N, S):
        y1 = y0 + S
        yy = np.arange(y0, y1)[:, None]
        xx = np.arange(N)[None, :]
        cy = (yy % 64).astype(np.float32)
        cx = (xx % 64).astype(np.float32)
        cyi = (yy // 64) % 64
        cxi = (xx // 64) % 64
        cj = jt[cyi, cxi]
        fm = fine[y0:y1]
        mm = mid[y0:y1]
        border = (cx < 3) | (cx >= 61) | (cy < 3) | (cy >= 61)
        bus = ((np.abs(cx - 21) < 1.2) | (np.abs(cx - 43) < 1.2)) & ~border
        fing = ((cy % 4.0) < 1.0) & (cx > 4) & (cx < 60) & ~border

        r = 20 + cj * 3.5 + mm * 3.0 + fm * 1.6
        g = 39 + cj * 5.0 + mm * 5.0 + fm * 2.5
        b = 98 + cj * 11.0 + mm * 8.0 + fm * 5.0
        ar = np.stack([r, g, b], axis=-1)
        ar[border] = (52, 58, 74)
        ar[bus] = (205, 213, 232)
        ar[fing] = (118, 132, 175)
        alb[y0:y1] = np.clip(ar, 0, 255).astype(np.uint8)

        rb = 96 + cj * 7.0 + mm * 7.0 + fm * 3.0
        gb = 63 + cj * 5.0 + mm * 5.0 + fm * 2.0
        bb = 36 + cj * 3.0 + mm * 3.0 + fm * 1.5
        br = np.stack([rb, gb, bb], axis=-1)
        br[border] = (48, 42, 38)
        br[bus] = (212, 206, 196)
        br[fing] = (146, 122, 98)
        alb_bronze[y0:y1] = np.clip(br, 0, 255).astype(np.uint8)

        hh = fm * 0.03
        hh[border] = -0.55
        hh[fing] += 0.16
        hh[bus] += 0.35
        bevel = np.clip(np.minimum(np.minimum(cx, 64 - cx), np.minimum(cy, 64 - cy)) / 5.0, 0, 1)
        h[y0:y1] = hh + (bevel - 1.0) * 0.35

        rough = np.full_like(hh, 0.24) + fm * 0.025
        rough[border] = 0.52
        rough[fing] = 0.34
        rough[bus] = 0.28
        metal = np.full_like(hh, 0.58)
        metal[border] = 0.35
        metal[fing] = 0.92
        metal[bus] = 0.95
        ao = np.ones_like(hh)
        ao[border] = 0.72
        orm[y0:y1] = orm_rgb(ao, rough, metal)
    save_set("solar4k", alb, h, 2.6, orm, q_alb=88)
    # Also bundle bronze albedo 4K for ISS legacy wings, sharing solar4k normal/ORM
    Image.fromarray(alb_bronze, "RGB").save(os.path.join(MASTER_OUT, "solar4k", "albedo_bronze_4k.webp"), "WEBP", quality=93, method=4)
    Image.fromarray(alb_bronze, "RGB").save(os.path.join(RUNTIME_OUT, "solar4k_bronze_albedo.webp"), "WEBP", quality=88, method=4)
    del alb_bronze, fine, mid, orm
    log("solar4k done")


def foil_height(seed: int):
    # Voronoi crease field computed at 2048^2 in row strips -> float32 N x N via PIL
    K = 2048
    G = 64
    rng = np.random.default_rng(seed)
    pts = rng.uniform(0, 1, (G, G, 2)).astype(np.float32)
    small = np.empty((K, K), dtype=np.float32)
    xs = np.arange(K, dtype=np.float32)[None, :] * G / K
    S = 128
    for y0 in range(0, K, S):
        y1 = y0 + S
        ys = np.arange(y0, y1, dtype=np.float32)[:, None] * G / K
        Xg = np.broadcast_to(xs, (y1 - y0, K))
        Yg = np.broadcast_to(ys, (y1 - y0, K))
        bx0 = np.floor(Xg).astype(np.int32)
        by0 = np.floor(Yg).astype(np.int32)
        d1 = np.full(Xg.shape, 1e9, dtype=np.float32)
        d2 = np.full(Xg.shape, 1e9, dtype=np.float32)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                bx = bx0 + dx
                by = by0 + dy
                px = bx.astype(np.float32) + pts[np.mod(by, G), np.mod(bx, G), 0]
                py = by.astype(np.float32) + pts[np.mod(by, G), np.mod(bx, G), 1]
                d = np.sqrt((px - Xg) ** 2 + (py - Yg) ** 2)
                closer = d < d1
                d2 = np.where(closer, d1, np.minimum(d2, d))
                d1 = np.where(closer, d, d1)
        small[y0:y1] = np.clip((d2 - d1) * 2.2, 0, 1)
    im_edge = Image.fromarray(small, mode="F").resize((N, N), Image.BICUBIC)
    edge = np.asarray(im_edge, dtype=np.float32).copy()
    del small, im_edge
    f1 = spectral_f4(1024, 1.25, seed + 1, 0.004, 0.18, sx=1.8, sy=0.6)
    f2 = spectral_f4(1024, 1.4, seed + 2, 0.006, 0.28, sx=0.7, sy=2.1)
    micro = spectral_f4(512, 1.2, seed + 3, 0.02, 0.46)
    h = edge * 0.55 + f1 * 0.55 + f2 * 0.32 + micro * 0.06
    valley = np.exp(-((1.0 - edge) ** 2) * 6.0).astype(np.float32)
    return h, edge, valley, f1, micro


def make_foils():
    log("kapton4k ...")
    h, edge, valley, f1, micro = foil_fields_run = foil_height(701)
    ft = np.clip(0.5 + f1 * 0.12 + (edge - 0.5) * 0.22, 0, 1)
    orm = np.empty((N, N, 3), dtype=np.uint8)
    S = 512
    alb = np.empty((N, N, 3), dtype=np.uint8)
    for y0 in range(0, N, S):
        y1 = y0 + S
        t = ft[y0:y1]
        v = valley[y0:y1]
        a = np.empty((y1 - y0, N, 3), dtype=np.float32)
        a[..., 0] = 156 + 90 * t - 24 * v
        a[..., 1] = 98 + 78 * t - 18 * v
        a[..., 2] = 24 + 40 * t - 8 * v
        alb[y0:y1] = np.clip(a, 0, 255).astype(np.uint8)
        rough = np.clip(0.27 + v * 0.18 + micro[y0:y1] * 0.03, 0.14, 0.58)
        metal = np.full_like(rough, 0.96) - v * 0.08
        ao = np.clip(1.0 - v * 0.32, 0.55, 1.0)
        orm[y0:y1] = orm_rgb(ao, rough, metal)
    del edge, valley, f1, micro, ft
    save_set("kapton4k", alb, h, 2.4, orm, q_alb=86)
    del orm
    log("kapton4k done")

    log("foil4k ...")
    h, edge, valley, f1, micro = foil_height(907)
    st = np.clip(0.55 + f1 * 0.1 + edge * 0.18, 0, 1)
    alb = np.empty((N, N, 3), dtype=np.uint8)
    orm = np.empty((N, N, 3), dtype=np.uint8)
    for y0 in range(0, N, S):
        y1 = y0 + S
        t = st[y0:y1]
        v = valley[y0:y1]
        a = np.empty((y1 - y0, N, 3), dtype=np.float32)
        a[..., 0] = 178 + 58 * t - 22 * v
        a[..., 1] = 181 + 58 * t - 22 * v
        a[..., 2] = 188 + 58 * t - 22 * v
        alb[y0:y1] = np.clip(a, 0, 255).astype(np.uint8)
        rough = np.clip(0.22 + v * 0.16 + micro[y0:y1] * 0.03, 0.12, 0.55)
        metal = np.full_like(rough, 0.97)
        ao = np.clip(1.0 - v * 0.25, 0.65, 1.0)
        orm[y0:y1] = orm_rgb(ao, rough, metal)
    del edge, valley, f1, micro, st
    save_set("foil4k", alb, h, 2.6, orm, q_alb=86)
    del orm
    log("foil4k done")


def make_mli():
    log("mli4k ...")
    fabric = spectral_f4(1024, 1.65, 501, 0.004, 0.4)
    wrinkle = spectral_f4(1024, 1.5, 502, 0.003, 0.12)
    patina = np.clip(spectral_f4(512, 1.8, 503, 0.001, 0.035) * 0.5 + 0.2, 0, 1)
    alb = np.empty((N, N, 3), dtype=np.uint8)
    orm = np.empty((N, N, 3), dtype=np.uint8)
    h = np.empty((N, N), dtype=np.float32)
    S = 256
    for y0 in range(0, N, S):
        y1 = y0 + S
        yy = np.arange(y0, y1, dtype=np.float32)[:, None]
        xx = np.arange(N, dtype=np.float32)[None, :]
        P = 128.0
        px = np.mod(xx, P)
        py = np.mod(yy, P)
        seam_d = np.minimum(np.minimum(px, P - px), np.minimum(py, P - py))
        puff = np.sin((px / P) * np.pi) * np.sin((py / P) * np.pi)
        seam = seam_d < 3.0
        sd = np.broadcast_to(seam_d, (S, N)) if seam_d.shape != (S, N) else seam_d
        stitch = ((np.floor(yy / 3.0) % 2 == 0) & (sd < 1.6))
        weave = (np.sin(xx * 2 * np.pi / 3.0) * np.sin(np.broadcast_to(yy, (S, N)) * 2 * np.pi / 3.0)).astype(np.float32)
        hf = fabric[y0:y1]
        hw = wrinkle[y0:y1]
        hp = patina[y0:y1]
        hh = puff * 1.4 + hw * 0.35 + hf * 0.12 + weave * 0.04
        hh[seam] -= 0.9
        hh[stitch] -= 0.6
        h[y0:y1] = hh
        shade = 0.92 + puff * 0.06 + hw * 0.025 + hf * 0.015
        a = np.empty((S, N, 3), dtype=np.float32)
        a[..., 0] = 236 * shade - hp * 18
        a[..., 1] = 232 * shade - hp * 24
        a[..., 2] = 223 * shade - hp * 30
        a[seam] *= 0.74
        alb[y0:y1] = np.clip(a, 0, 255).astype(np.uint8)
        rough = np.clip(0.74 - puff * 0.08 + hf * 0.04, 0.52, 0.92)
        metal = np.full_like(rough, 0.04)
        ao = np.clip(0.88 + puff * 0.12 - seam * 0.22, 0.5, 1.0)
        orm[y0:y1] = orm_rgb(ao, rough, metal)
    del fabric, wrinkle, patina
    save_set("mli4k", alb, h, 2.2, orm, q_alb=86)
    del orm
    log("mli4k done")


if __name__ == "__main__":
    make_solar()
    make_foils()
    make_mli()
    for f in sorted(os.listdir(RUNTIME_OUT)):
        sz = os.path.getsize(os.path.join(RUNTIME_OUT, f)) / 1024
        print(f"runtime {f}: {sz:.0f} KB")
