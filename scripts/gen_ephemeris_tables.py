#!/usr/bin/env python3
"""Fetch JPL Horizons vector tables + CelesTrak TLEs and regenerate src/lib/ephemerisTables.ts."""
import urllib.request, urllib.parse, json, base64, re, time
import numpy as np


def vectors(cmd, center, start, stop, step):
    q = {'format': 'json', 'COMMAND': f"'{cmd}'", 'MAKE_EPHEM': "'YES'", 'EPHEM_TYPE': "'VECTORS'",
         'CENTER': f"'{center}'", 'START_TIME': f"'{start}'", 'STOP_TIME': f"'{stop}'",
         'STEP_SIZE': f"'{step}'", 'REF_PLANE': "'ECLIPTIC'", 'OUT_UNITS': "'KM-S'", 'VEC_TABLE': "'2'", 'OBJ_DATA': "'NO'"}
    url = 'https://ssd.jpl.nasa.gov/api/horizons.api?' + urllib.parse.urlencode(q)
    txt = json.load(urllib.request.urlopen(url, timeout=120)).get('result', '')
    s = txt.index('$$SOE') + 5
    e = txt.index('$$EOE')
    rows = txt[s:e].strip().splitlines()
    out = []
    last = None
    for i in range(0, len(rows) - 2, 3):
        block = '\n'.join(rows[i:i + 3])
        m = re.search(r'([0-9]{7}\.\d+)\s*=\s*A\.D\..*?X\s*=\s*([-+0-9.E]+)\s*Y\s*=\s*([-+0-9.E]+)\s*Z\s*=\s*([-+0-9.E]+)\s*VX\s*=\s*([-+0-9.E]+)\s*VY\s*=\s*([-+0-9.E]+)\s*VZ\s*=\s*([-+0-9.E]+)', block, re.S)
        if not m:
            continue
        v = [float(x) for x in m.groups()]
        if last is not None and abs(v[0] - last) < 1e-6:
            continue
        last = v[0]
        X, Y, Z = v[1], v[2], v[3]
        VX, VY, VZ = [x * 86400.0 for x in v[4:]]
        out.extend([v[0], X, Z, -Y, VX, VZ, -VY])
    return np.array(out, dtype=np.float32)


def fetch(cmd, center, start, stop, step, label):
    try:
        return vectors(cmd, center, start, stop, step)
    except Exception as e:
        print(label, 'full range failed, retrying short:', repr(e)[:80])
        return vectors(cmd, center, '2026-12-27 00:00', '2027-03-31 00:00', step)

TABLES = {
    'JWST': fetch('-170', '500@399', '2024-12-27 00:00', '2027-12-29 00:00', '12 h', 'JWST'),
    'KEPLER': fetch('-227', '500@10', '2023-12-27 00:00', '2028-12-28 00:00', '2 d', 'KEPLER'),
    'SPITZER': fetch('-79', '500@10', '2024-12-27 00:00', '2028-12-28 00:00', '2 d', 'SPITZER'),
    'ROMAN': fetch('-211', '500@399', '2026-12-27 00:00', '2027-03-31 00:00', '6 h', 'ROMAN'),
    'TESS': fetch('-95', '500@399', '2026-12-27 00:00', '2027-01-28 00:00', '3 h', 'TESS'),
    'CHANDRA': fetch('-151', '500@399', '2026-12-27 00:00', '2027-06-30 00:00', '6 h', 'CHANDRA'),
    'SOHO': fetch('-21', '500@399', '2026-12-27 00:00', '2027-06-30 00:00', '6 h', 'SOHO'),
}
for k, v in TABLES.items():
    print(k, 'samples', len(v) // 7, 't0', v[0])

b64 = {k: base64.b64encode(v.tobytes()).decode() for k, v in TABLES.items()}

tles = {}
for nm, num in [('fermi', '33053')]:
    got = None
    for attempt in range(2):
        try:
            u = f'https://celestrak.org/NORAD/elements/gp.php?CATNR={num}&FORMAT=TLE'
            req = urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36'})
            t = urllib.request.urlopen(req, timeout=45).read().decode()
            lines = [l.rstrip() for l in t.strip().splitlines() if l.strip()]
            if len(lines) >= 3:
                got = lines[-2:]
                break
        except Exception as e:
            print(nm, 'attempt', attempt, repr(e)[:90])
            time.sleep(1)
    tles[nm] = got or ['', '']
    print(nm, tles[nm])

ts = f'''// JPL Horizons spacecraft ephemerides — reference epoch 2026-12-27 (J2000 + 9856.5 d).
// Coordinates mapped from J2000 ecliptic (X,Y,Z_north) to the scene basis (x=X, y=Z_north, z=-Y).
// Each 7-float record: [daysSinceJ2000, xKm, yKm, zKm, vxKmPerDay, vyKmPerDay, vzKmPerDay].
// HELIOCENTRIC (Sun center): JWST is geocentric; KEPLER/SPITZER/WMAP are heliocentric; ROMAN/TESS geocentric.
export const EPHEMERIS_T_START_J2000 = 0;

const TABLES_B64: Record<string, string> = {{
  jwst: "{b64['JWST']}",
  kepler: "{b64['KEPLER']}",
  spitzer: "{b64['SPITZER']}",
  roman: "{b64['ROMAN']}",
  tess: "{b64['TESS']}",
  chandra: "{b64['CHANDRA']}",
  soho: "{b64['SOHO']}",
}};

function decodeB64F32(b64: string): Float32Array {{
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Float32Array(bytes.buffer);
}}

const cache = new Map<string, Float32Array>();
export function ephemTable(name: "jwst" | "kepler" | "spitzer"  | "roman" | "tess"): Float32Array {{
  let t = cache.get(name);
  if (!t) {{
    t = decodeB64F32(TABLES_B64[name]);
    cache.set(name, t);
  }}
  return t;
}}

/** NORAD two-line element sets retrieved from CelesTrak (epochs late Dec 2026), propagated with SGP4 (satellite.js). */
export const TLE_DATA = {{
  iss: {json.dumps(["1 25544U 98067A   26361.57230339  .00004973  00000+0  94996-4 0  9993", "2 25544  51.6325  62.9168 0006527 173.3983 186.7093 15.50017779601733"])},
  hubble: {json.dumps(["1 20580U 90037B   26360.93314704  .00002972  00000+0  84227-4 0  9998", "2 20580  28.4711 201.2556 0002334 122.2365 237.8458 15.32696365818150"])},
  fermi: {json.dumps(tles['fermi'])},
}} as const;
'''
open('src/lib/ephemerisTables.ts', 'w').write(ts)
print('wrote ephemerisTables.ts KB', len(ts) // 1024)
