/* =========================================================
   MEADOW — hyper-real lush summer.
   · ground:  painterly vertex colour (lush, dry-gold, shaded)
   · lane:    a dirt country lane with tyre ruts and a grassy
              crown, draped on the land (when terrain has a road)
   · grass:   curved, tapered blades in tufts, root→tip gradient
   · flowers: cosmos, poppies, daisies, cornflowers, sunflowers —
              real petals, centres, stems and leaves; petals take
              the per-instance colour and glow softly at dusk
   Everything is placed by the same terrain.height(), kept off
   the lane and out of the dome. Counts scale down on mobile.
   ========================================================= */
import * as THREE from "three";

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const DOME_R = 19.5;

export function buildMeadow(THREE_, uniforms, quality = {}, terrain, opts = {}) {
  const H = terrain.height;
  const road = terrain.road;
  const group = new THREE.Group();
  const GRASS = quality.grass ?? 16000;
  const FLOWERS = quality.flowers ?? 2600;
  const SUNFLOWERS = quality.sunflowers ?? 90;

  const laneDist = (x, z) => (road ? road.nearest(x, z).d : Infinity);
  const clearings = opts.clearings || [];
  const nearCamera = (x, z, r) => clearings.some((c) => Math.hypot(x - c.x, z - c.z) < r);
  // where the camera spends its time: around the dome & van, and along the lane
  const interest = (x, z) => {
    const r = Math.hypot(x, z);
    const near = 1 - ss(45, 110, r);
    const lane = road ? 1 - ss(8, 42, road.nearest(x, z, 46).d) : 0;
    return Math.max(near, lane);
  };

  /* ---------------- ground ---------------- */
  const groundGeo = new THREE.PlaneGeometry(900, 900, 170, 170);
  groundGeo.rotateX(-Math.PI / 2);
  const gp = groundGeo.getAttribute("position");
  const gcol = new Float32Array(gp.count * 3);
  const lush = new THREE.Color(0x4b7d33), deep = new THREE.Color(0x2f5a24), gold = new THREE.Color(0x9a9a45),
    pale = new THREE.Color(0x6e9c45), dirt = new THREE.Color(0x8d7650), c = new THREE.Color();
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i), z = gp.getZ(i);
    gp.setY(i, H(x, z));
    const n1 = vnoise(x * 0.035, z * 0.035), n2 = vnoise(x * 0.11 + 40, z * 0.11 - 7), n3 = vnoise(x * 0.012 - 9, z * 0.012 + 3);
    c.copy(lush).lerp(deep, ss(0.45, 0.8, n1) * 0.8).lerp(pale, ss(0.55, 0.9, n2) * 0.5).lerp(gold, ss(0.62, 0.92, n3) * 0.55);
    if (road) { const d = laneDist(x, z); c.lerp(dirt, (1 - ss(road.half - 0.5, road.half + 2.4, d)) * 0.7); }
    const r = Math.hypot(x, z);
    if (r < DOME_R + 1) c.multiplyScalar(0.72);
    gcol[i * 3] = c.r; gcol[i * 3 + 1] = c.g; gcol[i * 3 + 2] = c.b;
  }
  groundGeo.setAttribute("color", new THREE.BufferAttribute(gcol, 3));
  groundGeo.computeVertexNormals();
  const groundMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 });
  injectNight(groundMat, uniforms, 0.32);
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.receiveShadow = true;
  group.add(ground);

  /* ---------------- the lane ---------------- */
  let lane = null;
  if (road) {
    lane = buildLane(road, H, opts.laneEndU ?? 1, uniforms);
    group.add(lane);
  }

  /* ---------------- grass tufts ---------------- */
  const grassMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  injectWind(grassMat, uniforms, 1.0);
  injectNight(grassMat, uniforms, 0.42);
  { // light both faces of a blade with the same up-tipped normal (no dark backs)
    const prev = grassMat.onBeforeCompile;
    grassMat.onBeforeCompile = (sh) => { prev(sh); sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n normal = normalize(vNormal);"); };
  }
  const grass = new THREE.InstancedMesh(bladeGeometry(), grassMat, GRASS);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
  {
    let i = 0, guard = 0;
    while (i < GRASS && guard++ < GRASS * 40) {
      const cx = -140 + Math.random() * 300, cz = -150 + Math.random() * 300;
      if (Math.random() > 0.1 + 0.9 * interest(cx, cz)) continue;
      if (Math.hypot(cx, cz) < DOME_R || laneDist(cx, cz) < (road ? road.half + 0.6 : 0)) continue;
      const tuft = 5 + ((Math.random() * 6) | 0);
      for (let k = 0; k < tuft && i < GRASS; k++) {
        const x = cx + (Math.random() - 0.5) * 1.1, z = cz + (Math.random() - 0.5) * 1.1;
        if (laneDist(x, z) < (road ? road.half + 0.4 : 0)) continue;
        const sc = 0.85 + Math.random() * 0.95;
        e.set((Math.random() - 0.5) * 0.35, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.35);
        q.setFromEuler(e); s.set(sc * (0.8 + Math.random() * 0.4), sc, sc); p.set(x, H(x, z), z);
        grass.setMatrixAt(i, m.compose(p, q, s));
        const v = 0.78 + Math.random() * 0.36;
        grass.setColorAt(i, c.setRGB(v * (0.95 + Math.random() * 0.12), v, v * (0.85 + Math.random() * 0.15)));
        i++;
      }
    }
    grass.count = i;
  }
  grass.instanceMatrix.needsUpdate = true;
  grass.instanceColor.needsUpdate = true;
  group.add(grass);

  /* ---------------- flowers ---------------- */
  const flowerMat = makeFlowerMaterial(uniforms);
  const varieties = [
    { geo: flowerGeometry(SPECS.cosmos), share: 0.32, palette: [0xff6fae, 0xff3d8b, 0xfbe7f0, 0xc77dff, 0xff9ec7, 0xe0479b] },
    { geo: flowerGeometry(SPECS.poppy), share: 0.22, palette: [0xff3b2f, 0xff6a1a, 0xffa21a, 0xf2363b] },
    { geo: flowerGeometry(SPECS.daisy), share: 0.26, palette: [0xffffff, 0xfff6e2, 0xfff0b0] },
    { geo: flowerGeometry(SPECS.cornflower), share: 0.20, palette: [0x4f7cff, 0x6a5cff, 0x2fb0ff, 0x9a6bff] },
  ];
  const flowers = [];
  for (const v of varieties) {
    const count = Math.round(FLOWERS * v.share);
    const mesh = new THREE.InstancedMesh(v.geo, flowerMat, count);
    let i = 0, guard = 0;
    while (i < count && guard++ < count * 60) {
      // flowers grow in drifts: pick a drift centre, scatter a little colony
      const cx = -130 + Math.random() * 280, cz = -140 + Math.random() * 280;
      if (Math.random() > 0.06 + 0.94 * interest(cx, cz)) continue;
      const colony = 3 + ((Math.random() * 7) | 0);
      const col = v.palette[(Math.random() * v.palette.length) | 0];
      for (let k = 0; k < colony && i < count; k++) {
        const x = cx + (Math.random() - 0.5) * 4, z = cz + (Math.random() - 0.5) * 4;
        if (Math.hypot(x, z) < DOME_R + 0.5) continue;
        if (road && laneDist(x, z) < road.half + 1.1) continue;
        if (nearCamera(x, z, 8)) continue;
        const sc = 0.8 + Math.random() * 0.6;
        e.set((Math.random() - 0.5) * 0.25, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.25);
        q.setFromEuler(e); s.setScalar(sc); p.set(x, H(x, z) - 0.05, z);
        mesh.setMatrixAt(i, m.compose(p, q, s));
        c.setHex(col).offsetHSL((Math.random() - 0.5) * 0.03, 0, (Math.random() - 0.5) * 0.08);
        mesh.setColorAt(i, c);
        i++;
      }
    }
    mesh.count = i;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
    flowers.push(mesh);
  }

  /* sunflowers — tall, faces turned toward the low golden sun */
  {
    const sunGeo = flowerGeometry(SPECS.sunflower);
    const mesh = new THREE.InstancedMesh(sunGeo, flowerMat, SUNFLOWERS);
    const faceYaw = opts.sunYaw ?? Math.PI * 0.25;
    let i = 0, guard = 0;
    while (i < SUNFLOWERS && guard++ < SUNFLOWERS * 200) {
      const a = Math.random() * Math.PI * 2, r = DOME_R + 2 + Math.random() * 40;
      const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
      const lane = road ? road.nearest(cx, cz, 20).d : 99;
      // a stand behind the dome, and a row along the far side of the lane
      if (!(lane > road?.half + 2.5 && lane < 16) && Math.random() > 0.25) continue;
      if (road && lane < road.half + 2.2) continue;
      if (nearCamera(cx, cz, 14)) continue;
      const sc = 0.9 + Math.random() * 0.5;
      e.set(0, faceYaw + (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.12);
      q.setFromEuler(e); s.setScalar(sc); p.set(cx, H(cx, cz) - 0.05, cz);
      mesh.setMatrixAt(i, m.compose(p, q, s));
      mesh.setColorAt(i, c.setHex([0xffc21a, 0xffb000, 0xffd23f][(Math.random() * 3) | 0]));
      i++;
    }
    mesh.count = i;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
    flowers.push(mesh);
  }

  return { group, ground, grass, flowers, lane };
}

/* ======================= geometry ======================= */

/** One curved, tapered grass blade: dark root → golden tip, normals tipped up. */
function bladeGeometry() {
  const segs = 5, Hh = 1.05, W = 0.16;
  const pos = [], col = [], nrm = [], idx = [];
  const root = new THREE.Color(0x2f5b21), mid = new THREE.Color(0x62a036), tip = new THREE.Color(0xdcd57c);
  const c = new THREE.Color();
  // three verts per row: edges forward, midrib back → a V-folded blade; normals fan out across
  // the width so it shades round up close instead of reading as a flat green triangle
  const nL = new THREE.Vector3(-0.42, 1, 0.12).normalize(), nM = new THREE.Vector3(0, 1, 0.2).normalize(), nR = new THREE.Vector3(0.42, 1, 0.12).normalize();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, w = W * Math.pow(1 - t, 0.85), y = Hh * t, bend = 0.42 * t * t;
    pos.push(-w / 2, y, bend, 0, y, bend - w * 0.28, w / 2, y, bend);
    if (t < 0.55) c.copy(root).lerp(mid, t / 0.55); else c.copy(mid).lerp(tip, (t - 0.55) / 0.45);
    const k = 1.1;                                           // a faint sheen down the midrib
    col.push(c.r, c.g, c.b, Math.min(1, c.r * k), Math.min(1, c.g * k), Math.min(1, c.b * k), c.r, c.g, c.b);
    nrm.push(nL.x, nL.y, nL.z, nM.x, nM.y, nM.z, nR.x, nR.y, nR.z);   // lit like the ground → lush, even meadow
  }
  for (let i = 0; i < segs; i++) {
    const a = 3 * i, b = a + 3;
    idx.push(a, a + 1, b, a + 1, b + 1, b, a + 1, a + 2, b + 1, a + 2, b + 2, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  g.setIndex(idx);
  return g;
}

const SPECS = {
  cosmos:     { layers: [{ petals: 8, len: 0.62, wid: 0.34, cup: 0.22, curl: 0.03, r0: 0.06 }], centerR: 0.14, centerColor: 0xf5c518, stemH: 1.6, tilt: 0.12, leaf: 0.5 },
  poppy:      { layers: [{ petals: 5, len: 0.5, wid: 0.66, cup: 0.62, curl: 0.1, r0: 0.04 }], centerR: 0.12, centerColor: 0x1d1420, stemH: 1.35, tilt: 0.18, leaf: 0.45 },
  daisy:      { layers: [{ petals: 16, len: 0.42, wid: 0.12, cup: 0.1, curl: -0.02, r0: 0.1 }, { petals: 14, len: 0.36, wid: 0.11, cup: 0.18, curl: 0, r0: 0.09, offset: 0.5 }], centerR: 0.15, centerColor: 0xffc21a, stemH: 1.05, tilt: 0.1, leaf: 0.4 },
  cornflower: { layers: [{ petals: 10, len: 0.36, wid: 0.17, cup: 0.42, curl: 0.05, r0: 0.06 }], centerR: 0.1, centerColor: 0x34265f, stemH: 1.3, tilt: 0.14, leaf: 0.38 },
  sunflower:  { layers: [{ petals: 22, len: 0.85, wid: 0.24, cup: 0.12, curl: 0.04, r0: 0.4 }, { petals: 22, len: 0.7, wid: 0.22, cup: 0.2, curl: 0.02, r0: 0.36, offset: 0.5 }], centerR: 0.44, centerColor: 0x4a2b12, stemH: 3.6, tilt: 1.12, leaf: 0.95, stemW: 0.11 },
};

/** A whole flower in one geometry. aTint=1 on petals (take the instance colour), 0 elsewhere. */
function flowerGeometry(spec) {
  const pos = [], col = [], tint = [];
  const g = new THREE.Color(0x3f7f28), gDark = new THREE.Color(0x24501a);
  const tri = (a, b, cc, ca, cb, ccol, t) => {
    pos.push(...a, ...b, ...cc);
    col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, ccol.r, ccol.g, ccol.b);
    tint.push(t, t, t);
  };
  const quad = (a, b, cc, d, ca, cb, ccc, cd, t) => { tri(a, b, cc, ca, cb, ccc, t); tri(a, cc, d, ca, ccc, cd, t); };

  // head transform: tilt about Z, then lift to the top of the stem
  const ct = Math.cos(spec.tilt), st = Math.sin(spec.tilt);
  const head = ([x, y, z]) => [x * ct - y * st, x * st + y * ct + spec.stemH, z];

  // petals
  const shade = (k) => new THREE.Color().setScalar(k);
  for (const L of spec.layers) {
    // broad petals get a cupped cross-section (a crease down the middle, edges lifted) and a
    // rounder outline; narrow ones (daisy, cornflower) stay single strips — they're tiny anyway
    const folded = L.wid >= 0.2, rows = folded ? 7 : 5;
    for (let pi = 0; pi < L.petals; pi++) {
      const a = ((pi + (L.offset || 0)) / L.petals) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const row = (t) => {
        const along = L.r0 + L.len * t;
        const w = L.wid * 0.5 * Math.pow(Math.sin(Math.PI * (0.1 + 0.9 * t)), folded ? 0.55 : 0.7);
        const lx = along * Math.cos(L.cup), ly = along * Math.sin(L.cup) + L.curl * t * t;
        const f = folded ? w * 0.32 : 0;                       // midline sits lower than the edges
        const mx = lx + f * Math.sin(L.cup), my = ly - f * Math.cos(L.cup);
        const rot = (xx, yy, zz) => head([xx * ca - zz * sa, yy, xx * sa + zz * ca]);
        return [rot(lx, ly, -w), rot(lx, ly, w), rot(mx, my, 0)];
      };
      for (let k = 0; k < rows; k++) {
        const t0 = k / rows, t1 = (k + 1) / rows;
        const [l0, r0, m0] = row(t0), [l1, r1, m1] = row(t1);
        const s0 = shade(0.6 + 0.4 * Math.min(1, t0 * 1.8)), s1 = shade(0.6 + 0.4 * Math.min(1, t1 * 1.8));
        if (!folded) { quad(l0, r0, r1, l1, s0, s0, s1, s1, 1); continue; }
        const d0 = s0.clone().multiplyScalar(0.9), d1 = s1.clone().multiplyScalar(0.9);
        quad(l0, m0, m1, l1, s0, d0, d1, s1, 1);
        quad(m0, r0, r1, m1, d0, s0, s1, d1, 1);
      }
    }
  }

  // centre: a soft dome
  const cc = new THREE.Color(spec.centerColor), ccHi = cc.clone().multiplyScalar(1.35);
  const cg = new THREE.SphereGeometry(spec.centerR, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed();
  const cpos = cg.getAttribute("position");
  for (let i = 0; i < cpos.count; i += 3) {
    const v = [0, 1, 2].map((k) => head([cpos.getX(i + k), cpos.getY(i + k) * 0.55 + 0.02, cpos.getZ(i + k)]));
    tri(v[0], v[1], v[2], ccHi, cc, cc, 0);
  }

  // stem: two crossed tapering strips with a gentle lean
  const sw = spec.stemW || 0.06;
  for (let face = 0; face < 2; face++) {
    const segs = 4;
    for (let k = 0; k < segs; k++) {
      const t0 = k / segs, t1 = (k + 1) / segs;
      const w0 = sw * (1 - 0.4 * t0), w1 = sw * (1 - 0.4 * t1);
      const lean = (t) => 0.06 * t * t;
      const P = (t, w) => (face === 0 ? [lean(t) + w, spec.stemH * t, 0] : [lean(t), spec.stemH * t, w]);
      const c0 = gDark.clone().lerp(g, t0), c1 = gDark.clone().lerp(g, t1);
      quad(P(t0, -w0 / 2), P(t0, w0 / 2), P(t1, w1 / 2), P(t1, -w1 / 2), c0, c0, c1, c1, 0);
    }
  }

  // leaf
  {
    const y0 = spec.stemH * 0.34, len = spec.leaf, wid = len * 0.32, up = 0.6;
    const rows = 4;
    const row = (t) => {
      const along = len * t, w = wid * 0.5 * Math.sin(Math.PI * t);
      const x = along * Math.cos(up), y = y0 + along * Math.sin(up) - 0.25 * len * t * t;
      return [[x, y, -w], [x, y, w]];
    };
    for (let k = 0; k < rows; k++) {
      const [l0, r0] = row(k / rows), [l1, r1] = row((k + 1) / rows);
      quad(l0, r0, r1, l1, g, g, g, g, 0);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute("aTint", new THREE.Float32BufferAttribute(tint, 1));
  geo.computeVertexNormals();
  return geo;
}

/** The lane: a draped ribbon with a dirt texture (ruts, grassy crown, feathered verges). */
function buildLane(road, H, endU, uniforms) {
  const W = road.half + 1.3;
  const cols = 9;
  const iEnd = Math.min(road.N, Math.round(endU * road.N));
  const pos = [], uv = [], idx = [];
  let along = 0;
  for (let i = 0; i <= iEnd; i++) {
    const x = road.PX[i], z = road.PZ[i];
    const i0 = Math.max(0, i - 1), i1 = Math.min(road.N, i + 1);
    let tx = road.PX[i1] - road.PX[i0], tz = road.PZ[i1] - road.PZ[i0];
    const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    const rx = -tz, rz = tx;
    if (i > 0) along += Math.hypot(x - road.PX[i - 1], z - road.PZ[i - 1]);
    for (let k = 0; k <= cols; k++) {
      const off = -W + (2 * W * k) / cols;
      const px = x + rx * off, pz = z + rz * off;
      pos.push(px, H(px, pz) + 0.06, pz);
      uv.push(k / cols, along / 7);
    }
  }
  for (let i = 0; i < iEnd; i++) {
    for (let k = 0; k < cols; k++) {
      const a = i * (cols + 1) + k, b = a + 1, c = a + cols + 1, d = c + 1;
      idx.push(a, b, c, b, d, c);   // counter-clockwise from above → faces up
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  const tex = new THREE.CanvasTexture(laneCanvas());
  tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 8; tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({
    map: tex, transparent: true, depthWrite: false, roughness: 1, metalness: 0,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  injectNight(mat, uniforms, 0.5);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  return mesh;
}

function laneCanvas() {
  const w = 256, h = 512;
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const x = cv.getContext("2d");
  x.fillStyle = "#b9946a"; x.fillRect(0, 0, w, h);
  // speckle: grit, pebbles, sun-baked patches
  for (let i = 0; i < 2600; i++) {
    const r = Math.random();
    x.fillStyle = r < 0.45 ? "rgba(120,88,58,.35)" : r < 0.8 ? "rgba(220,196,150,.35)" : "rgba(90,70,48,.5)";
    const s = 1 + Math.random() * 3;
    x.fillRect(Math.random() * w, Math.random() * h, s, s);
  }
  // twin tyre ruts — darker, smoother
  for (const u of [0.3, 0.7]) {
    const g = x.createLinearGradient((u - 0.09) * w, 0, (u + 0.09) * w, 0);
    g.addColorStop(0, "rgba(110,80,52,0)"); g.addColorStop(0.5, "rgba(110,80,52,.55)"); g.addColorStop(1, "rgba(110,80,52,0)");
    x.fillStyle = g; x.fillRect((u - 0.09) * w, 0, 0.18 * w, h);
  }
  // grassy crown down the middle
  for (let i = 0; i < 900; i++) {
    const px = w * (0.5 + (Math.random() - 0.5) * 0.12 * (0.6 + Math.random()));
    x.strokeStyle = `rgba(${70 + Math.random() * 40},${120 + Math.random() * 50},${40 + Math.random() * 20},.7)`;
    x.lineWidth = 1 + Math.random();
    const py = Math.random() * h;
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + (Math.random() - 0.5) * 3, py - 3 - Math.random() * 6); x.stroke();
  }
  // feather the verges into the grass
  x.globalCompositeOperation = "destination-in";
  const edge = x.createLinearGradient(0, 0, w, 0);
  edge.addColorStop(0, "rgba(0,0,0,0)"); edge.addColorStop(0.13, "rgba(0,0,0,1)");
  edge.addColorStop(0.87, "rgba(0,0,0,1)"); edge.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = edge; x.fillRect(0, 0, w, h);
  x.globalCompositeOperation = "source-over";
  return cv;
}

/* ======================= materials ======================= */

function windGLSL(amount) {
  return /* glsl */`
    vec4 wp = instanceMatrix * vec4(0.0,0.0,0.0,1.0);
    float ph = wp.x*0.35 + wp.z*0.35;
    float gust = 0.6 + 0.4*sin(uTime*0.35 + wp.x*0.02);
    float sway = (sin(uTime*1.5 + ph) + 0.4*sin(uTime*3.1 + ph*1.7)) * gust;
    float hgt = max(position.y, 0.0);
    transformed.x += sway * ${amount.toFixed(2)} * 0.13 * hgt;
    transformed.z += cos(uTime*1.2 + ph) * ${amount.toFixed(2)} * 0.09 * hgt;`;
}

function injectWind(mat, uniforms, amount) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh) => {
    if (prev) prev(sh);
    sh.uniforms.uTime = uniforms.uTime;
    sh.vertexShader = "uniform float uTime;\n" + sh.vertexShader;
    sh.vertexShader = sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n" + windGLSL(amount));
  };
}

function injectNight(mat, uniforms, strength) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh) => {
    if (prev) prev(sh);
    sh.uniforms.uCosmic = uniforms.uCosmic;
    sh.fragmentShader = "uniform float uCosmic;\n" + sh.fragmentShader;
    sh.fragmentShader = sh.fragmentShader.replace("#include <dithering_fragment>",
      `#include <dithering_fragment>\n gl_FragColor.rgb *= (1.0 - uCosmic*${strength.toFixed(2)});`);
  };
}

/** Flowers: vertex colours everywhere, instance colour only on petals (aTint), petals glow at dusk. */
function makeFlowerMaterial(uniforms) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime;
    sh.uniforms.uCosmic = uniforms.uCosmic;
    sh.vertexShader = "uniform float uTime;\nattribute float aTint;\nvarying float vTint;\n" + sh.vertexShader;
    sh.vertexShader = sh.vertexShader.replace("#include <color_vertex>", /* glsl */`
      vColor = vec3(1.0) * color;
      #ifdef USE_INSTANCING_COLOR
        vColor = mix(vColor, vColor * instanceColor.xyz, aTint);
      #endif
      vTint = aTint;`);
    sh.vertexShader = sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n" + windGLSL(0.9));
    sh.fragmentShader = "uniform float uCosmic;\nvarying float vTint;\n" + sh.fragmentShader;
    sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>",
      `#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor * vTint * (0.04 + uCosmic*0.55);`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <dithering_fragment>",
      `#include <dithering_fragment>\n gl_FragColor.rgb *= (1.0 - uCosmic*0.25*(1.0 - vTint));`);
  };
  return mat;
}

/* cheap smooth value noise for painterly ground */
function hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
