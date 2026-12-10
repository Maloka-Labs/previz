/* =========================================================
   VAN — GaiA, a psychedelic VW Type-2 split-screen combi.
   Faces +X; +Y up; +Z is her right-hand side. Her origin is
   the ground plane under the middle of the four tyres, so
   placing her at a ground point puts the tyres ON the ground.
   · rounded body (RoundedBoxGeometry, six painted faces)
   · lathe-turned tyres, whitewalls, body-colour rims, chrome caps
   · wheel arches, "GaiA" lettering, flowers, peace sign
   · windows with curtains that glow warm after dusk
   · headlights + additive beams, tail lights, contact shadow
   ========================================================= */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const RAINBOW = ["#ff4d6d", "#ff9e3d", "#f4d03f", "#4fd18b", "#3fa9ff", "#8a5cff"];
const CREAM = "#f6eedb";

// geometry constants (local units; world.js scales her)
export const VAN = {
  L: 9.2, W: 4.0, H: 4.15,          // body
  clear: 0.72,                       // body bottom above ground
  wheelR: 0.93, wheelX: 3.0, wheelZ: 1.96, squash: 0.03,
};

export function buildVan() {
  const van = new THREE.Group();
  const { L, W, H, clear, wheelR, wheelX, wheelZ, squash } = VAN;
  const materials = [];
  const track = (m) => { materials.push(m); return m; };

  /* ---------- painted body ---------- */
  const faces = {
    front: paintFront(512, 512), back: paintBack(512, 512),
    sideR: paintSide(1024, 512, false), sideL: paintSide(1024, 512, true),
  };
  const glow = {
    front: glowFront(256, 256), back: glowBack(256, 256),
    sideR: glowSide(512, 256, false), sideL: glowSide(512, 256, true),
  };
  const bodyMat = (paint, glowCv) => track(new THREE.MeshStandardMaterial({
    map: canvasTex(paint), emissiveMap: canvasTex(glowCv), emissive: 0xffffff, emissiveIntensity: 0,
    roughness: 0.34, metalness: 0.12,
  }));
  const roof = track(new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.4, metalness: 0.08 }));
  const floor = track(new THREE.MeshStandardMaterial({ color: 0x1b1418, roughness: 0.9 }));
  // BoxGeometry face order: +x,-x,+y,-y,+z,-z
  const mats = [bodyMat(faces.front, glow.front), bodyMat(faces.back, glow.back), roof, floor,
    bodyMat(faces.sideR, glow.sideR), bodyMat(faces.sideL, glow.sideL)];
  const body = new THREE.Mesh(new RoundedBoxGeometry(L, H, W, 5, 0.62), mats);
  body.position.y = clear + H / 2;
  body.castShadow = true; body.receiveShadow = true;
  van.add(body);
  van.userData.windowMats = [mats[0], mats[1], mats[4], mats[5]];

  // once the groovy font has loaded, repaint the lettering
  if (document.fonts && document.fonts.load) {
    document.fonts.load('400 120px "Shrikhand"').then(() => {
      paintSide(1024, 512, false, faces.sideR); paintSide(1024, 512, true, faces.sideL);
      mats[4].map.needsUpdate = true; mats[5].map.needsUpdate = true;
    }).catch(() => {});
  }

  /* ---------- chrome, glass, lights ---------- */
  const chrome = track(new THREE.MeshStandardMaterial({ color: 0xe8edf2, roughness: 0.16, metalness: 1 }));
  const frontX = L / 2;
  const bumper = (x) => {
    const b = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.42, W * 1.03, 2, 0.18), chrome);
    b.position.set(x, clear + 0.32, 0); b.castShadow = true; van.add(b);
  };
  bumper(frontX + 0.05); bumper(-frontX - 0.05);

  const headlights = [];
  const lensMat = track(new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffe2a0, emissiveIntensity: 1.2, roughness: 0.25 }));
  for (const sz of [-1, 1]) {
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), lensMat);
    lens.rotation.z = -Math.PI / 2; lens.scale.set(1, 0.45, 1);
    lens.position.set(frontX + 0.02, clear + 1.55, sz * 1.18);
    van.add(lens); headlights.push(lens);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.08, 10, 28), chrome);
    ring.position.copy(lens.position); ring.rotation.y = Math.PI / 2; van.add(ring);
  }
  const tailMat = track(new THREE.MeshStandardMaterial({ color: 0x8a0f18, emissive: 0xff2236, emissiveIntensity: 0.4, roughness: 0.3 }));
  for (const sz of [-1, 1]) {
    const tl = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.5, 0.3, 2, 0.05), tailMat);
    tl.position.set(-frontX - 0.02, clear + 1.55, sz * 1.62); van.add(tl);
  }
  for (const sz of [-1, 1]) {   // mirrors
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.7, 8), chrome);
    stalk.rotation.x = sz * 0.9; stalk.position.set(frontX - 0.5, clear + H * 0.66, sz * (W / 2 + 0.22)); van.add(stalk);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 18), chrome);
    glass.rotation.z = Math.PI / 2; glass.position.set(frontX - 0.55, clear + H * 0.66 + 0.24, sz * (W / 2 + 0.5)); van.add(glass);
  }

  /* ---------- wheels: tyre sits on its contact patch at y=0 ---------- */
  const rubber = track(new THREE.MeshStandardMaterial({ color: 0x17151a, roughness: 0.88 }));
  const whitewall = track(new THREE.MeshStandardMaterial({ color: 0xf2ede0, roughness: 0.55 }));
  const rim = track(new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.35, metalness: 0.2 }));
  const tyreGeo = tyreGeometry(wheelR);
  const wallGeo = new THREE.RingGeometry(wheelR * 0.66, wheelR * 0.84, 40);
  const rimGeo = new THREE.CylinderGeometry(wheelR * 0.62, wheelR * 0.62, 0.42, 32);
  const capGeo = new THREE.SphereGeometry(wheelR * 0.3, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  const wheels = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const pivot = new THREE.Group();                 // pivot at the axle
    pivot.position.set(sx * wheelX, wheelR - squash, sz * wheelZ);
    const spin = new THREE.Group();                  // spins about its local Z (the axle)
    const tyre = new THREE.Mesh(tyreGeo, rubber); tyre.castShadow = true;
    const r = new THREE.Mesh(rimGeo, rim); r.rotation.x = Math.PI / 2;
    const wall = new THREE.Mesh(wallGeo, whitewall); wall.position.z = sz * 0.315; if (sz < 0) wall.rotation.y = Math.PI;
    const cap = new THREE.Mesh(capGeo, chrome); cap.rotation.x = sz * Math.PI / 2; cap.position.z = sz * 0.22;
    spin.add(tyre, r, wall, cap);
    pivot.add(spin);
    van.add(pivot);
    wheels.push(spin);
  }

  /* ---------- surfboard on a roof rack ---------- */
  for (const sx of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, W * 0.78, 8), chrome);
    rail.rotation.x = Math.PI / 2; rail.position.set(sx * 2.1, clear + H + 0.12, 0); van.add(rail);
  }
  const board = new THREE.Mesh(boardGeometry(), track(new THREE.MeshStandardMaterial({ map: canvasTex(paintBoard(512, 64)), roughness: 0.3 })));
  board.position.set(-0.3, clear + H + 0.32, 0.25); board.rotation.y = 0.05; board.castShadow = true; van.add(board);

  /* ---------- headlight beams (dusk) ---------- */
  const beamMat = track(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uOpacity: { value: 0 } },
    vertexShader: `varying float vT; varying vec3 vN; varying vec3 vV;
      void main(){ vT = 1.0 - uv.y; vec4 mv = modelViewMatrix*vec4(position,1.0);
        vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform float uOpacity; varying float vT; varying vec3 vN; varying vec3 vV;
      void main(){ float edge = pow(abs(dot(vN, vV)), 2.4);
        float fall = pow(1.0 - vT, 2.6) * smoothstep(0.0, 0.12, vT);
        gl_FragColor = vec4(vec3(1.0,0.9,0.68) * edge * fall * uOpacity, 1.0); }`,
  }));
  const beams = [];
  for (const sz of [-1, 1]) {
    const geo = new THREE.ConeGeometry(2.6, 16, 24, 1, true);
    geo.translate(0, -8, 0);                     // apex at the lamp
    const beam = new THREE.Mesh(geo, beamMat);
    beam.rotation.z = Math.PI / 2 - 0.08;        // point forward (+X), dipped toward the lane
    beam.position.set(frontX + 0.1, clear + 1.55, sz * 1.18);
    beam.renderOrder = 3;
    van.add(beam); beams.push(beam);
  }

  /* ---------- soft contact shadow ---------- */
  const shadowMat = track(new THREE.MeshBasicMaterial({ map: canvasTex(contactShadow(256)), transparent: true, depthWrite: false, opacity: 0.62, color: 0x000000 }));
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(L + 2.4, W + 2.2), shadowMat);
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.07; shadow.renderOrder = 2;
  van.add(shadow);

  van.userData = { wheels, headlights, beams, beamMat, lensMat, tailMat, materials, windowMats: van.userData.windowMats, wheelR };
  return van;
}

/* ============ geometry helpers ============ */
function tyreGeometry(R) {
  // rounded-rectangle cross-section, turned on a lathe, axle along Z
  const w = 0.29, inner = R * 0.62;
  const prof = [
    [inner, -w], [R * 0.86, -w - 0.01], [R * 0.97, -w * 0.72], [R, -w * 0.3],
    [R, w * 0.3], [R * 0.97, w * 0.72], [R * 0.86, w + 0.01], [inner, w],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(prof, 48);
  g.rotateX(Math.PI / 2);
  return g;
}
function boardGeometry() {
  const g = new THREE.CapsuleGeometry(0.36, 5.2, 6, 16);
  g.rotateZ(Math.PI / 2); g.scale(1, 0.22, 1);
  return g;
}
function canvasTex(cv) {
  const t = new THREE.CanvasTexture(cv);
  t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function makeCanvas(w, h, reuse) {
  const c = reuse || document.createElement("canvas");
  c.width = w; c.height = h;
  return { c, x: c.getContext("2d") };
}

/* ============ paint ============ */
// side layout (fractions of the face): windows band, belt stripe, lower body, wheel arches
const SIDE = { winTop: 0.13, winBot: 0.43, belt: 0.5, archU: [0.174, 0.826], archR: 0.115 };

function lowerBody(x, w, h, top) {
  const g = x.createLinearGradient(0, top, 0, h);
  g.addColorStop(0, "#ff8a3d"); g.addColorStop(0.55, "#ff5a5f"); g.addColorStop(1, "#e8407e");
  x.fillStyle = g; x.fillRect(0, top, w, h - top);
}
function rainbowBand(x, w, y, bandH) {
  RAINBOW.forEach((c, i) => { x.fillStyle = c; x.fillRect(0, y + i * bandH, w, bandH); });
}
function daisy(x, cx, cy, r, petal, centre) {
  x.save(); x.translate(cx, cy);
  for (let i = 0; i < 8; i++) {
    x.rotate(Math.PI / 4);
    x.beginPath(); x.ellipse(r * 0.62, 0, r * 0.5, r * 0.22, 0, 0, Math.PI * 2);
    x.fillStyle = petal; x.fill();
  }
  x.beginPath(); x.arc(0, 0, r * 0.3, 0, Math.PI * 2); x.fillStyle = centre; x.fill();
  x.restore();
}
function peace(x, cx, cy, r, col) {
  x.strokeStyle = col; x.lineWidth = r * 0.17; x.lineCap = "round";
  x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.stroke();
  x.beginPath(); x.moveTo(cx, cy - r); x.lineTo(cx, cy + r);
  x.moveTo(cx, cy); x.lineTo(cx - r * 0.7, cy + r * 0.7);
  x.moveTo(cx, cy); x.lineTo(cx + r * 0.7, cy + r * 0.7); x.stroke();
}
function roundRect(x, rx, ry, rw, rh, r) {
  x.beginPath(); x.moveTo(rx + r, ry);
  x.arcTo(rx + rw, ry, rx + rw, ry + rh, r); x.arcTo(rx + rw, ry + rh, rx, ry + rh, r);
  x.arcTo(rx, ry + rh, rx, ry, r); x.arcTo(rx, ry, rx + rw, ry, r); x.closePath();
}
function glass(x, gx, gy, gw, gh, curtains) {
  const g = x.createLinearGradient(gx, gy, gx + gw * 0.6, gy + gh);
  g.addColorStop(0, "#9cc7e0"); g.addColorStop(0.45, "#4c6f88"); g.addColorStop(1, "#2a3c4f");
  roundRect(x, gx, gy, gw, gh, gh * 0.22); x.fillStyle = g; x.fill();
  if (curtains) {   // gathered paisley-pink curtains at each side
    x.save(); roundRect(x, gx, gy, gw, gh, gh * 0.22); x.clip();
    for (const side of [0, 1]) {
      const cw = gw * 0.2, cxp = side ? gx + gw - cw : gx;
      const cg = x.createLinearGradient(cxp, 0, cxp + cw, 0);
      cg.addColorStop(0, "#d94f8a"); cg.addColorStop(0.5, "#ff8fb8"); cg.addColorStop(1, "#d94f8a");
      x.fillStyle = cg; x.fillRect(cxp, gy, cw, gh);
      x.strokeStyle = "rgba(120,20,60,.35)"; x.lineWidth = 2;
      for (let k = 1; k < 4; k++) { x.beginPath(); x.moveTo(cxp + (cw * k) / 4, gy); x.lineTo(cxp + (cw * k) / 4, gy + gh); x.stroke(); }
    }
    x.restore();
  }
  // a streak of sky reflection
  x.save(); roundRect(x, gx, gy, gw, gh, gh * 0.22); x.clip();
  x.fillStyle = "rgba(255,255,255,.28)";
  x.beginPath(); x.moveTo(gx + gw * 0.15, gy); x.lineTo(gx + gw * 0.32, gy); x.lineTo(gx + gw * 0.12, gy + gh); x.lineTo(gx - gw * 0.05, gy + gh); x.fill();
  x.restore();
  roundRect(x, gx, gy, gw, gh, gh * 0.22); x.lineWidth = 6; x.strokeStyle = "#ece4cf"; x.stroke();
}
const SIDE_WINDOWS = [[0.07, 0.15], [0.25, 0.165], [0.44, 0.165], [0.63, 0.165], [0.82, 0.12]];

function paintSide(w, h, mirror, reuse) {
  const { c, x } = makeCanvas(w, h, reuse);
  x.save();
  if (mirror) { x.translate(w, 0); x.scale(-1, 1); }
  x.fillStyle = CREAM; x.fillRect(0, 0, w, h);
  lowerBody(x, w, h, h * SIDE.belt);
  rainbowBand(x, w, h * (SIDE.belt - 0.055), h * 0.011);
  SIDE_WINDOWS.forEach(([u, uw]) => glass(x, w * u, h * SIDE.winTop, w * uw, h * (SIDE.winBot - SIDE.winTop), true));
  // flower-power decoration on the lower body
  const flowers = [[0.31, 0.66, 0.07, "#fff6e0", "#ffcf3d"], [0.46, 0.83, 0.05, "#ffe14d", "#ff7a3c"], [0.62, 0.68, 0.06, "#7fd8ff", "#fff6e0"], [0.7, 0.86, 0.045, "#fff6e0", "#ff4d6d"]];
  flowers.forEach(([u, v, r, p, ce]) => daisy(x, w * u, h * v, h * r * 1.4, p, ce));
  peace(x, w * 0.91, h * 0.62, h * 0.075, CREAM);
  // wheel arches — painted openings around the tyres
  for (const u of SIDE.archU) {
    const cx = w * u;   // drawn in +Z layout; the mirror transform flips it for the -Z face
    x.fillStyle = "#1a1316";
    x.beginPath(); x.ellipse(cx, h * 1.0, w * SIDE.archR, h * 0.29, 0, Math.PI, 0); x.fill();
    x.strokeStyle = "rgba(255,255,255,.35)"; x.lineWidth = 3;
    x.beginPath(); x.ellipse(cx, h * 1.0, w * SIDE.archR + 2, h * 0.29 + 2, 0, Math.PI, 0); x.stroke();
  }
  x.restore();
  // lettering is drawn un-mirrored so it reads correctly on both sides
  const name = "GaiA";
  x.font = `400 ${Math.round(h * 0.2)}px Shrikhand, "Rozha One", Georgia, serif`;
  x.textAlign = "center"; x.textBaseline = "middle";
  const tx = w * 0.5, ty = h * 0.7;
  x.lineJoin = "round"; x.lineWidth = h * 0.028; x.strokeStyle = "#3a1630"; x.strokeText(name, tx, ty);
  const tg = x.createLinearGradient(tx - w * 0.15, 0, tx + w * 0.15, 0);
  RAINBOW.forEach((col, i) => tg.addColorStop(i / (RAINBOW.length - 1), col));
  x.fillStyle = "#fff6e0"; x.fillText(name, tx + 3, ty + 3);
  x.fillStyle = tg; x.fillText(name, tx, ty);
  x.font = `700 ${Math.round(h * 0.036)}px "Space Mono", ui-monospace, monospace`;
  x.fillStyle = "#3a1630"; x.fillText("MAGICAL · MYSTERY · TOUR", tx, ty + h * 0.14);
  return c;
}
function paintFront(w, h) {
  const { c, x } = makeCanvas(w, h);
  x.fillStyle = CREAM; x.fillRect(0, 0, w, h);
  lowerBody(x, w, h, h * 0.5);
  // the iconic V: cream swoops down into the coloured lower half
  x.fillStyle = CREAM;
  x.beginPath(); x.moveTo(0, h * 0.5); x.lineTo(w * 0.5, h * 0.78); x.lineTo(w, h * 0.5); x.lineTo(w, h * 0.42); x.lineTo(0, h * 0.42); x.closePath(); x.fill();
  x.strokeStyle = "#e8dcc0"; x.lineWidth = 5;
  x.beginPath(); x.moveTo(0, h * 0.5); x.lineTo(w * 0.5, h * 0.78); x.lineTo(w, h * 0.5); x.stroke();
  // split windscreen
  glass(x, w * 0.08, h * 0.1, w * 0.395, h * 0.25, false);
  glass(x, w * 0.525, h * 0.1, w * 0.395, h * 0.25, false);
  // the roundel
  const cx = w * 0.5, cy = h * 0.56, r = h * 0.11;
  x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fillStyle = "#fbf6ea"; x.fill();
  x.lineWidth = h * 0.016; x.strokeStyle = "#c9c2b2"; x.stroke();
  x.strokeStyle = "#2a2340"; x.lineWidth = h * 0.017; x.lineJoin = "round";
  x.beginPath(); x.moveTo(cx - r * 0.55, cy - r * 0.55); x.lineTo(cx, cy + r * 0.12); x.lineTo(cx + r * 0.55, cy - r * 0.55); x.stroke();
  x.beginPath(); x.moveTo(cx - r * 0.7, cy - r * 0.05); x.lineTo(cx - r * 0.35, cy + r * 0.62); x.lineTo(cx, cy + r * 0.18);
  x.lineTo(cx + r * 0.35, cy + r * 0.62); x.lineTo(cx + r * 0.7, cy - r * 0.05); x.stroke();
  daisy(x, w * 0.16, h * 0.82, h * 0.06, "#fff6e0", "#ffcf3d");
  daisy(x, w * 0.84, h * 0.82, h * 0.06, "#fff6e0", "#ff4d6d");
  return c;
}
function paintBack(w, h) {
  const { c, x } = makeCanvas(w, h);
  x.fillStyle = CREAM; x.fillRect(0, 0, w, h);
  lowerBody(x, w, h, h * 0.5);
  rainbowBand(x, w, h * 0.445, h * 0.011);
  glass(x, w * 0.24, h * 0.12, w * 0.52, h * 0.22, true);
  x.strokeStyle = "rgba(60,20,40,.55)"; x.lineWidth = 5;
  for (let i = 0; i < 7; i++) { x.beginPath(); x.moveTo(w * 0.3, h * 0.7 + i * 11); x.lineTo(w * 0.7, h * 0.7 + i * 11); x.stroke(); }
  peace(x, w * 0.5, h * 0.58, h * 0.06, CREAM);
  return c;
}
function paintBoard(w, h) {
  const { c, x } = makeCanvas(w, h);
  RAINBOW.forEach((col, i) => { x.fillStyle = col; x.fillRect(0, (i * h) / RAINBOW.length, w, h / RAINBOW.length + 1); });
  x.fillStyle = "rgba(255,255,255,.6)"; x.fillRect(0, h * 0.47, w, h * 0.06);
  return c;
}
/* emissive masks: windows glow warm amber at night, everything else dark */
function glowWindows(x, rects) {
  x.fillStyle = "#000"; x.fillRect(0, 0, x.canvas.width, x.canvas.height);
  for (const [gx, gy, gw, gh] of rects) {
    const g = x.createRadialGradient(gx + gw / 2, gy + gh * 0.6, 2, gx + gw / 2, gy + gh * 0.6, gw * 0.7);
    g.addColorStop(0, "#ffd9a0"); g.addColorStop(1, "#ff9a3c");
    roundRect(x, gx, gy, gw, gh, gh * 0.22); x.fillStyle = g; x.fill();
  }
}
function glowSide(w, h, mirror) {
  const { c, x } = makeCanvas(w, h);
  x.save(); if (mirror) { x.translate(w, 0); x.scale(-1, 1); }
  glowWindows(x, SIDE_WINDOWS.map(([u, uw]) => [w * u, h * SIDE.winTop, w * uw, h * (SIDE.winBot - SIDE.winTop)]));
  x.restore();
  return c;
}
function glowFront(w, h) {
  const { c, x } = makeCanvas(w, h);
  glowWindows(x, [[w * 0.08, h * 0.1, w * 0.395, h * 0.25], [w * 0.525, h * 0.1, w * 0.395, h * 0.25]]);
  x.globalCompositeOperation = "multiply"; x.fillStyle = "rgb(110,110,110)"; x.fillRect(0, 0, w, h);
  return c;
}
function glowBack(w, h) {
  const { c, x } = makeCanvas(w, h);
  glowWindows(x, [[w * 0.24, h * 0.12, w * 0.52, h * 0.22]]);
  return c;
}
function contactShadow(s) {
  const { c, x } = makeCanvas(s, s);
  const g = x.createRadialGradient(s / 2, s / 2, s * 0.08, s / 2, s / 2, s * 0.5);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.55, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, s, s);
  return c;
}
