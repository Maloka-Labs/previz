/* =========================================================
   LIFE — what makes the meadow breathe.
   · butterflies: four painted species, flapping, wandering
     lazily around the van, the dome and the lane (by day)
   · fireflies:   warm blinking motes low over the grass (dusk)
   · dust:        soft puffs kicked up behind GaiA's tyres
   ========================================================= */
import * as THREE from "three";

/* ---------------- butterflies ---------------- */
export function buildButterflies(homes, uniforms) {
  const n = homes.length;
  const base = new THREE.BufferGeometry();
  const X0 = -0.42, X1 = 0.42, OUT = 0.62;
  const pos = [], uv = [], side = [], idx = [];
  for (const s of [1, -1]) {
    const o = pos.length / 3;
    pos.push(X0, 0, 0, X1, 0, 0, X1, 0, OUT, X0, 0, OUT);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    side.push(s, s, s, s);
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  base.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  base.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  base.setAttribute("aSide", new THREE.Float32BufferAttribute(side, 1));
  base.setIndex(idx);

  const geo = new THREE.InstancedBufferGeometry().copy(base);
  geo.instanceCount = n;
  const home = new Float32Array(n * 3), seed = new Float32Array(n), species = new Float32Array(n), scale = new Float32Array(n);
  homes.forEach((h, i) => {
    home[i * 3] = h.x; home[i * 3 + 1] = h.y; home[i * 3 + 2] = h.z;
    seed[i] = Math.random(); species[i] = (Math.random() * 4) | 0; scale[i] = 0.42 + Math.random() * 0.22;
  });
  geo.setAttribute("aHome", new THREE.InstancedBufferAttribute(home, 3));
  geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seed, 1));
  geo.setAttribute("aSpecies", new THREE.InstancedBufferAttribute(species, 1));
  geo.setAttribute("aScale", new THREE.InstancedBufferAttribute(scale, 1));

  const atlas = new THREE.CanvasTexture(wingAtlas(512));
  atlas.colorSpace = THREE.SRGBColorSpace;
  // no mipmaps: slanted wings would otherwise sample blurred levels that mix neighbouring species
  atlas.generateMipmaps = false; atlas.minFilter = THREE.LinearFilter; atlas.magFilter = THREE.LinearFilter;
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uTime: uniforms.uTime, uDay: { value: 1 }, uAtlas: { value: atlas }, uLight: { value: new THREE.Color(1, 0.93, 0.8) } },
    vertexShader: /* glsl */`
      attribute float aSide; attribute vec3 aHome; attribute float aSeed; attribute float aSpecies; attribute float aScale;
      uniform float uTime; uniform float uDay;
      varying vec2 vUv; varying float vSpecies; varying float vShade;
      vec3 path(float t, float s){
        return aHome + vec3(
          sin(t*0.37 + s*6.28)*3.4 + sin(t*0.83 + s*3.1)*1.2,
          1.3 + sin(t*0.9 + s*4.7)*0.6 + sin(t*2.3 + s)*0.2,
          cos(t*0.31 + s*5.3)*3.4 + cos(t*0.71 + s*2.2)*1.2);
      }
      void main(){
        float t = uTime + aSeed*60.0;
        vec3 p = path(t, aSeed), p2 = path(t + 0.06, aSeed);
        vec3 fwd = normalize(vec3(p2.x - p.x, 0.0, p2.z - p.z) + vec3(1e-4, 0.0, 0.0));
        vec3 up = vec3(0.0, 1.0, 0.0);
        vec3 right = normalize(cross(fwd, up));
        float flap = sin(t*17.0 + aSeed*30.0);
        float ang = 0.15 + 1.05*(flap*0.5 + 0.5);
        p.y += flap*0.05;
        float outw = position.z;
        vec3 local = vec3(position.x, outw*sin(ang), aSide*outw*cos(ang)) * aScale * uDay;
        vec3 world = p + fwd*local.x + up*local.y + right*local.z;
        vUv = uv; vSpecies = aSpecies; vShade = 0.72 + 0.28*cos(ang);
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uAtlas; uniform vec3 uLight; uniform float uDay;
      varying vec2 vUv; varying float vSpecies; varying float vShade;
      void main(){
        vec2 cell = vec2(mod(vSpecies, 2.0), floor(vSpecies / 2.0));
        vec4 tex = texture2D(uAtlas, (vUv + cell) * 0.5);
        if (tex.a < 0.5 || uDay < 0.02) discard;
        gl_FragColor = vec4(tex.rgb * vShade * uLight, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return {
    object: mesh,
    update(cosmic) { mat.uniforms.uDay.value = 1 - smooth(0.32, 0.62, cosmic); },
  };
}

function wingAtlas(S) {
  const c = document.createElement("canvas"); c.width = S; c.height = S;
  const x = c.getContext("2d");
  const cell = S / 2;
  const species = [
    { base: "#ff8a1f", edge: "#1a1210", vein: "#1a1210", dots: "#fff6e8", spot: null },   // monarch
    { base: "#2f7bff", edge: "#0e1a3a", vein: "rgba(10,30,80,.5)", dots: "#bfe6ff", spot: null }, // morpho
    { base: "#ffe14d", edge: "#a8861a", vein: "rgba(120,90,10,.35)", dots: null, spot: "#ff8a1f" }, // brimstone
    { base: "#ff6fae", edge: "#5a1a5e", vein: "rgba(90,20,90,.4)", dots: "#ffe3f1", spot: "#7a3cff" }, // psychedelic
  ];
  species.forEach((sp, i) => {
    const ox = (i % 2) * cell, oy = (1 - Math.floor(i / 2)) * cell;   // canvas y is flipped vs uv
    x.save(); x.translate(ox, oy);
    // canvas: u→x (front at right), v→ up (root at bottom); 6% padding keeps cells from bleeding
    const P = (u, v) => [(0.06 + u * 0.88) * cell, (1 - (0.06 + v * 0.88)) * cell];
    const wing = new Path2D();
    // forewing: root → out-forward
    const fw = [P(0.56, 0.02), P(0.98, 0.35), P(0.98, 0.95), P(0.62, 0.98), P(0.45, 0.6), P(0.48, 0.1)];
    wing.moveTo(...fw[0]);
    wing.bezierCurveTo(...P(0.8, 0.05), ...P(1.0, 0.2), ...fw[1]);
    wing.bezierCurveTo(...P(1.02, 0.7), ...P(0.95, 0.98), ...fw[3]);
    wing.bezierCurveTo(...P(0.45, 0.98), ...P(0.42, 0.75), ...fw[4]);
    wing.lineTo(...fw[5]); wing.closePath();
    // hindwing: root → out-back
    const hw = new Path2D();
    hw.moveTo(...P(0.5, 0.03));
    hw.bezierCurveTo(...P(0.3, 0.05), ...P(0.02, 0.25), ...P(0.05, 0.55));
    hw.bezierCurveTo(...P(0.08, 0.78), ...P(0.32, 0.8), ...P(0.48, 0.58));
    hw.closePath();
    for (const path of [hw, wing]) {
      x.save(); x.clip(path);
      const g = x.createRadialGradient(...P(0.52, 0.05), 4, ...P(0.52, 0.05), cell * 0.95);
      g.addColorStop(0, sp.base); g.addColorStop(0.8, sp.base); g.addColorStop(1, sp.edge);
      x.fillStyle = g; x.fillRect(0, 0, cell, cell);
      x.strokeStyle = sp.vein; x.lineWidth = 3;
      for (let k = 0; k < 7; k++) {
        const a = -0.3 + k * 0.32;
        x.beginPath(); x.moveTo(...P(0.52, 0.03));
        x.lineTo(...P(0.52 + Math.sin(a) * 0.6, 0.03 + Math.cos(a) * 0.95)); x.stroke();
      }
      x.lineWidth = cell * 0.05; x.strokeStyle = sp.edge; x.stroke(path);
      if (sp.dots) { x.fillStyle = sp.dots; for (let k = 0; k < 9; k++) { const t = k / 8; x.beginPath(); x.arc(...P(0.62 + 0.33 * Math.sin(t * 2.6), 0.4 + 0.55 * t), cell * 0.012, 0, 7); x.fill(); } }
      if (sp.spot) { x.fillStyle = sp.spot; x.beginPath(); x.arc(...P(0.72, 0.62), cell * 0.05, 0, 7); x.fill(); }
      x.restore();
    }
    x.restore();
  });
  return c;
}

/* ---------------- fireflies ---------------- */
export function buildFireflies(spots, uniforms, PIX) {
  const n = spots.length;
  const pos = new Float32Array(n * 3), seed = new Float32Array(n);
  spots.forEach((p, i) => { pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; seed[i] = Math.random(); });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: uniforms.uTime, uNight: { value: 0 }, uPix: { value: PIX } },
    vertexShader: /* glsl */`
      attribute float aSeed; uniform float uTime; uniform float uPix; uniform float uNight;
      varying float vGlow;
      void main(){
        vec3 p = position;
        float t = uTime*0.35 + aSeed*40.0;
        p += vec3(sin(t)*1.6, sin(t*1.3)*0.5, cos(t*0.8)*1.6);
        float blink = pow(max(0.0, sin(uTime*(1.2 + aSeed) + aSeed*50.0)), 6.0);
        vGlow = blink * uNight;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (4.0 + 9.0*blink) * uPix * (40.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      varying float vGlow;
      void main(){
        float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard;
        float core = pow(smoothstep(0.5, 0.0, d), 2.2);
        gl_FragColor = vec4(vec3(0.95, 1.0, 0.55) * core * vGlow * 1.6, 1.0);
      }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return { object: pts, update(cosmic) { mat.uniforms.uNight.value = smooth(0.4, 0.78, cosmic); } };
}

/* ---------------- dust behind the wheels ---------------- */
export function buildDust(PIX) {
  const n = 160;
  const pos = new Float32Array(n * 3), age = new Float32Array(n).fill(99), size = new Float32Array(n);
  const vel = new Float32Array(n * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aAge", new THREE.BufferAttribute(age, 1));
  geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uPix: { value: PIX }, uTint: { value: new THREE.Color(0.86, 0.76, 0.6) } },
    vertexShader: /* glsl */`
      attribute float aAge; attribute float aSize; uniform float uPix; varying float vA;
      void main(){
        vA = aAge < 1.8 ? (1.0 - aAge/1.8) * smoothstep(0.0, 0.15, aAge) : 0.0;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * (1.0 + aAge*1.6) * uPix * (90.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uTint; varying float vA;
      void main(){
        float d = length(gl_PointCoord - 0.5); if (d > 0.5 || vA <= 0.0) discard;
        gl_FragColor = vec4(uTint, smoothstep(0.5, 0.0, d) * vA * 0.32);
      }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  let next = 0, carry = 0;
  return {
    object: pts,
    /** emitters: world points behind the rear tyres; speed in units/s; light 0..1 */
    update(dt, emitters, speed, light) {
      mat.uniforms.uTint.value.setRGB(0.86 * light, 0.76 * light, 0.6 * light);
      carry += Math.min(60, speed * 2.2) * dt;
      while (carry >= 1 && emitters.length) {
        carry -= 1;
        const e = emitters[next % emitters.length];
        const i = next % n; next++;
        pos[i * 3] = e.x + (Math.random() - 0.5) * 0.6; pos[i * 3 + 1] = e.y + 0.2; pos[i * 3 + 2] = e.z + (Math.random() - 0.5) * 0.6;
        vel[i * 3] = (Math.random() - 0.5) * 0.8; vel[i * 3 + 1] = 0.5 + Math.random() * 0.7; vel[i * 3 + 2] = (Math.random() - 0.5) * 0.8;
        age[i] = 0; size[i] = 1.4 + Math.random() * 1.4;
      }
      for (let i = 0; i < n; i++) {
        if (age[i] > 2) continue;
        age[i] += dt;
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        vel[i * 3 + 1] *= 0.98;
      }
      geo.getAttribute("position").needsUpdate = true;
      geo.getAttribute("aAge").needsUpdate = true;
      geo.getAttribute("aSize").needsUpdate = true;
    },
  };
}

function smooth(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
