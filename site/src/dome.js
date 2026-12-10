/* =========================================================
   DOME — a Drop City geodesic dome. Car-roof panels (glossy,
   clear-coated, sun-faded), a real strut-and-hub frame, glass
   windows that glow like a lantern after dusk, and (optionally)
   one interactive gem per FACET.
   ========================================================= */
import * as THREE from "three";
import { DROPCITY, DOME, FACETS } from "./config.js";

export function buildDome(THREE_, palette, { gems: withGems = true, lantern = false } = {}) {
  const group = new THREE.Group();
  const R = DOME.radius;

  const base = new THREE.IcosahedronGeometry(R, DOME.detail);   // already non-indexed
  const pos = base.getAttribute("position");
  const triCount = pos.count / 3;

  const keepPos = [], keepCol = [], winPos = [];
  const edgeMap = new Map(), hubMap = new Map();
  const key = (x, y, z) => `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`;
  const c = new THREE.Color(), a = new THREE.Vector3(), m = new THREE.Vector3();
  const INSET = 0.94;                                   // panels sit inside the frame, seams hidden by struts
  for (let t = 0; t < triCount; t++) {
    const i = t * 9;
    const cyAvg = (pos.array[i + 1] + pos.array[i + 4] + pos.array[i + 7]) / 3;
    if (cyAvg < -R * 0.08) continue;
    const rnd = fract(Math.sin(t * 127.1) * 43758.5453);
    const isWindow = rnd > 0.82 && cyAvg > -R * 0.02;
    const target = isWindow ? winPos : keepPos;
    m.set((pos.array[i] + pos.array[i + 3] + pos.array[i + 6]) / 3, cyAvg, (pos.array[i + 2] + pos.array[i + 5] + pos.array[i + 8]) / 3);
    const verts = [];
    for (let k = 0; k < 3; k++) {
      a.fromArray(pos.array, i + k * 3);
      verts.push(a.clone());
      const v = a.clone().sub(m).multiplyScalar(INSET).add(m);
      target.push(v.x, v.y, v.z);
    }
    // frame: every edge and every vertex of the kept shell, once
    for (let k = 0; k < 3; k++) {
      const p = verts[k], q = verts[(k + 1) % 3];
      const kp = key(p.x, p.y, p.z), kq = key(q.x, q.y, q.z);
      const ek = kp < kq ? kp + "|" + kq : kq + "|" + kp;
      if (!edgeMap.has(ek)) edgeMap.set(ek, [p, q]);
      if (!hubMap.has(kp)) hubMap.set(kp, p);
    }
    if (!isWindow) {
      c.setHex(DROPCITY[(t * 7) % DROPCITY.length]);
      const v = 0.85 + rnd * 0.3;
      for (let k = 0; k < 3; k++) {
        const w = v * (0.9 + 0.2 * fract(Math.sin((t * 3 + k) * 91.7) * 4375.85));  // a little sun-fade across each panel
        keepCol.push(c.r * w, c.g * w, c.b * w);
      }
    }
  }

  const shellGeo = new THREE.BufferGeometry();
  shellGeo.setAttribute("position", new THREE.Float32BufferAttribute(keepPos, 3));
  shellGeo.setAttribute("color", new THREE.Float32BufferAttribute(keepCol, 3));
  shellGeo.computeVertexNormals();
  const shell = new THREE.Mesh(shellGeo, new THREE.MeshPhysicalMaterial({
    vertexColors: true, flatShading: true, roughness: 0.5, metalness: 0.08, side: THREE.DoubleSide,
    clearcoat: 0.85, clearcoatRoughness: 0.2, envMapIntensity: 0.32,
  }));
  shell.castShadow = true; shell.receiveShadow = true;
  group.add(shell);

  const winGeo = new THREE.BufferGeometry();
  winGeo.setAttribute("position", new THREE.Float32BufferAttribute(winPos, 3));
  winGeo.computeVertexNormals();
  const winMat = new THREE.MeshStandardMaterial({
    color: 0x0a0820, emissive: new THREE.Color(lantern ? 0xffa04a : palette.violet), emissiveIntensity: 0.25,
    roughness: 0.08, metalness: 0.0, transparent: true, opacity: 0.55, side: THREE.DoubleSide,
  });
  group.add(new THREE.Mesh(winGeo, winMat));

  // the frame: brass-cream tubes on every edge, a hub at every joint
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xf0dcb2, roughness: 0.34, metalness: 0.35, envMapIntensity: 0.9 });
  const strutGeo = new THREE.CylinderGeometry(0.13, 0.13, 1, 6, 1, true);
  const struts = new THREE.InstancedMesh(strutGeo, frameMat, edgeMap.size);
  const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), M = new THREE.Matrix4();
  let n = 0;
  for (const [p0, p1] of edgeMap.values()) {
    dir.subVectors(p1, p0); const len = dir.length(); dir.divideScalar(len);
    q.setFromUnitVectors(up, dir);
    m.addVectors(p0, p1).multiplyScalar(0.5).multiplyScalar(1.004);
    M.compose(m, q, s.set(1, len, 1)); struts.setMatrixAt(n++, M);
  }
  struts.castShadow = true;
  group.add(struts);
  const hubs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.27, 1), frameMat, hubMap.size);
  n = 0;
  for (const p of hubMap.values()) { M.compose(a.copy(p).multiplyScalar(1.004), q.identity(), s.set(1, 1, 1)); hubs.setMatrixAt(n++, M); }
  group.add(hubs);

  // a lamp inside: lights the inner panels you see through the windows, spills warm onto the meadow at night
  let lamp = null;
  if (lantern) {
    lamp = new THREE.PointLight(0xffa860, 0, 70, 2);
    lamp.position.set(0, R * 0.32, 0);
    group.add(lamp);
  }

  const gems = [];
  if (withGems) {
    const n = FACETS.length, golden = Math.PI * (3 - Math.sqrt(5));
    const gemGeo = new THREE.OctahedronGeometry(1, 0);
    for (let i = 0; i < n; i++) {
      const f = FACETS[i];
      const y = 0.26 + 0.56 * (n === 1 ? 0.5 : i / (n - 1));
      const az = i * golden, r = Math.sqrt(Math.max(0, 1 - y * y));
      const dir = new THREE.Vector3(Math.cos(az) * r, y, Math.sin(az) * r).normalize();
      const col = new THREE.Color(f.color);
      const gem = new THREE.Mesh(gemGeo, new THREE.MeshStandardMaterial({
        color: col, emissive: col, emissiveIntensity: 0.18, roughness: 0.18, metalness: 0.35, flatShading: true,
      }));
      gem.scale.setScalar(2.0);
      gem.position.copy(dir).multiplyScalar(R * 1.03);
      gem.lookAt(dir.clone().multiplyScalar(R * 2));
      gem.userData = { index: i, facet: f, dir, baseEmissive: 0.18, target: 0.18, spin: 0.2 + Math.random() * 0.3 };
      group.add(gem); gems.push(gem);
    }
  }

  group.userData = { shell, winMat, struts, hubs, frameMat, lamp, gems, radius: R };
  return group;
}

/* A soft golden-hour sky, prefiltered for reflections on the dome's clear-coat. */
export function skyReflections(renderer) {
  const pm = new THREE.PMREMGenerator(renderer);
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vP; void main(){
      vec3 d = normalize(vP); float h = d.y;
      vec3 sky = mix(vec3(1.05, 0.74, 0.5), vec3(0.32, 0.52, 0.95), smoothstep(0.0, 0.55, h));
      sky += vec3(1.4, 1.0, 0.6) * pow(max(dot(d, normalize(vec3(0.29, 0.33, 0.94))), 0.0), 24.0);
      vec3 gnd = mix(vec3(0.22, 0.3, 0.12), vec3(0.12, 0.18, 0.07), smoothstep(0.0, -0.5, h));
      gl_FragColor = vec4(h > 0.0 ? sky : gnd, 1.0); }`,
  })));
  const rt = pm.fromScene(s, 0.02);
  pm.dispose();
  return rt.texture;
}
function fract(x) { return x - Math.floor(x); }
