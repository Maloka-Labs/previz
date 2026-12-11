/* =========================================================
   DIAMOND DOME — the Wylde Ecosystem Diamond Dome, rebuilt
   at full scale for the meadow. 108 identical crown-cut
   octagonal diamonds (gold crowns, clear-coated, with a little
   iridescent fire), rainbow squares filling between them, four
   teal glass windows, a plum frame and an amber ground ring.
   The 28 diamonds cut so far (rings A, B and C1–C12) kindle
   gold at dusk; the empty places stay dark.
   Same userData contract as dome.js (shell, winMat, frameMat,
   lamp, gems, radius) plus envMats + update(cosmic, dusk).
   ========================================================= */
import * as THREE from "three";
import { DOME } from "./config.js";
import { DIAMOND_DOME as D } from "./diamond-dome-data.js";

const SRC_R = 5;                                   // the layout was drawn at radius 5

export function buildDiamondDome() {
  const R = DOME.radius, S = R / SRC_R;
  const group = new THREE.Group();
  const V = (arr, k) => new THREE.Vector3(arr[k], arr[k + 1], arr[k + 2]);
  const srgb = (hex) => new THREE.Color(hex);
  const hsl = (h, s, l) => new THREE.Color().setHSL(h, s, l, THREE.SRGBColorSpace);

  // outward-facing triangle, scaled to the meadow
  const _a = new THREE.Vector3(), _b = new THREE.Vector3();
  function tri(P, Ccol, p1, p2, p3, col, outward) {
    const n = _a.subVectors(p2, p1).cross(_b.subVectors(p3, p1));
    if (n.dot(outward) < 0) { const t = p2; p2 = p3; p3 = t; }
    for (const p of [p1, p2, p3]) { P.push(p.x * S, p.y * S, p.z * S); Ccol.push(col.r, col.g, col.b); }
  }

  /* ---------- which diamonds are cut: ring codes as in the study sketch ---------- */
  const RINGS = "ABCDEF", byRing = [[], [], [], [], [], []];
  D.octs.forEach((o, idx) => {
    let ring;
    if (idx < 36) { const i = idx % 6, j = Math.floor(idx / 6), d = Math.max(Math.abs(i - 2.5), Math.abs(j - 2.5)); ring = d < 1 ? 0 : d < 2 ? 1 : 2; }
    else ring = 5 - Math.floor(((idx - 36) % 18) / 6);
    byRing[ring].push({ idx, c: V(o, 0) });
  });
  const code = [];
  byRing.forEach((list, ring) => {
    list.sort((p, q) => ((Math.atan2(p.c.x, p.c.z) + 2 * Math.PI) % (2 * Math.PI)) - ((Math.atan2(q.c.x, q.c.z) + 2 * Math.PI) % (2 * Math.PI)));
    list.forEach((e, k) => { code[e.idx] = { ring: RINGS[ring], n: k + 1 }; });
  });
  const isCut = (idx) => { const c = code[idx]; return c.ring === "A" || c.ring === "B" || (c.ring === "C" && c.n <= 12); };

  /* ---------- diamonds: crown cut, eight bezel facets round a raised table ---------- */
  const a = D.a, rv = a / Math.cos(Math.PI / 8), crownH = 0.24 * a;
  const T = srgb("#f6e2b0"), FA = srgb("#e2be7c"), FB = srgb("#c08f45");   // the sketch's amber, a shade deeper for full sun
  const cut = { P: [], C: [], ids: [] }, open = { P: [], C: [], ids: [] };
  const centres = [];
  D.octs.forEach((o, idx) => {
    const C = V(o, 0), e1 = V(o, 3), e2 = V(o, 6), nrm = C.clone().normalize();
    const outer = [];
    for (let k = 0; k < 8; k++) { const th = Math.PI / 8 + k * Math.PI / 4; outer.push(C.clone().addScaledVector(e1, Math.cos(th) * rv).addScaledVector(e2, Math.sin(th) * rv)); }
    const table = outer.map((p) => C.clone().add(p.clone().sub(C).multiplyScalar(0.5)).addScaledVector(nrm, crownH));
    const dst = isCut(idx) ? cut : open;
    dst.ids.push(idx); centres[idx] = C.clone().addScaledVector(nrm, crownH).multiplyScalar(S);
    for (let m = 0; m < 8; m++) {
      const n2 = (m + 1) % 8, col = m % 2 ? FA : FB;
      tri(dst.P, dst.C, outer[m], outer[n2], table[n2], col, nrm);
      tri(dst.P, dst.C, outer[m], table[n2], table[m], col, nrm);
    }
    for (let q = 1; q < 7; q++) tri(dst.P, dst.C, table[0], table[q], table[q + 1], T, nrm);
  });

  /* ---------- squares (hue turns once round the dome, paler to the crown), corner triangles, windows ---------- */
  const sq = { P: [], C: [] }, win = { P: [], C: [] };
  function quad(s, dst, col) {
    const C = V(s, 0), e1 = V(s, 3), e2 = V(s, 6), h = s[9], n = C.clone().normalize();
    const p = [C.clone().addScaledVector(e1, h), C.clone().addScaledVector(e2, h), C.clone().addScaledVector(e1, -h), C.clone().addScaledVector(e2, -h)];
    tri(dst.P, dst.C, p[0], p[1], p[2], col, n); tri(dst.P, dst.C, p[0], p[2], p[3], col, n);
  }
  for (const s of D.squares) {
    const c = V(s, 0), h = (Math.atan2(c.z, c.x) / (2 * Math.PI) + 1) % 1, lat = Math.max(0, c.y / SRC_R);
    quad(s, sq, hsl(h, 0.85 - 0.4 * lat, 0.56 + 0.14 * lat));
  }
  const TRI = srgb("#f2c06a");
  for (const t of D.tris) {
    const p = t.map((q) => new THREE.Vector3(q[0], q[1], q[2]));
    tri(sq.P, sq.C, p[0], p[1], p[2], TRI, p[0].clone().add(p[1]).add(p[2]).normalize());
  }
  const GLASS = srgb("#9fe3f2");
  for (const w of D.windows) quad(w, win, GLASS);

  const geo = ({ P, C }) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
    g.computeVertexNormals();
    return g;
  };

  // gold crowns: clear-coated, a touch metallic, with thin-film fire as the dome turns
  const diamondMat = (glow) => new THREE.MeshPhysicalMaterial({
    vertexColors: true, flatShading: true, side: THREE.DoubleSide,
    metalness: 0.62, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.12,
    iridescence: 0.35, iridescenceIOR: 1.45, iridescenceThicknessRange: [180, 560],
    envMapIntensity: 0.55, emissive: new THREE.Color(glow), emissiveIntensity: 0,
  });
  const cutMat = diamondMat(0xffc76a), openMat = diamondMat(0xffd9a0);
  const cutMesh = new THREE.Mesh(geo(cut), cutMat), openMesh = new THREE.Mesh(geo(open), openMat);
  const sqMat = new THREE.MeshPhysicalMaterial({
    vertexColors: true, flatShading: true, side: THREE.DoubleSide,
    roughness: 0.55, metalness: 0.0, clearcoat: 0.25, clearcoatRoughness: 0.3, envMapIntensity: 0.18,
  });
  const sqMesh = new THREE.Mesh(geo(sq), sqMat);
  const winMat = new THREE.MeshPhysicalMaterial({
    color: GLASS, transparent: true, opacity: 0.62, roughness: 0.04, metalness: 0, side: THREE.DoubleSide,
    emissive: new THREE.Color(0x1a5e6e), emissiveIntensity: 0.55, envMapIntensity: 1.2,
  });
  const winMesh = new THREE.Mesh(geo(win), winMat);
  winMesh.renderOrder = 2;
  for (const m of [cutMesh, openMesh, sqMesh]) { m.castShadow = true; m.receiveShadow = true; }

  // the plum frame that shows as fine lines between the stones, and the amber ring it stands on
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x4a2045, roughness: 0.7, metalness: 0.05, side: THREE.DoubleSide });
  const frame = new THREE.Mesh(new THREE.SphereGeometry(R * 0.985, 96, 48, 0, Math.PI * 2, 0, Math.PI / 2), frameMat);
  frame.castShadow = true; frame.receiveShadow = true;
  const ringMat = new THREE.MeshStandardMaterial({ color: 0xb07e3b, roughness: 0.32, metalness: 0.55 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.09 * S, 14, 160), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.castShadow = true;
  group.add(frame, sqMesh, cutMesh, openMesh, winMesh, ring);

  // a lamp inside spills warm light onto the meadow after dusk
  const lamp = new THREE.PointLight(0xffa860, 0, 70, 2);
  lamp.position.set(0, R * 0.32, 0);
  group.add(lamp);

  /* ---------- picking & highlighting (for the explore mode) ---------- */
  const VPD = 22 * 3;                                         // vertices per diamond: 16 bezel + 6 table triangles
  const idOf = (idx) => code[idx].ring + code[idx].n;
  const where = {};                                           // id → { mesh, k, idx }
  cut.ids.forEach((idx, k) => { where[idOf(idx)] = { mesh: cutMesh, k, idx }; });
  open.ids.forEach((idx, k) => { where[idOf(idx)] = { mesh: openMesh, k, idx }; });
  const baseCol = new Map([[cutMesh, cutMesh.geometry.getAttribute("color").array.slice()], [openMesh, openMesh.geometry.getAttribute("color").array.slice()]]);
  const occluders = [cutMesh, openMesh, sqMesh, winMesh, frame];
  let lit = [];
  function paint(id, on) {
    const w = where[id]; if (!w) return;
    const attr = w.mesh.geometry.getAttribute("color"), base = baseCol.get(w.mesh);
    for (let v = w.k * VPD; v < (w.k + 1) * VPD; v++) {
      const r = base[v * 3], g = base[v * 3 + 1], b = base[v * 3 + 2];
      if (on) attr.setXYZ(v, Math.min(1.4, r * 1.25 + 0.1), Math.min(1.4, g * 1.2 + 0.07), b * 0.95);
      else attr.setXYZ(v, r, g, b);
    }
    attr.needsUpdate = true;
  }
  /** first thing the ray meets; a diamond → { id, ring, n, of, cut } */
  function pick(raycaster) {
    const hit = raycaster.intersectObjects(occluders, false)[0];
    if (!hit || (hit.object !== cutMesh && hit.object !== openMesh)) return null;
    const list = hit.object === cutMesh ? cut.ids : open.ids;
    const idx = list[Math.floor(hit.faceIndex / 22)];
    const c = code[idx], of = byRing["ABCDEF".indexOf(c.ring)].length;
    return { id: idOf(idx), ring: c.ring, n: c.n, of, cut: hit.object === cutMesh };
  }
  /** light these ids (hover + selection); everything else back to its own colour */
  function highlight(ids) {
    const next = ids.filter(Boolean);
    for (const id of lit) if (!next.includes(id)) paint(id, false);
    for (const id of next) if (!lit.includes(id)) paint(id, true);
    lit = next;
  }
  /** centre of a diamond in world space */
  function centreOf(id, out = new THREE.Vector3()) {
    const w = where[id]; if (!w) return null;
    return out.copy(centres[w.idx]).applyMatrix4(group.matrixWorld);
  }
  let exploring = 0;

  const envMats = [cutMat, openMat, sqMat, winMat, ringMat];
  const baseEnv = envMats.map((m) => m.envMapIntensity ?? 1);
  function update(cosmic, dusk) {
    cutMat.emissiveIntensity = 0.03 + dusk * 1.0 + exploring * 0.28;   // the stones we've cut kindle at dusk…
    openMat.emissiveIntensity = dusk * 0.05;           // …the empty places stay quiet
    winMat.emissiveIntensity = 0.55 + dusk * 1.8;
    lamp.intensity = 700 * dusk;
    envMats.forEach((m, i) => { m.envMapIntensity = baseEnv[i] * (1 - 0.75 * cosmic); });
  }

  group.userData = {
    shell: cutMesh, winMat, frameMat: ringMat, lamp, gems: [], radius: R, envMats, update,
    pick, highlight, centreOf, setExplore(on) { exploring = on ? 1 : 0; },
  };
  return group;
}
