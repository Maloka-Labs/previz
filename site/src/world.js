/* =========================================================
   WORLD — the Three.js stage.
   Meadow + dome + pollen + sky + (optional) footer particles,
   a scroll-scrubbed camera, bloom + velocity chromatic
   aberration + a gentle grade. A mobile quality tier keeps
   phone GPUs comfortable.
   v2.5 opts: withVan (GaiA on her lane), golden (golden-hour
   light), rainbow, portal (Telegram), cameraPath, bands.
   ========================================================= */
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { RGBShiftShader } from "three/addons/shaders/RGBShiftShader.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

import { PALETTE, FACETS } from "./config.js";
import { SKY, POLLEN } from "./shaders.js";
import { makeTerrain } from "./terrain.js";
import { buildDome, skyReflections } from "./dome.js";
import { buildDiamondDome } from "./diamond-dome.js";
import { buildMeadow } from "./meadow.js";
import { buildParticles } from "./particles.js";
import { buildVan, VAN } from "./van.js";
import { buildButterflies, buildFireflies, buildDust } from "./life.js";

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ARRIVE_SECS = 6.6;
const _look = new THREE.Vector3();   // GaiA's entrance, left of frame to her spot by the dome
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);

export function createWorld(container, opts = {}) {
  const onFacet = opts.onFacet || (() => {});
  const golden = !!opts.golden;

  /* ---------- quality tier ---------- */
  const ua = navigator.userAgent || "";
  const iOS = /iP(hone|od|ad)/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const coarse = !!(window.matchMedia && matchMedia("(pointer: coarse)").matches);
  const small = Math.min(innerWidth, innerHeight) < 820;
  const MOBILE = iOS || /Android/i.test(ua) || (coarse && small);
  const Q = Object.assign(
    MOBILE
      ? { pix: 1.5, aa: false, shadows: false, grass: 5000, flowers: 900, sunflowers: 40, pollen: 650, shadowMap: 1024, butterflies: 26, fireflies: 160 }
      : { pix: 2, aa: true, shadows: true, grass: 18000, flowers: 2800, sunflowers: 90, pollen: 1500, shadowMap: 2048, butterflies: 70, fireflies: 420 },
    opts.quality || {}
  );

  const renderer = new THREE.WebGLRenderer({ antialias: Q.aa, powerPreference: "high-performance" });
  renderer.setSize(innerWidth, innerHeight);
  const PIX = Math.min(devicePixelRatio || 1, Q.pix);
  renderer.setPixelRatio(PIX);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = Q.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.localClippingEnabled = true;
  container.appendChild(renderer.domElement);
  renderer.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); (opts.onLost || (() => {}))(); }, false);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.1, 3000);
  camera.position.set(0, 9, 96);
  const uniforms = { uTime: { value: 0 }, uCosmic: { value: 0 }, uReveal: { value: 0 } };
  const _m = new THREE.Matrix4(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();   // placeVan scratch

  /* ---------- sun: golden hour sits low behind the hero camera's left shoulder ---------- */
  const sunDir = golden ? new THREE.Vector3(0.29, 0.33, 0.94).normalize() : new THREE.Vector3(-0.55, 0.42, -0.72).normalize();

  const sky = new THREE.Mesh(new THREE.SphereGeometry(1400, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTime: uniforms.uTime, uCosmic: uniforms.uCosmic, uSun: { value: sunDir.clone() }, uGolden: { value: golden ? 1 : 0 } },
    vertexShader: SKY.vertex, fragmentShader: SKY.fragment,
  }));
  scene.add(sky);
  const fogDay = golden ? new THREE.Color(0.95, 0.79, 0.68) : new THREE.Color(0.74, 0.84, 0.98);
  const fogNight = new THREE.Color(0.04, 0.02, 0.09);
  scene.fog = new THREE.FogExp2(fogDay.clone(), golden ? 0.0029 : 0.0034);

  const dir = new THREE.DirectionalLight(golden ? 0xffd39e : 0xfff0d2, golden ? 3.0 : 2.4);
  dir.castShadow = Q.shadows;
  dir.shadow.mapSize.set(Q.shadowMap, Q.shadowMap);
  dir.shadow.bias = -0.0004; dir.shadow.normalBias = 0.04;
  const sc = dir.shadow.camera; sc.near = 10; sc.far = 420; sc.left = -64; sc.right = 64; sc.top = 64; sc.bottom = -64;
  scene.add(dir, dir.target);
  const hemi = new THREE.HemisphereLight(golden ? 0xe2eaff : 0xbfe3ff, golden ? 0x7f9048 : 0x46662c, golden ? 0.9 : 0.7);
  scene.add(hemi);
  const amb = new THREE.AmbientLight(golden ? 0x4a4236 : 0x2a2546, 0.22);
  scene.add(amb);
  const dirDay = dir.color.clone(), dirNight = new THREE.Color(0.62, 0.6, 0.95);       // moonlight
  // after dusk the meadow is lit by the nebula: violet sky-fill instead of daylight blue
  const hemiDay = hemi.color.clone(), hemiNight = new THREE.Color(0.62, 0.48, 0.95);
  const hemiGroundDay = hemi.groundColor.clone(), hemiGroundNight = new THREE.Color(0.22, 0.16, 0.3);
  const ambDay = amb.color.clone(), ambNight = new THREE.Color(0.3, 0.22, 0.45);

  /* ---------- terrain, lane, meadow ---------- */
  const terrain = makeTerrain({ road: !!opts.withVan });
  const road = terrain.road;
  const portalU = road ? road.uAt(119, 6.1) : 1;
  const sunYaw = Math.atan2(sunDir.z, -sunDir.x);
  // keep tall flowers out of the camera's face along its path
  const clearings = (opts.cameraPath?.pos || []).map(([x, , z]) => ({ x, z }));
  const meadow = buildMeadow(THREE, uniforms, Q, terrain, { laneEndU: portalU, sunYaw, clearings });
  scene.add(meadow.group);

  const dome = opts.domeStyle === "diamond"
    ? buildDiamondDome()                                            // the Wylde Ecosystem Diamond Dome
    : buildDome(THREE, PALETTE, { gems: !opts.withVan, lantern: !!opts.golden });
  {
    const env = skyReflections(renderer);
    for (const m of dome.userData.envMats || [dome.userData.shell.material, dome.userData.frameMat]) m.envMap = env;
  }
  scene.add(dome);
  const gems = dome.userData.gems;

  const pollen = buildPollen(uniforms, PIX, Q.pollen);
  scene.add(pollen);

  let particles = null;
  if (opts.particles !== false) {
    particles = buildParticles(THREE, uniforms);
    particles.points.scale.setScalar(12); particles.points.position.set(0, 18, 30);
    particles.points.material.uniforms.uPix.value = PIX;
    scene.add(particles.points);
  }

  /* ---------- GaiA ---------- */
  let van = null, vanState = null;
  const VAN_SCALE = 1.22;
  if (opts.withVan && road) {
    van = buildVan();
    van.scale.setScalar(VAN_SCALE);
    scene.add(van);
    const uPark = road.uAt(22, 18.3);
    const vanLenU = (VAN.L * VAN_SCALE) / road.length;
    // she starts out of shot on the western lane and drives in once the page is up (api.arrive)
    const uStart = road.uAt(-22.5, 55);
    vanState = { uStart, uPark, uExit: portalU + vanLenU * 1.15, u: uStart, spin: 0, plane: new THREE.Plane(),
                 arriveAt: -1, arrival: 0 };
    for (const m of van.userData.materials) m.clippingPlanes = [vanState.plane];
    placeVan(uStart);
  }

  /* ---------- rainbow, opposite the sun ---------- */
  let rainbow = null;
  if (opts.rainbow) {
    rainbow = buildRainbow();
    const anti = new THREE.Vector3(-sunDir.x, 0, -sunDir.z).normalize();
    rainbow.position.copy(anti).multiplyScalar(420).setY(-150);
    rainbow.rotation.y = Math.atan2(-anti.x, -anti.z);
    scene.add(rainbow);
  }

  /* ---------- Telegram portal, standing on the lane ---------- */
  let portal = null, portalInfo = null;
  if (opts.portal && road) {
    portal = buildPortal(uniforms);
    const { pos, tan } = road.at(portalU);
    const facing = tan.clone().negate();                       // the disc faces the oncoming van
    portal.rotation.y = Math.atan2(facing.x, facing.z);
    portalInfo = { base: new THREE.Vector3(pos.x, terrain.height(pos.x, pos.z), pos.z), tan, facing };
    portal.position.copy(portalInfo.base);
    if (vanState) vanState.plane.setFromNormalAndCoplanarPoint(facing, portalInfo.base);
    scene.add(portal);
  }

  /* ---------- life ---------- */
  let butterflies = null, fireflies = null, dust = null;
  if (road) {
    const H = terrain.height;
    const homes = [];
    for (let i = 0; i < Q.butterflies; i++) {
      const r = Math.random();
      let x, z;
      if (r < 0.35) { const a = Math.random() * 6.28, d = 5 + Math.random() * 12; x = 22 + Math.cos(a) * d; z = 18 + Math.sin(a) * d; }
      else if (r < 0.65) { const a = Math.random() * 6.28, d = 22 + Math.random() * 14; x = Math.cos(a) * d; z = Math.sin(a) * d; }
      else { const p = road.at(Math.random() * 0.5).pos; const s = (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 8); x = p.x + s * 0.2; z = p.z + s; }
      homes.push(new THREE.Vector3(x, H(x, z), z));
    }
    butterflies = buildButterflies(homes, uniforms);
    scene.add(butterflies.object);
    const spots = [];
    for (let i = 0; i < Q.fireflies; i++) {
      const p = Math.random() < 0.6 ? road.at(Math.random()).pos : new THREE.Vector3((Math.random() - 0.5) * 120, 0, (Math.random() - 0.5) * 120);
      const x = p.x + (Math.random() - 0.5) * 30, z = p.z + (Math.random() - 0.5) * 30;
      spots.push(new THREE.Vector3(x, H(x, z) + 0.6 + Math.random() * 2.2, z));
    }
    fireflies = buildFireflies(spots, uniforms, PIX);
    scene.add(fireflies.object);
    dust = buildDust(PIX);
    scene.add(dust.object);
  }

  /* ---------- camera path ---------- */
  const defPos = [[0, 9, 96], [-34, 7, 62], [44, 13, 41], [-46, 18, 23], [7, 15, 34], [0, 13, 12.5], [0, 14, -1.5], [0, 25, 76]];
  const defLook = [[0, 11, 0], [0, 10, 0], [0, 11, 0], [0, 12, 0], [0, 12, 0], [0, 13, -6], [0, 17, -34], [0, 14, 0]];
  const posCurve = new THREE.CatmullRomCurve3((opts.cameraPath?.pos || defPos).map(V), false, "centripetal");
  const lookCurve = new THREE.CatmullRomCurve3((opts.cameraPath?.look || defLook).map(V), false, "centripetal");

  /* ---------- post ---------- */
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new ShaderPass(SanitizeShader));   // before bloom: one bad pixel must not become a black block
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.6, 0.7, golden ? 0.8 : 0.62);
  composer.addPass(bloom);
  const rgb = new ShaderPass(RGBShiftShader); rgb.uniforms.amount.value = 0.0;
  composer.addPass(rgb);
  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);
  composer.addPass(new OutputPass());

  /* ---------- interaction ---------- */
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2(-2, -2), parallax = new THREE.Vector2(0, 0), pPar = new THREE.Vector2(0, 0);
  let hoverIdx = -1, activeIdx = -1;
  addEventListener("pointermove", (e) => { pointer.x = (e.clientX / innerWidth) * 2 - 1; pointer.y = -(e.clientY / innerHeight) * 2 + 1; parallax.set(pointer.x, pointer.y); });
  addEventListener("pointerleave", () => pointer.set(-2, -2));
  function pickFacet() {
    if (pointer.x < -1.5) return -1;
    ray.setFromCamera(pointer, camera);
    const hits = ray.intersectObjects(gems, false);
    return hits.length ? hits[0].object.userData.index : -1;
  }
  function setActive(idx) {
    if (idx === activeIdx) return;
    activeIdx = idx;
    gems.forEach((g, i) => { g.userData.target = i === idx ? 1.35 : 0.18; });
    onFacet(idx >= 0 ? { index: idx, facet: FACETS[idx] } : null);
  }

  let progress = 0, vel = 0, debugCam = null;
  // explore mode: an orbit camera around the dome (driven from explore.js), blended in and out
  const explore = { target: 0, mix: 0, pos: new THREE.Vector3(), look: new THREE.Vector3(), set: false };
  const _pickRay = new THREE.Raycaster(), _ndc = new THREE.Vector2();
  const facetBand = opts.facetBand || [0.3, 0.74];
  const cosmicBand = opts.cosmicBand || [0.48, 0.9];
  const api = {
    renderer, scene, camera, particles, van,
    setProgress(p) { progress = clamp(p, 0, 1); },
    setPaused(b) { paused = !!b; },
    setExplore(on) { explore.target = on ? 1 : 0; if (dome.userData.setExplore) dome.userData.setExplore(on); },
    setExploreCam(pos, look) { explore.pos.fromArray(pos); explore.look.fromArray(look); explore.set = true; },
    exploreMix() { return explore.mix; },
    /** what diamond is under this screen point (client px)? */
    pickDiamond(x, y) {
      if (!dome.userData.pick) return null;
      _ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
      _pickRay.setFromCamera(_ndc, camera);
      return dome.userData.pick(_pickRay);
    },
    highlightDiamonds(ids) { if (dome.userData.highlight) dome.userData.highlight(ids); },
    diamondCentre(id) { const v = dome.userData.centreOf && dome.userData.centreOf(id); return v ? v.toArray() : null; },
    /** dev aid: pin the entrance at a (0 = out of shot … 1 = parked), or release with null */
    debugArrive(a) { if (vanState) { vanState.frozen = a; vanState.parkedAt = -100; } },
    /** roll GaiA in from the left; instant if motion is reduced or the reader is already past the hero */
    arrive(delay = 0.35) {
      if (!vanState || vanState.arriveAt >= 0) return;
      const still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (still || progress > 0.12) { vanState.arriveAt = 0; vanState.arrival = 1; vanState.parkedAt = -100; return; }
      vanState.arriveAt = uniforms.uTime.value + delay;
    },
    setVelocity(v) { vel = v; },
    focusFacet(i) { setActive(i); },
    /** dev aid: pin the camera — debugCam([x,y,z],[x,y,z]) or debugCam(null) */
    debugCam(pos, look) { debugCam = pos ? { pos: V(pos), look: V(look) } : null; },
    resize, start,
  };

  /* ---------- the van on her lane ---------- */
  function placeVan(u) {
    const { pos, tan } = road.at(u);
    const rx = -tan.z, rz = tan.x;
    const fx = VAN.wheelX * VAN_SCALE, fz = VAN.wheelZ * VAN_SCALE;
    const g = (sx, sz) => terrain.height(pos.x + tan.x * sx * fx + rx * sz * fz, pos.z + tan.z * sx * fx + rz * sz * fz);
    const fl = g(1, -1), fr = g(1, 1), rl = g(-1, -1), rr = g(-1, 1);
    _f.set(tan.x * 2 * fx, (fl + fr - rl - rr) / 2, tan.z * 2 * fx).normalize();
    _r.set(rx * 2 * fz, (fr + rr - fl - rl) / 2, rz * 2 * fz).normalize();
    _u.crossVectors(_r, _f).normalize();
    _r.crossVectors(_f, _u).normalize();
    _m.makeBasis(_f, _u, _r);
    van.quaternion.setFromRotationMatrix(_m);
    van.position.set(pos.x, (fl + fr + rl + rr) / 4, pos.z);
    van.updateMatrixWorld();
  }

  const clock = new THREE.Clock();
  const _e = new THREE.Vector3(), _shadowFocus = new THREE.Vector3();
  let paused = false;
  function tick() {
    if (paused) { requestAnimationFrame(tick); return; }   // a film is covering the page
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = uniforms.uTime.value += dt;
    const tp = clamp(progress, 0, 1);

    // camera
    pPar.x += (parallax.x - pPar.x) * Math.min(1, dt * 4);
    pPar.y += (parallax.y - pPar.y) * Math.min(1, dt * 4);
    if (debugCam) { camera.position.copy(debugCam.pos); camera.lookAt(debugCam.look); }
    else {
      const p = posCurve.getPoint(tp), l = lookCurve.getPoint(tp);
      // while GaiA rolls in, the camera's gaze drifts with her, then settles on the hero framing
      if (van && vanState.arrival < 1) {
        const w = (camera.aspect > 1 ? 0.36 : 0.14) * (1 - smooth(0.45, 1.0, vanState.arrival)) * (1 - smooth(0.0, 0.08, tp));
        if (w > 0) l.lerp(_look.copy(van.position).setY(l.y), w);
      }
      const bob = Math.sin(t * 0.6) * 0.25;
      camera.position.set(p.x + pPar.x * 2.2, p.y + bob + pPar.y * 1.2, p.z);
      explore.mix = clamp(explore.mix + (explore.target ? 1 : -1) * dt / 1.3, 0, 1);
      if (explore.mix > 0 && explore.set) {
        const e = explore.mix * explore.mix * (3 - 2 * explore.mix);
        camera.position.lerp(explore.pos, e); l.lerp(explore.look, e);
      }
      camera.lookAt(l);
    }
    camera.updateMatrixWorld();

    // day → cosmos
    const cosmic = smooth(cosmicBand[0], cosmicBand[1], tp);
    uniforms.uCosmic.value = cosmic;
    uniforms.uReveal.value = smooth(0.84, 0.965, tp);
    dir.intensity = lerp(golden ? 3.0 : 2.6, golden ? 0.3 : 0.12, cosmic);
    dir.color.copy(dirDay).lerp(dirNight, cosmic);
    hemi.intensity = lerp(golden ? 0.9 : 0.75, golden ? 0.42 : 0.2, cosmic);
    if (golden) {
      hemi.color.copy(hemiDay).lerp(hemiNight, cosmic);
      hemi.groundColor.copy(hemiGroundDay).lerp(hemiGroundNight, cosmic);
      amb.color.copy(ambDay).lerp(ambNight, cosmic);
    }
    amb.intensity = lerp(0.22, 0.5, cosmic);
    scene.fog.color.copy(fogDay).lerp(fogNight, cosmic);
    scene.fog.density = lerp(golden ? 0.0029 : 0.0034, 0.0016, cosmic);
    if (dome.userData.update) dome.userData.update(cosmic, smooth(0.3, 0.75, cosmic));
    else {
    dome.userData.winMat.emissiveIntensity = lerp(0.15, 1.5, cosmic);
    if (dome.userData.lamp) {                                  // the dome becomes a lantern after dusk
      const dusk = smooth(0.3, 0.75, cosmic);
      dome.userData.lamp.intensity = 900 * dusk;
      dome.userData.winMat.emissiveIntensity = lerp(0.12, 2.2, dusk);
    }
    dome.userData.shell.material.envMapIntensity = lerp(0.32, 0.08, cosmic);
    dome.userData.frameMat.envMapIntensity = lerp(0.9, 0.2, cosmic);
    }
    bloom.strength = lerp(golden ? 0.45 : 0.3, golden ? 0.7 : 0.85, cosmic);
    bloom.threshold = lerp(golden ? 0.8 : 0.88, golden ? 0.7 : 0.62, cosmic);   // no milky daytime veil
    bloom.radius = golden ? 0.5 : lerp(0.45, 0.7, cosmic);

    // facets
    dome.updateMatrixWorld(true);
    hoverIdx = pickFacet();
    if (hoverIdx >= 0) setActive(hoverIdx);
    else if (tp > facetBand[0] && tp < facetBand[1]) setActive(clamp(Math.floor(((tp - facetBand[0]) / (facetBand[1] - facetBand[0])) * FACETS.length), 0, FACETS.length - 1));
    else setActive(-1);
    for (const g of gems) {
      const u = g.userData;
      u.baseEmissive += (u.target - u.baseEmissive) * Math.min(1, dt * 6);
      g.material.emissiveIntensity = u.baseEmissive;
      g.scale.setScalar(lerp(2.0, 2.7, clamp((u.baseEmissive - 0.18) / 1.2, 0, 1)));
      g.rotateOnAxis(u.dir, dt * u.spin);
    }
    if (!explore.target) dome.rotation.y += dt * 0.02;   // hold still while someone is exploring it
    if (particles) particles.update(dt, t);

    // GaiA: idle by the dome, then away down the lane and through the portal
    let passed = 0, flash = 0;
    if (van) {
      const raw = clamp((tp - 0.70) / (0.975 - 0.70), 0, 1);
      const drive = Math.pow(raw, 1.7);                         // pulls away gently, gathers speed
      // the entrance: cruise in from the left, brake, settle (skipped if the reader is already deep in)
      if (vanState.frozen != null) vanState.arrival = vanState.frozen;
      else if (vanState.arriveAt >= 0 && vanState.arrival < 1) {
        vanState.arrival = tp > 0.25 ? 1 : clamp((t - vanState.arriveAt) / ARRIVE_SECS, 0, 1);
        if (vanState.arrival >= 1) vanState.parkedAt = t;
      }
      const a = vanState.arrival, B = 0.58;                     // cruise, then brake over the last 42%
      const cruise = 1 / (B + (1 - B) / 2);
      const along = a < B ? cruise * a : cruise * B + cruise * (a - B) - cruise * (a - B) * (a - B) / (2 * (1 - B));
      const uIn = lerp(vanState.uStart, vanState.uPark, Math.min(1, along));
      const u = drive > 0 ? lerp(vanState.uPark, vanState.uExit, drive) : uIn;
      const ds = (u - vanState.u) * road.length;
      vanState.u = u;
      placeVan(u);
      // weight transfer: the nose dips as she brakes, then rocks back and settles
      let pitch = 0;
      if (a > B && a < 1) pitch = -0.03 * Math.sin(Math.PI * Math.min(1, (a - B) / (1 - B)) * 0.5);
      if (a >= 1 && vanState.parkedAt !== undefined) {
        const k = t - vanState.parkedAt;
        pitch = -0.03 * Math.exp(-5 * k) * Math.cos(11 * k);
      }
      if (pitch) van.rotateZ(pitch);
      if (raw === 0 && a >= 1) van.position.y += Math.sin(t * 9) * 0.012;  // engine idle shiver
      vanState.spin -= ds / (VAN.wheelR * VAN_SCALE);
      for (const w of van.userData.wheels) w.rotation.z = vanState.spin;

      // how far through the portal is she? (0 = not yet, 1 = gone)
      if (portalInfo) {
        _e.set(VAN.L / 2, 0, 0).applyMatrix4(van.matrixWorld);
        const frontPast = _e.sub(portalInfo.base).dot(portalInfo.tan);
        passed = clamp(frontPast / (VAN.L * VAN_SCALE), 0, 1);
        flash = Math.sin(Math.PI * passed) + (passed >= 1 ? 0.25 : 0);
      }

      const night = smooth(0.35, 0.78, cosmic);
      for (const m of van.userData.windowMats) m.emissiveIntensity = night * 1.5;
      van.userData.lensMat.emissiveIntensity = 0.8 + cosmic * 2.4 + drive;
      const braking = a > B && a < 1 ? 1.2 : 0;
      van.userData.tailMat.emissiveIntensity = 0.35 + cosmic * 1.8 + (raw > 0 ? 0.6 : 0) + braking;
      van.userData.beamMat.uniforms.uOpacity.value = smooth(0.4, 0.85, cosmic) * 0.42 * (1 - smooth(0.0, 0.25, passed));

      // dust from the rear tyres while she moves
      if (dust) {
        const speed = Math.abs(ds) / Math.max(dt, 1e-3);
        const em = [];
        if (speed > 0.5 && passed < 0.4) for (const sz of [-1, 1]) em.push(new THREE.Vector3(-VAN.wheelX - 0.6, 0.1, sz * VAN.wheelZ).applyMatrix4(van.matrixWorld));
        dust.update(dt, em, speed, lerp(1, 0.35, cosmic));
      }

      // keep the sun's shadow frustum on the action
      _shadowFocus.set(11, 0, 9).lerp(van.position, smooth(0.6, 0.78, tp));
    } else _shadowFocus.set(0, 0, 0);
    dir.target.position.copy(_shadowFocus);
    dir.position.copy(_shadowFocus).addScaledVector(sunDir, 180);

    if (rainbow) rainbow.material.uniforms.uOpacity.value = (1 - smooth(0.25, 0.6, cosmic)) * 0.72;
    if (portal) {
      const grow = smooth(0.6, 0.9, tp);
      portal.visible = grow > 0.005;
      portal.scale.setScalar(Math.max(0.001, grow));
      portal.position.y = portalInfo.base.y + (portal.userData.radius - 0.4) * grow;
      portal.userData.disc.material.uniforms.uApp.value = grow;
      portal.userData.disc.material.uniforms.uFlash.value = flash;
      portal.userData.halo.material.uniforms.uApp.value = grow * (1 + flash * 0.35);
      portal.userData.ring.material.emissiveIntensity = (0.9 + grow * 0.7) * (0.88 + 0.12 * Math.sin(t * 3)) + flash * 0.5;
      // the paper plane hovers in the gate while she drives in, then takes off and
      // circles the rim once she's through, leaving the middle clear for the words
      const pl = portal.userData.plane, k = smooth(0.962, 0.995, tp);
      const th = t * 0.45 + 1.2, OR = portal.userData.radius + 2.2;
      const aim = th - Math.PI / 2, base = -2.5 + Math.sin(t * 0.9) * 0.06;
      const d = Math.atan2(Math.sin(aim - base), Math.cos(aim - base));
      pl.position.set(Math.cos(th) * OR * k, Math.sin(t * 1.6) * 0.3 * (1 - k) + Math.sin(th) * OR * k, 0.4 + 0.6 * k);
      pl.rotation.z = base + d * k;                                     // nose up-right, like the logo → along the orbit
      pl.scale.setScalar(1.55 - 0.65 * k);
    }
    if (butterflies) butterflies.update(cosmic);
    if (fireflies) fireflies.update(cosmic);

    const target = clamp(Math.abs(vel) * 0.00018, 0, 0.006);
    rgb.uniforms.amount.value += (target - rgb.uniforms.amount.value) * 0.1;
    vel *= 0.9;

    composer.render();
    if (governor) govern(performance.now());
    requestAnimationFrame(tick);
  }

  /* frame-time governor: if this device can't hold ~40fps, render fewer pixels
     (steps down, never up; the scene itself is unchanged) */
  const governor = opts.governor !== false;
  const PIX_STEPS = [PIX, Math.max(1, PIX * 0.75), 1, 0.8].filter((v, i, arr) => i === 0 || v < arr[i - 1] - 0.01);
  const perf = { since: 0, last: 0, level: 0, samples: [] };
  function govern(now) {
    if (!perf.last) perf.since = now;
    const ms = now - perf.last; perf.last = now;
    if (now - perf.since < 2500 || ms > 2000 || document.hidden) return;  // skip warm-up and tab switches
    perf.samples.push(ms);
    const n = perf.samples.length;
    if (n < 12) return;
    const med = perf.samples.slice().sort((a, b) => a - b)[n >> 1];
    if (n < 60 && med < 90) return;                 // clearly struggling → act after 12 frames, else judge on 60
    perf.samples.length = 0;
    if (med > 25 && perf.level < PIX_STEPS.length - 1) {
      const p = PIX_STEPS[++perf.level];
      renderer.setPixelRatio(p); composer.setPixelRatio(p); resize();
      console.info(`[world] ${med.toFixed(0)}ms frames → pixel ratio ${p}`);
    }
  }
  function start() { clock.start(); tick(); }
  function resize() {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); bloom.setSize(innerWidth, innerHeight);
  }
  addEventListener("resize", resize);
  return api;
}

/* ---------------- sanitize: iPhone GPUs render to half-float targets, where a razor-sharp
   specular glint can overflow to Inf/NaN; bloom's blur then smears that one pixel into a
   large black rectangle. Clamp every pixel to a finite 0..64 before bloom sees it
   (max() before min() maps NaN to 0 on GPUs whose max returns the non-NaN operand). */
const SanitizeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
  fragmentShader: `uniform sampler2D tDiffuse;varying vec2 vUv;void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;c=min(max(c,vec3(0.0)),vec3(64.0));if(!(c.r<=64.0&&c.g<=64.0&&c.b<=64.0))c=vec3(0.0);gl_FragColor=vec4(c,1.0);}`,
};

/* ---------------- grade: soft vignette + warm-highlight / cool-shadow split ---------------- */
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uVig: { value: 0.55 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uVig; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 q = vUv - 0.5;
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb *= mix(vec3(0.99, 1.0, 1.02), vec3(1.035, 1.0, 0.96), smoothstep(0.04, 0.6, l));
      c.rgb *= 1.0 - dot(q, q) * uVig;
      gl_FragColor = c;
    }`,
};

/* ---------------- pollen ---------------- */
function buildPollen(uniforms, PIX, count = 1500) {
  const N = count;
  const pos = new Float32Array(N * 3), seed = new Float32Array(N), size = new Float32Array(N), color = new Float32Array(N * 3);
  const warm = [[1.0, 0.85, 0.55], [1.0, 0.95, 0.8], [1.0, 0.7, 0.5], [0.95, 0.9, 1.0]];
  for (let i = 0; i < N; i++) {
    const j = i * 3, a = Math.random() * Math.PI * 2, r = 20 + Math.random() * 150;
    pos[j] = Math.cos(a) * r; pos[j + 1] = 2 + Math.random() * 70; pos[j + 2] = Math.sin(a) * r;
    seed[i] = Math.random(); size[i] = 1 + Math.random() * 3;
    const c = warm[i % warm.length]; color[j] = c[0]; color[j + 1] = c[1]; color[j + 2] = c[2];
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  geo.setAttribute("aColor", new THREE.BufferAttribute(color, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: uniforms.uTime, uCosmic: uniforms.uCosmic, uPix: { value: PIX } },
    vertexShader: POLLEN.vertex, fragmentShader: POLLEN.fragment,
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false;
  return pts;
}

/* ---------------- rainbow: soft spectral arc, red on the outside ---------------- */
function buildRainbow() {
  const inner = 260, outer = 300;
  const geo = new THREE.RingGeometry(inner, outer, 160, 1, 0, Math.PI);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    uniforms: { uOpacity: { value: 0.55 } },
    vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform float uOpacity; varying vec2 vP;
      vec3 spectrum(float t){
        vec3 c = mix(vec3(0.55,0.32,1.0), vec3(0.25,0.55,1.0), smoothstep(0.0,0.2,t));
        c = mix(c, vec3(0.3,0.9,0.45), smoothstep(0.2,0.4,t));
        c = mix(c, vec3(1.0,0.93,0.3), smoothstep(0.4,0.6,t));
        c = mix(c, vec3(1.0,0.6,0.2), smoothstep(0.6,0.8,t));
        return mix(c, vec3(1.0,0.25,0.3), smoothstep(0.8,1.0,t));
      }
      void main(){
        float r = length(vP);
        float t = clamp((r - ${inner.toFixed(1)}) / ${(outer - inner).toFixed(1)}, 0.0, 1.0);
        float band = pow(sin(3.14159*t), 0.7);
        float ends = smoothstep(0.0, 0.35, vP.y / r);
        gl_FragColor = vec4(spectrum(t), band * ends * uOpacity);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -1;
  mesh.material = mat;
  return mesh;
}

/* ---------------- Telegram portal ---------------- */
function buildPortal(uniforms) {
  const group = new THREE.Group(), TG = 0x2aabee;
  const R = 9, tube = 1.0;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R, tube, 20, 72),
    new THREE.MeshStandardMaterial({ color: TG, emissive: TG, emissiveIntensity: 2.0, roughness: 0.25, metalness: 0.5 }));
  // the disc is the Telegram mark: a blue field (lighter at the top), a slow inner swirl,
  // sparkles drifting toward the centre — a surface you drive INTO, not a lamp
  const disc = new THREE.Mesh(new THREE.CircleGeometry(R - 0.15, 96), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    uniforms: { uTime: uniforms.uTime, uApp: { value: 0 }, uFlash: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform float uTime, uApp, uFlash; varying vec2 vUv;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      void main(){
        vec2 p = vUv*2.0 - 1.0; float r = length(p); if (r > 1.0) discard;
        float a = atan(p.y, p.x);
        // a tunnel: deep night-blue at the heart, Telegram blue toward the rim
        vec3 deep = vec3(0.002, 0.016, 0.07), mid = vec3(0.008, 0.15, 0.44), rim = vec3(0.09, 0.50, 0.95);
        vec3 col = mix(deep, mid, smoothstep(0.05, 0.75, r));
        col = mix(col, rim, smoothstep(0.74, 0.99, r));
        float spiral = sin(a*3.0 + 9.0*log(r + 0.06) - uTime*1.6)*0.5 + 0.5;
        col += vec3(0.03, 0.10, 0.22) * spiral * smoothstep(0.2, 0.95, r);
        vec2 g = vec2(a*6.0, log(r + 0.05)*7.0 + uTime*1.2);                    // stars falling inward
        vec2 cell = floor(g), f = fract(g) - 0.5;
        float s = step(0.86, h21(cell)) * smoothstep(0.16, 0.0, length(f));
        col += vec3(0.8, 0.92, 1.0) * s * smoothstep(0.05, 0.6, r) * 0.9;
        col += vec3(0.16, 0.38, 0.7) * uFlash * (0.3 + 0.7 * smoothstep(0.3, 1.0, r));   // a ripple, not a sun
        gl_FragColor = vec4(col, smoothstep(1.0, 0.95, r) * 0.96 * uApp);
      }`,
  }));
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(R * 2.9, R * 2.9), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uApp: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform float uApp; varying vec2 vUv;
      void main(){ float r = length(vUv*2.0 - 1.0);
        float g = smoothstep(1.0, 0.68, r) * smoothstep(0.55, 0.7, r);      // a soft corona just outside the rim
        gl_FragColor = vec4(vec3(0.3, 0.62, 1.0) * g * 0.32 * uApp, 1.0); }`,
  }));
  halo.position.z = -0.3;
  const plane = new THREE.Mesh(planeGlyph(), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.4 }));
  plane.scale.setScalar(1.55); plane.position.z = 0.4;
  group.add(halo, disc, ring, plane);
  group.userData = { ring, disc, halo, plane, radius: R + tube };
  return group;
}
function planeGlyph() {
  const s = new THREE.Shape();
  s.moveTo(-3, 0); s.lineTo(3, 1.6); s.lineTo(0.2, 0); s.lineTo(3, -1.6); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false });
  g.translate(0, 0, -0.15);
  return g;
}
