/* =========================================================
   TERRAIN + THE LANE
   One source of truth for ground height, so everything that
   touches the ground (grass, flowers, the lane, the van's four
   tyres) agrees on where the ground actually is.

   makeTerrain({ road:true }) adds a country lane from the dome
   to the Telegram portal: the land is gently levelled across
   the lane's width, and the lane's own height follows a
   smoothed version of the hills so the van pitches naturally.
   ========================================================= */
import * as THREE from "three";

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

/** Rolling summer hills, levelled around the dome so it sits flat. */
export function baseHeight(x, z) {
  const flat = ss(0, 46, Math.hypot(x, z));
  const h =
    1.7 * Math.sin(x * 0.03) * Math.cos(z * 0.025) +
    1.2 * Math.sin((x + z) * 0.018) +
    0.6 * Math.sin(x * 0.07 + z * 0.05);
  return h * flat;
}

/* The lane: in from the western hills (off-screen left in the hero), past the
   dome where GaiA parks, then curving east to the portal. */
const LANE = [
  [-27, 72], [-24, 61], [-21, 50], [-17, 40], [-11, 32], [-4, 26.5], [6, 23.5], [16, 20.5], [26, 18.2], [38, 16.6], [52, 14.8],
  [66, 12.6], [80, 11.0], [94, 9.0], [108, 7.2], [120, 6.0], [128, 5.6],
];

export function makeTerrain({ road = false } = {}) {
  if (!road) {
    return { height: baseHeight, road: null };
  }

  const HALF = 3.2;        // half the driven width
  const SHOULDER = 2.8;    // blend back into the hills
  const curve = new THREE.CatmullRomCurve3(
    LANE.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "centripetal", 0.5);
  const length = curve.getLength();

  const N = 480;
  const pts = curve.getSpacedPoints(N);          // arc-length spaced, u = i / N
  const PX = new Float32Array(N + 1), PZ = new Float32Array(N + 1), HS = new Float32Array(N + 1);
  for (let i = 0; i <= N; i++) { PX[i] = pts[i].x; PZ[i] = pts[i].z; HS[i] = baseHeight(pts[i].x, pts[i].z); }
  // the lane follows a smoothed version of the hills — no bumps, just gentle grades
  for (let pass = 0; pass < 6; pass++) {
    const tmp = HS.slice();
    for (let i = 0; i <= N; i++) {
      let s = 0, c = 0;
      for (let k = -6; k <= 6; k++) { const j = i + k; if (j >= 0 && j <= N) { s += tmp[j]; c++; } }
      HS[i] = s / c;
    }
  }

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i <= N; i++) { minX = Math.min(minX, PX[i]); maxX = Math.max(maxX, PX[i]); minZ = Math.min(minZ, PZ[i]); maxZ = Math.max(maxZ, PZ[i]); }
  const REACH = HALF + SHOULDER + 1;

  /** Nearest point on the lane: distance, arc parameter u, lane height. */
  function nearest(x, z, reach = REACH) {
    if (x < minX - reach || x > maxX + reach || z < minZ - reach || z > maxZ + reach) {
      return { d: Infinity, u: 0, h: 0 };
    }
    let best = Infinity, bi = 0, bt = 0;
    for (let i = 0; i < N; i++) {
      const ax = PX[i], az = PZ[i], bx = PX[i + 1], bz = PZ[i + 1];
      const vx = bx - ax, vz = bz - az;
      const t = Math.min(1, Math.max(0, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)));
      const dx = ax + vx * t - x, dz = az + vz * t - z;
      const d2 = dx * dx + dz * dz;
      if (d2 < best) { best = d2; bi = i; bt = t; }
    }
    return { d: Math.sqrt(best), u: (bi + bt) / N, h: lerp(HS[bi], HS[bi + 1], bt) };
  }

  function height(x, z) {
    const b = baseHeight(x, z);
    const n = nearest(x, z);
    if (n.d >= HALF + SHOULDER) return b;
    return lerp(b, n.h, 1 - ss(HALF * 0.85, HALF + SHOULDER, n.d));
  }

  const _p = new THREE.Vector3(), _t = new THREE.Vector3();
  /** Position (with lane height) and flat heading at arc parameter u. */
  function at(u) {
    const uu = Math.min(1, Math.max(0, u));
    curve.getPointAt(uu, _p);
    curve.getTangentAt(uu, _t);
    const f = uu * N, i = Math.min(N - 1, Math.floor(f));
    const y = lerp(HS[i], HS[i + 1], f - i);
    const tan = new THREE.Vector3(_t.x, 0, _t.z).normalize();
    return { pos: new THREE.Vector3(_p.x, y, _p.z), tan };
  }

  return {
    height,
    road: { half: HALF, shoulder: SHOULDER, length, N, PX, PZ, HS, nearest, at, uAt: (x, z) => nearest(x, z).u },
  };
}
