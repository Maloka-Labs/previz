/* =========================================================
   PAPER SCENE — the Magical Mystery Tour as a 1967 kitchen-table
   cut-paper stop-motion set (see the geodome style kit).

   Everything is built for the actual screen, as layered SVG:
   wavy printed backdrop strips, zigzag mountains, GaiA dreaming
   behind rainbow hills, a scalloped river, a meadow with a camp
   (the triangle geodome, a campfire, a tent) and big flowers up
   close. Paper pieces are cut with short unsteady scissor snips,
   lit from the top left (pale highlight, plum shadow below).

   Motion: every main piece is cut three times and the cuts cycle
   at 7 poses a second, so the paper "breathes"; flowers sway a
   few degrees on the same beat. Scroll moves the layers at
   different speeds and drives the camper down the road, smooth.
   Night is a violet-blue lamp (multiply); the fire, fireflies,
   stars and lit windows glow on top, untinted.
   ========================================================= */

const NS = "http://www.w3.org/2000/svg";
const INK = "#14102b";
const SHADOW = "rgba(22,6,44,.55)";
const P = {
  poppy: "#e5432f", tangerine: "#f0812a", gold: "#f5b031", pink: "#ec4f8b", magenta: "#b02a6c",
  plum: "#5b2f80", lilac: "#a779c9", cobalt: "#2b56a5", sky: "#58a9cf", teal: "#17897b",
  leaf: "#2f8a4a", lime: "#8fb83a", cream: "#fbeed2", earth: "#b8693d",
};
const STRIPS = ["#223e96", "#14688a", "#4e349c", "#223e96", "#802c8e", "#4e349c", "#aa2870", "#802c8e", "#be3a46"];
const DOME = ["#10907e", "#f0a91d", "#e04531", "#ecd6ae", "#bd2168", "#4a2a7a"];
const RAINBOW = [P.poppy, P.tangerine, P.gold, P.lime, P.leaf, P.teal, P.sky, P.cobalt, P.plum, P.magenta, P.pink];
const FPS = 7, CUTS = 3;

/* ---------- small helpers ---------- */
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (c) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
function mix(a, b, t) { const A = hex(a), B = hex(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); }
const lighten = (c, t) => mix(c, "#fff6e4", t);
const darken = (c, t) => mix(c, "#1c0e3a", t);
const f1 = (v) => (Math.round(v * 10) / 10).toString();

/** points every `step` px along a polyline (closed by default) */
function resample(pts, step, closed = true) {
  const out = [], n = pts.length, segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % n];
    const len = Math.hypot(x1 - x0, y1 - y0), k = Math.max(1, Math.round(len / step));
    for (let j = 0; j < k; j++) out.push([x0 + ((x1 - x0) * j) / k, y0 + ((y1 - y0) * j) / k]);
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}
/** scissor-cut outline: short straight snips, each corner nudged a little */
function snip(pts, step, jit, rand, closed = true, plain = 0) {
  const cut = plain ? resample(pts.slice(0, plain), step, false) : resample(pts, step, closed);
  const d = "M" + cut.map(([x, y]) => f1(x + (rand() - 0.5) * 2 * jit) + "," + f1(y + (rand() - 0.5) * 2 * jit)).join("L");
  return d + (plain ? "L" + pts.slice(plain).map(([x, y]) => f1(x) + "," + f1(y)).join("L") : "") + (closed ? "Z" : "");
}
function ellipsePts(cx, cy, rx, ry, rot = 0, n = 40, a0 = 0, a1 = Math.PI * 2) {
  const out = [], c = Math.cos(rot), s = Math.sin(rot);
  for (let i = 0; i < n; i++) {
    const a = a0 + ((a1 - a0) * i) / n, x = Math.cos(a) * rx, y = Math.sin(a) * ry;
    out.push([cx + x * c - y * s, cy + x * s + y * c]);
  }
  return out;
}
function leafPts(x, y, len, wid, rot) {          // a pointed leaf from (x,y) outwards
  const pts = [], n = 14, c = Math.cos(rot), s = Math.sin(rot);
  for (let i = 0; i <= n; i++) { const t = i / n, w = Math.sin(Math.PI * t) * wid; pts.push([t * len, -w]); }
  for (let i = n - 1; i > 0; i--) { const t = i / n, w = Math.sin(Math.PI * t) * wid * 0.85; pts.push([t * len, w]); }
  return pts.map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]);
}
function starPts(cx, cy, r, n = 5, inner = 0.45, rot = -Math.PI / 2) {
  const out = [];
  for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, rr = i % 2 ? r * inner : r; out.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
  return out;
}

/* ---------- a paper model: pieces placed once, cut three times ---------- */
class Sheet {
  constructor(sc) { this.items = []; this.sc = sc; }
  /** a paper piece: highlight top-left, plum shadow below */
  piece(pts, fill, opt = {}) { this.items.push({ t: "p", pts, fill, closed: opt.closed !== false, step: opt.step, jit: opt.jit, sh: opt.sh, plain: opt.plain || 0 }); return this; }
  raw(svg) { this.items.push({ t: "raw", svg }); return this; }
  open(attrs) { this.items.push({ t: "open", attrs }); return this; }
  close() { this.items.push({ t: "close" }); return this; }
  render(cut, prefix = "q") {
    const rand = rng(9173 + cut * 7919), sc = this.sc, out = [];
    let n = 0;
    for (const it of this.items) {
      if (it.t === "raw") out.push(it.svg);
      else if (it.t === "open") out.push(`<g ${it.attrs}>`);
      else if (it.t === "close") out.push("</g>");
      else {
        const d = snip(it.pts, it.step || 9 * sc, it.jit ?? 0.9 * sc, rand, it.closed, it.plain);
        const sh = it.sh ?? Math.max(1.6, 3.6 * sc), id = `${prefix}${cut}_${n++}`;
        out.push(`<defs><path id="${id}" d="${d}"/></defs>`,
          `<use href="#${id}" fill="${SHADOW}" transform="translate(${f1(sh * 0.55)} ${f1(sh)})"/>`,
          `<use href="#${id}" fill="${lighten(it.fill, 0.3)}" transform="translate(${f1(-sh * 0.3)} ${f1(-sh * 0.3)})"/>`,
          `<use href="#${id}" fill="${it.fill}"/>`);
      }
    }
    return out.join("");
  }
}

/* tone-on-tone prints for the backdrop strips */
const PRINT_DEFS = `<defs>
<g id="pr-fl"><circle cx="0" cy="-.55" r=".36"/><circle cx=".52" cy="-.17" r=".36"/><circle cx=".32" cy=".45" r=".36"/><circle cx="-.32" cy=".45" r=".36"/><circle cx="-.52" cy="-.17" r=".36"/></g>
<g id="pr-fe"><path d="M0 1 L0 -1" fill="none" stroke-width=".09"/><path d="M0 .7c.35-.1.55-.35.6-.6c-.3 0-.5.2-.6.6zM0 .7c-.35-.1-.55-.35-.6-.6c.3 0 .5.2.6.6zM0 .2c.32-.1.5-.32.55-.55c-.28 0-.46.2-.55.55zM0 .2c-.32-.1-.5-.32-.55-.55c.28 0 .46.2.55.55zM0-.3c.28-.1.42-.3.46-.5c-.24 0-.4.18-.46.5zM0-.3c-.28-.1-.42-.3-.46-.5c.24 0 .4.18.46.5z" stroke="none"/></g>
<g id="pr-sp"><path d="M0 0c.1-.1.2 0 .2.1c0 .2-.2.3-.4.2c-.3-.1-.35-.45-.15-.65c.3-.3.75-.2.9.15c.2.45-.1.9-.55 1c-.6.1-1.05-.35-1-.95" fill="none" stroke-width=".12" stroke-linecap="round"/></g>
<g id="pr-he"><path d="M0 .8C-.9.1-.9-.6-.45-.75C-.2-.82 0-.6 0-.4C0-.6.2-.82.45-.75C.9-.6.9.1 0 .8z" stroke="none"/></g>
<g id="pr-pe"><circle r=".8" fill="none" stroke-width=".14"/><path d="M0-.8V.8M0 .1L-.57.57M0 .1L.57.57" fill="none" stroke-width=".14"/></g>
</defs>`;
const PRINTS = ["pr-fl", "pr-fe", "pr-sp", "pr-he", "pr-pe"];

/* ---------- the builder ---------- */
export function buildScene(stage, { reduced = false } = {}) {
  let W = 0, H = 0, model = null;
  const state = { p: -1, cut: 0, beat: -1, lite: false };

  function measure() {
    const probe = document.createElement("div");
    probe.style.cssText = "position:fixed;top:0;height:100lvh;width:0;visibility:hidden";
    document.body.appendChild(probe);
    const h = probe.getBoundingClientRect().height || innerHeight;
    probe.remove();
    return [document.documentElement.clientWidth || innerWidth, Math.max(h, innerHeight)];
  }

  function build() {
    [W, H] = measure();
    const portrait = H > W * 1.1;
    const sc = Math.max(0.55, Math.min(1.25, W / 1400));          // paper detail scale
    const ts = Math.max(0.42, Math.min(1.05, W / 1400));          // toy (sticker) scale
    const lay = rng(20260115);
    const layers = {}, F = { sky: 0.015, mtn: 0.04, land: 0.07, front: 0.12, leaves: 0 };
    const hOf = (k) => H * (1 + F[k] + 0.02);
    stage.innerHTML = "";

    /* ---- sky: wavy printed strips ---- */
    const sky = new Sheet(sc);
    const stripBottom = (portrait ? 0.6 : 0.64) * H, n = STRIPS.length;
    const prints = [];
    for (let i = 0; i < n; i++) {
      const y = -0.04 * H + (i * (stripBottom + 0.04 * H)) / n, amp = (10 + lay() * 14) * sc, waves = 1.2 + lay() * 1.6, ph = lay() * 6.28;
      const top = [];
      for (let x = -30; x <= W + 30; x += 10) top.push([x, y + amp * Math.sin((x / W) * 6.283 * waves + ph) + amp * 0.35 * Math.sin((x / W) * 6.283 * waves * 2.3 + ph * 1.7)]);
      const pts = top.concat([[W + 30, hOf("sky")], [-30, hOf("sky")]]);
      sky.piece(pts, STRIPS[i], { step: 11 * sc, plain: top.length });
      // prints sit in the visible part of this strip
      const yMid = y + (stripBottom / n) * 0.55, tone = lighten(STRIPS[i], 0.16), size = (14 + lay() * 6) * sc;
      let svg = "";
      for (let x = 20 + lay() * 60; x < W; x += (70 + lay() * 70) * sc) {
        const id = PRINTS[Math.floor(lay() * PRINTS.length)], yy = yMid + (lay() - 0.5) * (stripBottom / n) * 0.5;
        svg += `<use href="#${id}" fill="${tone}" stroke="${tone}" opacity=".55" transform="translate(${f1(x)} ${f1(yy)}) rotate(${Math.round(lay() * 360)}) scale(${f1(size)})"/>`;
      }
      sky.raw(svg);
      prints.push(svg);
    }
    // clouds drift on the beat
    const clouds = portrait ? [[0.12, 0.3, 0.32], [0.66, 0.2, 0.26]] : [[0.06, 0.4, 0.15], [0.6, 0.15, 0.13], [0.66, 0.44, 0.12]];
    clouds.forEach(([cx, cy, cw], i) => {
      const w = cw * W * (portrait ? 0.8 : 1), x = cx * W, y = cy * H, h = w * 0.34;
      sky.open(`data-drift="${i}"`);
      const bumps = (x0, y0, ww, hh) => { const pts = [[x0, y0 + hh]]; const k = 4; for (let j = 0; j < k; j++) { const bx = x0 + (ww * (j + 0.5)) / k, r = (ww / k) * 0.55; for (let a = Math.PI; a <= 2 * Math.PI + 0.01; a += Math.PI / 6) pts.push([bx + Math.cos(a) * r, y0 + hh * 0.45 + Math.sin(a) * r * (j % 2 ? 1.2 : 0.9)]); } pts.push([x0 + ww, y0 + hh]); return pts; };
      sky.piece(bumps(x - w * 0.05, y - h * 0.08, w * 1.1, h * 1.08), P.sky);
      sky.piece(bumps(x, y, w, h), P.cream);
      sky.close();
    });

    /* ---- mountains, GaiA dreaming, rainbow hills ---- */
    const mtn = new Sheet(sc);
    const zig = (cx, baseY, w, h, cols) => {
      cols.forEach((col, i) => {
        const k = 1 - i * (0.8 / cols.length), hw = (w / 2) * k, top = baseY - h * k, teeth = 7, amp = h * 0.035;
        const pts = [[cx - hw, baseY + H * 0.1]];
        for (let j = 0; j <= teeth; j++) { const t = j / teeth; pts.push([cx - hw + hw * t, baseY - (baseY - top) * t + (j % 2 ? -amp : amp) * (1 - t)]); }
        for (let j = 1; j <= teeth; j++) { const t = j / teeth; pts.push([cx + hw * t, top + (baseY - top) * t + (j % 2 ? -amp : amp) * t]); }
        pts.push([cx + hw, baseY + H * 0.1]);
        mtn.piece(pts, col, { step: 8 * sc });
      });
    };
    const mCols = ["#4e349c", "#5b2f80", "#a779c9", "#802c8e", "#4e349c"];
    if (portrait) { zig(0.16 * W, 0.74 * H, 0.62 * W, 0.24 * H, mCols); zig(0.86 * W, 0.73 * H, 0.6 * W, 0.22 * H, ["#802c8e", "#4e349c", "#a779c9", "#5b2f80"]); }
    else { zig(0.17 * W, 0.78 * H, 0.42 * W, 0.34 * H, mCols); zig(0.4 * W, 0.8 * H, 0.26 * W, 0.2 * H, ["#802c8e", "#a779c9", "#4e349c"]); zig(0.9 * W, 0.77 * H, 0.36 * W, 0.3 * H, ["#802c8e", "#4e349c", "#a779c9", "#5b2f80"]); }

    // GaiA: earth-brown, rainbow ribbon hair, flower crown, daisy earrings, leaf dress, peace pendant
    const gx = (portrait ? 0.5 : 0.6) * W, gy = (portrait ? 0.635 : 0.5) * H, hh = (portrait ? Math.min(0.09 * H, 0.2 * W) : 0.15 * H), hw = hh * 0.74;
    const ribW = hh * 0.13, spread = portrait ? Math.min(0.42 * W, hh * 3.2) : hh * 2.4;
    let hair = "";
    for (let side = -1; side <= 1; side += 2) for (let i = 0; i < 6; i++) {
      const col = RAINBOW[(i * 2 + (side > 0 ? 1 : 0)) % RAINBOW.length], o = (i + 1) / 6;
      const sx = gx + side * hw * 0.2 * o, sy = gy - hh * 0.5;
      const ex = gx + side * (hw * 0.55 + spread * o), ey = gy + hh * 1.9;
      const c1x = gx + side * (hw * 0.6 + spread * o * 0.4), c1y = gy - hh * (1.05 + o * 0.35);
      const c2x = ex + side * spread * 0.08, c2y = gy - hh * 0.2;
      const d = `M${f1(sx)} ${f1(sy)}C${f1(c1x)} ${f1(c1y)} ${f1(c2x)} ${f1(c2y)} ${f1(ex)} ${f1(ey)}`;
      hair += `<path d="${d}" fill="none" stroke="${SHADOW}" stroke-width="${f1(ribW)}" transform="translate(${f1(2 * sc)} ${f1(4 * sc)})"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${f1(ribW)}"/>`;
    }
    mtn.raw(hair);
    // leaf dress and neck
    for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (i - 4) * 0.32; mtn.piece(leafPts(gx, gy + hh * 1.05, hh * 0.9, hh * 0.22, a + Math.PI), [P.leaf, P.lime, P.teal][i % 3]); }
    mtn.piece([[gx - hw * 0.26, gy + hh * 0.3], [gx + hw * 0.26, gy + hh * 0.3], [gx + hw * 0.3, gy + hh * 0.95], [gx - hw * 0.3, gy + hh * 0.95]], darken(P.earth, 0.08));
    mtn.piece(ellipsePts(gx, gy, hw / 2, hh / 2, 0, 44), P.earth);
    // peace pendant
    const pr = hh * 0.11, py = gy + hh * 0.92;
    mtn.piece(ellipsePts(gx, py, pr, pr, 0, 24), P.gold);
    mtn.raw(`<g stroke="${INK}" stroke-width="${f1(pr * 0.16)}" fill="none" stroke-linecap="round"><circle cx="${f1(gx)}" cy="${f1(py)}" r="${f1(pr * 0.62)}"/><path d="M${f1(gx)} ${f1(py - pr * 0.62)}V${f1(py + pr * 0.62)}M${f1(gx)} ${f1(py + pr * 0.1)}L${f1(gx - pr * 0.44)} ${f1(py + pr * 0.44)}M${f1(gx)} ${f1(py + pr * 0.1)}L${f1(gx + pr * 0.44)} ${f1(py + pr * 0.44)}"/></g>`);
    // face: brows, eyes (closed while she dreams, open at the important moment), nose, lips, cheeks
    const ey = gy - hh * 0.04, ex = hw * 0.19, eW = hw * 0.15, lw = f1(Math.max(1.2, hh * 0.018));
    const brown = darken(P.earth, 0.55);
    mtn.raw(`<g fill="none" stroke="${brown}" stroke-width="${lw}" stroke-linecap="round">
      <path d="M${f1(gx - ex - eW)} ${f1(ey - hh * 0.1)}Q${f1(gx - ex)} ${f1(ey - hh * 0.16)} ${f1(gx - ex + eW)} ${f1(ey - hh * 0.1)}"/>
      <path d="M${f1(gx + ex - eW)} ${f1(ey - hh * 0.1)}Q${f1(gx + ex)} ${f1(ey - hh * 0.16)} ${f1(gx + ex + eW)} ${f1(ey - hh * 0.1)}"/>
      <path d="M${f1(gx)} ${f1(ey)}Q${f1(gx - hw * 0.05)} ${f1(gy + hh * 0.12)} ${f1(gx + hw * 0.02)} ${f1(gy + hh * 0.14)}"/></g>
      <g class="eyes-closed" fill="none" stroke="${INK}" stroke-width="${lw}" stroke-linecap="round">
      <path d="M${f1(gx - ex - eW)} ${f1(ey)}Q${f1(gx - ex)} ${f1(ey + hh * 0.06)} ${f1(gx - ex + eW)} ${f1(ey)}"/>
      <path d="M${f1(gx + ex - eW)} ${f1(ey)}Q${f1(gx + ex)} ${f1(ey + hh * 0.06)} ${f1(gx + ex + eW)} ${f1(ey)}"/>
      ${[-1, 1].map((s) => [0.2, 0.5, 0.8].map((t) => { const x = gx + s * ex - eW + 2 * eW * t, y = ey + hh * 0.045 * Math.sin(Math.PI * t); return `<path d="M${f1(x)} ${f1(y)}l${f1((t - 0.5) * hh * 0.03)} ${f1(hh * 0.035)}"/>`; }).join("")).join("")}</g>
      <g class="eyes-open">${[-1, 1].map((s) => `<path d="M${f1(gx + s * ex - eW)} ${f1(ey)}Q${f1(gx + s * ex)} ${f1(ey - hh * 0.07)} ${f1(gx + s * ex + eW)} ${f1(ey)}Q${f1(gx + s * ex)} ${f1(ey + hh * 0.05)} ${f1(gx + s * ex - eW)} ${f1(ey)}z" fill="${P.cream}" stroke="${INK}" stroke-width="${lw}"/><circle cx="${f1(gx + s * ex)}" cy="${f1(ey - hh * 0.005)}" r="${f1(hh * 0.035)}" fill="${P.teal}"/><circle cx="${f1(gx + s * ex)}" cy="${f1(ey - hh * 0.005)}" r="${f1(hh * 0.016)}" fill="${INK}"/>`).join("")}</g>
      <path d="M${f1(gx - hw * 0.12)} ${f1(gy + hh * 0.26)}Q${f1(gx)} ${f1(gy + hh * 0.22)} ${f1(gx + hw * 0.12)} ${f1(gy + hh * 0.26)}Q${f1(gx)} ${f1(gy + hh * 0.33)} ${f1(gx - hw * 0.12)} ${f1(gy + hh * 0.26)}z" fill="${P.poppy}"/>
      <circle cx="${f1(gx - hw * 0.3)}" cy="${f1(gy + hh * 0.12)}" r="${f1(hh * 0.06)}" fill="${P.pink}" opacity=".85"/><circle cx="${f1(gx + hw * 0.3)}" cy="${f1(gy + hh * 0.12)}" r="${f1(hh * 0.06)}" fill="${P.pink}" opacity=".85"/>`);
    // daisy earrings and the flower crown
    const daisy = (sh, x, y, r, petal = P.cream, mid = P.gold) => { for (let k = 0; k < 8; k++) sh.piece(leafPts(x, y, r, r * 0.3, (k * Math.PI) / 4), petal, { step: 4 * sc, jit: 0.5 * sc, sh: 1.4 }); sh.piece(ellipsePts(x, y, r * 0.32, r * 0.32, 0, 14), mid, { step: 4 * sc, jit: 0.4 * sc, sh: 1.2 }); };
    daisy(mtn, gx - hw * 0.52, gy + hh * 0.18, hh * 0.08); daisy(mtn, gx + hw * 0.52, gy + hh * 0.18, hh * 0.08);
    for (let k = 0; k < 9; k++) { const a = Math.PI + (k / 8) * Math.PI, x = gx + Math.cos(a) * hw * 0.55, y = gy - hh * 0.12 + Math.sin(a) * hh * 0.5; const c = [P.poppy, P.gold, P.pink, P.cream, P.tangerine, P.lilac][k % 6]; daisy(mtn, x, y, hh * (0.09 + (k % 2) * 0.03), c, k % 2 ? P.gold : P.magenta); }
    // rainbow hills in front of her
    const hill = (cx, baseY, rx, ry, cols) => cols.forEach((col, i) => { const k = 1 - i * 0.13; mtn.piece(ellipsePts(cx, baseY, rx * k, ry * k, 0, 36, Math.PI, 2 * Math.PI).concat([[cx + rx * k, baseY], [cx + rx * k, baseY + H * 0.2], [cx - rx * k, baseY + H * 0.2]]), col, { step: 10 * sc, plain: 37 }); });
    if (portrait) { hill(0.1 * W, 0.84 * H, 0.46 * W, 0.13 * H, [P.teal, P.lime, P.gold, P.tangerine, P.poppy]); hill(0.92 * W, 0.83 * H, 0.42 * W, 0.12 * H, [P.magenta, P.pink, P.lilac, P.sky]); hill(0.5 * W, 0.86 * H, 0.5 * W, 0.14 * H, [P.leaf, P.lime, P.gold, P.tangerine, P.pink, P.magenta]); }
    else { hill(0.08 * W, 0.86 * H, 0.2 * W, 0.2 * H, [P.teal, P.lime, P.gold, P.tangerine, P.poppy]); hill(0.95 * W, 0.84 * H, 0.2 * W, 0.2 * H, [P.magenta, P.pink, P.lilac, P.sky]); hill(0.6 * W, 0.88 * H, 0.27 * W, 0.26 * H, [P.leaf, P.lime, P.gold, P.tangerine, P.pink, P.magenta, P.plum]); }

    /* ---- land: river, meadow, camp, road ---- */
    const land = new Sheet(sc);
    const scallop = (y, r, fill) => { const pts = [[-20, hOf("land")]]; for (let x = -20; x < W + 20; x += r * 2) for (let a = Math.PI; a <= 2 * Math.PI + 0.01; a += Math.PI / 8) pts.push([x + r + Math.cos(a) * r, y + Math.sin(a) * r * 0.7]); const k = pts.length; pts.push([W + 20, hOf("land")]); land.piece(pts.slice(1, k).concat([pts[k], pts[0]]), fill, { step: 7 * sc, plain: k - 1 }); };
    scallop((portrait ? 0.855 : 0.875) * H, 18 * sc, P.cobalt); scallop((portrait ? 0.865 : 0.885) * H, 14 * sc, P.sky);
    const meadowY = (portrait ? 0.885 : 0.905) * H;
    [[meadowY, P.teal], [meadowY + 0.012 * H, P.leaf], [meadowY + 0.03 * H, darken(P.leaf, 0.15)]].forEach(([y, col], i) => {
      const pts = [[-20, hOf("land")]];
      for (let x = -20; x <= W + 20; x += 14 * sc) pts.push([x, y + ((x / (14 * sc)) % 2 ? -6 : 3) * sc * (1 + i * 0.3)]);
      const k = pts.length;
      pts.push([W + 20, hOf("land")]);
      land.piece(pts.slice(1, k).concat([pts[k], pts[0]]), col, { step: 7 * sc, plain: k - 1 });
    });
    const groundY = (portrait ? 0.93 : 0.935) * H;
    let landTop = "";
    land.piece(ellipsePts(portrait ? 0.5 * W : 0.66 * W, groundY + 6 * ts, portrait ? 0.56 * W : 0.36 * W, 0.04 * H, 0, 60), darken(P.leaf, 0.38), { step: 9 * sc });
    // little paper pines
    const pine = (x, baseY, h, col) => { for (let k = 0; k < 3; k++) { const w = h * (0.42 - k * 0.1), y = baseY - k * h * 0.28; land.piece([[x - w, y], [x + w, y], [x, y - h * 0.45]], k ? lighten(col, k * 0.08) : col, { step: 6 * sc }); } land.piece([[x - h * 0.04, baseY + h * 0.12], [x + h * 0.04, baseY + h * 0.12], [x + h * 0.04, baseY], [x - h * 0.04, baseY]], P.earth, { step: 5 * sc }); };
    (portrait ? [[0.04, 0.9, 0.05], [0.97, 0.9, 0.05]] : [[0.14, 0.915, 0.07], [0.2, 0.92, 0.05], [0.975, 0.92, 0.06]]).forEach(([x, y, h]) => pine(x * W, y * H, h * H, darken(P.leaf, 0.2)));

    // the camp: geodome, campfire logs, tent, bunting (stickers: flat, bold, thick dark outlines)
    const camp = portrait
      ? { dome: [0.79, 0.36], park: [0.34], fire: [0.555], tent: [0.1, 0.15] }
      : { dome: [0.75, 0.21], park: [0.46], fire: [0.585], tent: [0.905, 0.065] };
    const strokeW = f1(Math.max(2, 4.2 * ts));
    const domeW = Math.min(camp.dome[1] * W, 360 * ts), domeH = domeW * 0.52, dcx = camp.dome[0] * W, dby = groundY;
    const ring = [0, 0.383, 0.707, 0.924, 1].map((t) => [t, Math.cos(Math.asin(t))]);
    const segs = [6, 5, 4, 3];
    const pt = (r, u) => [dcx + (u - 0.5) * domeW * ring[r][1], dby - domeH * ring[r][0]];
    let dome = `<g stroke="${INK}" stroke-width="${strokeW}" stroke-linejoin="round">`, ci = 0;
    const tri = (A, B, C) => { dome += `<path d="M${f1(A[0])} ${f1(A[1])}L${f1(B[0])} ${f1(B[1])}L${f1(C[0])} ${f1(C[1])}Z" fill="${DOME[(ci++ * 5) % 6]}"/>`; };
    segs.forEach((n, r) => {
      const B = (k) => pt(r, k / n);
      if (r === segs.length - 1) { for (let k = 0; k < n; k++) tri(B(k), B(k + 1), [dcx, dby - domeH]); return; }
      const T = (k) => pt(r + 1, k / (n - 1));
      for (let k = 0; k < n; k++) { tri(B(k), B(k + 1), T(k)); if (k < n - 1) tri(B(k + 1), T(k + 1), T(k)); }
    });
    const dw = domeW * 0.17, dh = domeH * 0.4, dx0 = dcx - dw / 2;
    const doorD = `M${f1(dx0)} ${f1(dby)}V${f1(dby - dh + dw / 2)}A${f1(dw / 2)} ${f1(dw / 2)} 0 0 1 ${f1(dx0 + dw)} ${f1(dby - dh + dw / 2)}V${f1(dby)}Z`;
    dome += `<path d="${doorD}" fill="${P.plum}"/>`;
    const topY = dby - domeH, poleH = domeH * 0.3;
    dome += `<path d="M${f1(dcx)} ${f1(topY)}V${f1(topY - poleH)}" fill="none"/><path d="M${f1(dcx)} ${f1(topY - poleH)}L${f1(dcx + poleH * 0.75)} ${f1(topY - poleH * 0.78)}L${f1(dcx)} ${f1(topY - poleH * 0.56)}Z" fill="${P.poppy}"/>`;
    dome += "</g>";
    landTop += dome;
    const fx = camp.fire[0] * W, logW = 70 * ts;
    landTop += (`<g stroke="${INK}" stroke-width="${f1(Math.max(1.5, 3 * ts))}"><rect x="${f1(fx - logW / 2)}" y="${f1(groundY - 10 * ts)}" width="${f1(logW)}" height="${f1(12 * ts)}" rx="${f1(5 * ts)}" fill="${P.earth}" transform="rotate(14 ${f1(fx)} ${f1(groundY)})"/><rect x="${f1(fx - logW / 2)}" y="${f1(groundY - 10 * ts)}" width="${f1(logW)}" height="${f1(12 * ts)}" rx="${f1(5 * ts)}" fill="${darken(P.earth, 0.2)}" transform="rotate(-14 ${f1(fx)} ${f1(groundY)})"/></g>`);
    const tw = camp.tent[1] * W, tcx = camp.tent[0] * W, th = tw * 0.92;
    landTop += (`<g stroke="${INK}" stroke-width="${strokeW}" stroke-linejoin="round"><path d="M${f1(tcx - tw / 2)} ${f1(groundY)}L${f1(tcx)} ${f1(groundY - th)}L${f1(tcx + tw / 2)} ${f1(groundY)}Z" fill="#2f9fe0"/><path d="M${f1(tcx)} ${f1(groundY - th * 0.62)}Q${f1(tcx - tw * 0.08)} ${f1(groundY - th * 0.2)} ${f1(tcx - tw * 0.12)} ${f1(groundY)}L${f1(tcx + tw * 0.06)} ${f1(groundY)}Q${f1(tcx + tw * 0.02)} ${f1(groundY - th * 0.25)} ${f1(tcx)} ${f1(groundY - th * 0.62)}Z" fill="${INK}"/></g>`);
    if (!portrait) {
      let bunt = `<g stroke="${INK}" stroke-width="${f1(Math.max(1.5, 3 * ts))}" stroke-linejoin="round">`;
      for (let k = 0; k < 4; k++) { const bx = tcx + tw * 0.65 + k * tw * 0.42, s = tw * (0.34 - k * 0.04); bunt += `<path d="M${f1(bx - s / 2)} ${f1(groundY)}L${f1(bx)} ${f1(groundY - s * 0.9)}L${f1(bx + s / 2)} ${f1(groundY)}Z" fill="${[P.poppy, P.gold, P.magenta, P.plum][k]}"/>`; }
      landTop += bunt + "</g>";
    }

    // the road: from beyond the top of the sheet, winding down to the camp
    const park = [camp.park[0] * W, groundY - 4 * ts];
    const way = (portrait
      ? [[0.55, -0.08], [0.5, 0.1], [0.74, 0.27], [0.84, 0.44], [0.5, 0.5], [0.16, 0.56], [0.08, 0.72], [0.2, 0.86]]
      : [[0.56, -0.08], [0.64, 0.12], [0.76, 0.27], [0.85, 0.45], [0.7, 0.62], [0.42, 0.645], [0.26, 0.74], [0.32, 0.86]]).map(([x, y]) => [x * W, y * H]).concat([park]);
    const roadD = catmull(way), roadW = Math.max(14, 30 * ts);
    landTop = `<path id="road" d="${roadD}" fill="none" stroke="${P.cream}" stroke-width="${f1(roadW + 6 * ts)}" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${roadD}" fill="none" stroke="#3a1d5e" stroke-width="${f1(roadW)}" stroke-linecap="round" stroke-linejoin="round"/>
      <path class="road-dash" d="${roadD}" fill="none" stroke-width="${f1(Math.max(2, 3.5 * ts))}" stroke-dasharray="${f1(16 * ts)} ${f1(14 * ts)}" stroke-linecap="round"/>` + landTop;

    /* ---- front: big flowers, mushrooms, ferns ---- */
    const front = new Sheet(sc), fh = hOf("front");
    const flower = (x, y, r, petals, pc, cc, k) => {
      front.open(`data-sway="${k}" style="transform-origin:${f1(x)}px ${f1(fh)}px"`);
      front.raw(`<path d="M${f1(x)} ${f1(y)}Q${f1(x + r * 0.2)} ${f1((y + fh) / 2)} ${f1(x)} ${f1(fh + 10)}" fill="none" stroke="${darken(P.leaf, 0.1)}" stroke-width="${f1(Math.max(3, r * 0.12))}"/>`);
      front.piece(leafPts(x, y + r * 2.2, r * 1.3, r * 0.34, -0.5), P.leaf); front.piece(leafPts(x, y + r * 2.9, r * 1.2, r * 0.3, Math.PI + 0.5), P.lime);
      for (let i = 0; i < petals; i++) front.piece(leafPts(x, y, r, r * (petals > 10 ? 0.22 : 0.42), (i * 2 * Math.PI) / petals), i % 2 ? pc : lighten(pc, 0.12), { step: 5 * sc });
      front.piece(ellipsePts(x, y, r * 0.34, r * 0.34, 0, 18), cc, { step: 5 * sc });
      front.piece(ellipsePts(x, y, r * 0.16, r * 0.16, 0, 12), lighten(cc, 0.3), { step: 4 * sc });
      front.close();
    };
    const mush = (x, baseY, r) => {
      front.piece([[x - r * 0.2, baseY], [x + r * 0.2, baseY], [x + r * 0.16, baseY - r * 0.9], [x - r * 0.16, baseY - r * 0.9]], P.cream);
      front.piece(ellipsePts(x, baseY - r * 0.85, r, r * 0.7, 0, 30, Math.PI, 2 * Math.PI), P.poppy);
      for (let i = 0; i < 4; i++) front.piece(ellipsePts(x + (i - 1.5) * r * 0.45, baseY - r * (1.12 + (i % 2) * 0.22), r * 0.11, r * 0.09, 0, 12), P.cream, { step: 3 * sc, sh: 1 });
    };
    const fern = (x, baseY, h, lean, col) => { for (let i = 0; i < 7; i++) { const t = i / 7, yy = baseY - h * t, xx = x + lean * h * t * t; front.piece(leafPts(xx, yy, h * 0.28 * (1 - t * 0.6), h * 0.06, -Math.PI / 2 - 0.9 + lean), col, { step: 5 * sc }); front.piece(leafPts(xx, yy, h * 0.28 * (1 - t * 0.6), h * 0.06, -Math.PI / 2 + 0.9 + lean), lighten(col, 0.1), { step: 5 * sc }); } };
    const R0 = (portrait ? 0.075 : 0.042) * W;
    const fl = portrait
      ? [[0.04, 0.985, 1.0, 12, P.poppy, P.gold], [0.15, 1.04, 0.8, 8, P.pink, P.cream], [0.84, 1.0, 0.9, 14, P.cream, P.gold], [0.97, 1.05, 1.1, 8, P.tangerine, P.magenta]]
      : [[0.03, 0.96, 1.1, 12, P.poppy, P.gold], [0.09, 1.01, 0.8, 8, P.pink, P.cream], [0.16, 0.99, 0.95, 16, P.cream, P.gold], [0.86, 1.0, 0.85, 8, P.lilac, P.gold], [0.92, 0.95, 1.15, 12, P.tangerine, P.magenta], [0.985, 1.02, 0.9, 16, P.cream, P.poppy]];
    if (!portrait) { fern(0.21 * W, fh, 0.2 * H, 0.15, P.leaf); fern(0.8 * W, fh, 0.18 * H, -0.2, P.teal); mush(0.12 * W, fh - 0.03 * H, 0.03 * W); mush(0.95 * W, fh - 0.05 * H, 0.022 * W); }
    else { fern(0.28 * W, fh, 0.12 * H, 0.2, P.leaf); mush(0.7 * W, fh - 0.025 * H, 0.05 * W); }
    fl.forEach(([x, y, k, n, pc, cc], i) => flower(x * W, y * H, R0 * k, n, pc, cc, i));

    /* ---- leaves hanging in from the top corners ---- */
    const leaves = new Sheet(sc), LH = H * 0.3;
    const vine = (x0, dir, len, k) => {
      leaves.open(`data-sway="${100 + k}" style="transform-origin:${f1(x0)}px 0px"`);
      leaves.raw(`<path d="M${f1(x0)} -4Q${f1(x0 + dir * len * 0.2)} ${f1(len * 0.5)} ${f1(x0 + dir * len * 0.1)} ${f1(len)}" fill="none" stroke="${darken(P.leaf, 0.15)}" stroke-width="${f1(3 * sc)}"/>`);
      for (let i = 1; i < 6; i++) { const t = i / 6, x = x0 + dir * len * 0.2 * Math.sin(Math.PI * t) * 0.9, y = len * t; leaves.piece(leafPts(x, y, len * 0.24, len * 0.07, Math.PI / 2 + (i % 2 ? -1 : 1) * 1.0), [P.leaf, P.lime, P.teal][i % 3], { step: 5 * sc }); }
      leaves.close();
    };
    const vl = Math.min(LH * 0.9, (portrait ? 0.22 : 0.16) * W);
    vine(0.02 * W, 1, vl, 0); vine(0.07 * W, 1, vl * 0.7, 1); vine(0.985 * W, -1, vl, 2); if (portrait) vine(0.93 * W, -1, vl * 0.75, 3);
    leaves.piece(ellipsePts(0.04 * W, vl * 0.55, vl * 0.12, vl * 0.12, 0, 16), P.pink); leaves.piece(ellipsePts(0.96 * W, vl * 0.5, vl * 0.12, vl * 0.12, 0, 16), P.poppy);

    /* ---- mount the layers ---- */
    const mount = (key, sheet, h, extraDefs = "", after = "") => {
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("class", "layer layer--" + key);
      svg.setAttribute("viewBox", `0 0 ${W} ${f1(h)}`); svg.setAttribute("width", W); svg.setAttribute("height", f1(h));
      svg.innerHTML = extraDefs + Array.from({ length: CUTS }, (_, k) => `<g class="cut c${k}">${sheet.render(k, key)}</g>`).join("") + after;
      svg.dataset.cut = "0";
      stage.appendChild(svg);
      layers[key] = svg;
      return svg;
    };
    mount("sky", sky, hOf("sky"), PRINT_DEFS);
    const sunEl = addSun(stage, portrait ? [0.84 * W, 0.12 * H, 0.085 * W] : [0.865 * W, 0.155 * H, 0.07 * H], sc);
    mount("mtn", mtn, hOf("mtn"));
    mount("land", land, hOf("land"), "", landTop);
    mount("front", front, fh);
    mount("leaves", leaves, LH);
    const tint = div(stage, "tint"), glow = div(stage, "glow");
    glow.style.cssText = `left:${f1(fx - H * 0.3)}px;top:${f1(groundY - H * 0.3)}px;width:${f1(H * 0.6)}px;height:${f1(H * 0.6)}px`;
    const moonEl = addMoon(stage, portrait ? [0.78 * W, 0.15 * H, 0.09 * W] : [0.24 * W, 0.15 * H, 0.06 * H], sc);
    const stars = addStars(stage, portrait ? [[0.06, 0.2], [0.13, 0.32], [0.9, 0.36], [0.7, 0.06]] : [[0.07, 0.12], [0.09, 0.36], [0.06, 0.5], [0.48, 0.08], [0.56, 0.3]], W, H, sc);
    const flame = addFlame(stage, fx, groundY, ts);
    const door = svgEl(stage, "doorglow", W, H, `<path d="${doorD}" fill="#ffd36b" stroke="${INK}" stroke-width="${strokeW}"/>`, 0, 0);
    const flies = addFireflies(stage, W, H, portrait);
    const plane = addPlane(stage, portrait ? [0.62 * W, 0.2 * H] : [0.78 * W, 0.3 * H], ts);
    const camper = addCamper(stage, ts);
    div(stage, "fibre").style.backgroundImage = `url(${fibreTexture()})`;

    const road = layers.land.querySelector("#road");
    const total = road.getTotalLength();
    // where the hero shot starts: on the phone a little further down, clear of the nav
    const spot = portrait ? [0.62 * W, 0.19 * H] : way[1];
    let best = 1e9, L0 = 0;
    for (let L = 0; L <= total; L += total / 400) { const q = road.getPointAtLength(L), d = Math.hypot(q.x - spot[0], q.y - spot[1]); if (d < best) { best = d; L0 = L; } }
    model = { door, layers, F, road, total, L0, sunEl, moonEl, stars, flame, flies, plane, camper, tint, glow, sways: [...stage.querySelectorAll("[data-sway]")], drifts: [...stage.querySelectorAll("[data-drift]")], spin: 0, lastL: -1 };
    state.p = -1;
  }

  /* ---------- per frame: smooth things ---------- */
  function update(p) {
    if (!model) return;
    const m = model;
    const still = reduced;
    const pp = still ? 0 : p;
    for (const [k, svg] of Object.entries(m.layers)) svg.style.transform = `translate3d(0,${f1(-m.F[k] * pp * H)}px,0)`;
    // GaiA's camper, perfectly smooth along the road
    const drive = still ? 1 : ease(clamp01((p - 0.03) / 0.9));
    const L = m.L0 + (m.total - m.L0) * drive;
    const q = m.road.getPointAtLength(L), q2 = m.road.getPointAtLength(Math.min(m.total, L + 6)), q1 = m.road.getPointAtLength(Math.max(0, L - 6));
    let ang = Math.atan2(q2.y - q1.y, q2.x - q1.x) * 180 / Math.PI, flip = 1;
    if (Math.abs(ang) > 90) { flip = -1; ang = ang > 0 ? ang - 180 : ang + 180; }
    if (L >= m.total - 1) { ang = 0; flip = 1; }
    ang = Math.max(-16, Math.min(16, ang));
    const yLand = -m.F.land * pp * H;
    m.camper.el.style.transform = `translate3d(${f1(q.x)}px,${f1(q.y + yLand)}px,0) rotate(${f1(ang)}deg) scaleX(${flip})`;
    if (m.lastL >= 0) m.spin += (L - m.lastL) * 4.2;
    m.lastL = L;
    for (const w of m.camper.wheels) w.setAttribute("transform", `rotate(${f1(m.spin % 360)})`);
    m.flame.style.transform = `translate3d(0,${f1(yLand)}px,0)`;
    m.glow.style.transform = `translate3d(0,${f1(yLand)}px,0)`;
    m.door.style.transform = `translate3d(0,${f1(yLand)}px,0)`;
    // day into night
    const night = still ? 0 : smooth(0.58, 0.8, p);
    m.tint.style.opacity = f1(night * 0.86);
    m.tint.style.visibility = night > 0.005 ? "visible" : "hidden";
    stage.classList.toggle("is-night", night > 0.5);
    m.sunEl.classList.toggle("away", night > 0.12);
    m.moonEl.classList.toggle("in", night > 0.45);
    m.stars.forEach((s, i) => s.classList.toggle("in", night > 0.5 + i * 0.07));
    const lit = !still && p > 0.8;
    m.flame.classList.toggle("lit", lit);
    m.glow.classList.toggle("lit", lit);
    m.door.classList.toggle("lit", night > 0.55);
    m.flies.classList.toggle("on", night > 0.65);
    m.camper.el.classList.toggle("lamps", night > 0.5);
    const k = 0.86 * night;
    if (Math.abs(k - (m.camper.k ?? -1)) > 0.008) {
      m.camper.k = k;
      const t = [0.376, 0.361, 0.69].map((c) => f1((1 - k * (1 - c)) * 100) / 100);
      m.camper.mat.setAttribute("values", `${t[0]} 0 0 0 0 0 ${t[1]} 0 0 0 0 0 ${t[2]} 0 0 0 0 0 1 0`);
      if (k > 0.01) m.camper.body.setAttribute("filter", "url(#campNight)"); else m.camper.body.removeAttribute("filter");
    }
    m.layers.mtn.classList.toggle("awake", !still && p > 0.9);
    m.plane.classList.toggle("in", !still && p > 0.88);
  }

  /* ---------- 7 poses a second: cuts cycle, flowers sway ---------- */
  function tick(time) {
    if (!model || reduced) return;
    const beat = Math.floor((time / 1000) * FPS);
    if (beat === state.beat) return;
    state.beat = beat;
    const cut = String(beat % CUTS);
    // on a struggling device only the near paper breathes; the big back sheets hold still
    for (const [k, svg] of Object.entries(model.layers)) svg.dataset.cut = state.lite && (k === "sky" || k === "land") ? "0" : cut;
    model.flame.dataset.cut = cut;
    model.sways.forEach((g, i) => { g.style.transform = `rotate(${f1(Math.sin(beat * 0.55 + i * 1.7) * (i >= 100 ? 1.5 : 2.6))}deg)`; });
    model.drifts.forEach((g, i) => { g.setAttribute("transform", `translate(${f1(Math.sin(beat * 0.05 + i * 2) * 18)} 0)`); });
    model.flies.querySelectorAll("i").forEach((f, i) => { f.style.transform = `translate(${f1(Math.sin(beat * 0.3 + i) * 14)}px,${f1(Math.cos(beat * 0.23 + i * 1.3) * 10)}px)`; });
  }

  build();
  let lastW = W;
  addEventListener("resize", () => {
    const [w, h] = measure();
    if (Math.abs(w - lastW) > 40 || (h > H * 1.25)) { lastW = w; build(); update(Math.max(0, state.p)); }
  });

  return {
    update(p) { state.p = p; update(p); },
    tick,
    get size() { return [W, H]; },
    set lite(v) { state.lite = !!v; },
    get lite() { return state.lite; },
    rebuild() { const t = performance.now(); build(); update(Math.max(0, state.p)); return performance.now() - t; },
  };
}

/* ---------- pieces that live outside the layers ---------- */
function div(parent, cls) { const d = document.createElement("div"); d.className = cls; parent.appendChild(d); return d; }
function svgEl(parent, cls, w, h, inner, x, y) {
  const wrap = div(parent, cls);
  wrap.style.cssText = `left:${f1(x)}px;top:${f1(y)}px;width:${f1(w)}px;height:${f1(h)}px`;
  wrap.innerHTML = `<svg viewBox="0 0 ${f1(w)} ${f1(h)}" width="${f1(w)}" height="${f1(h)}" overflow="visible">${inner}</svg>`;
  return wrap;
}
function addSun(stage, [cx, cy, r], sc) {
  const s = r * 2.8, c = s / 2, sh = new Sheet(sc);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, a1 = a - 0.13, a2 = a + 0.13, ro = r * (i % 2 ? 1.32 : 1.5); sh.piece([[c + Math.cos(a1) * r * 0.9, c + Math.sin(a1) * r * 0.9], [c + Math.cos(a) * ro, c + Math.sin(a) * ro], [c + Math.cos(a2) * r * 0.9, c + Math.sin(a2) * r * 0.9]], P.tangerine, { step: 5 * sc }); }
  sh.piece(ellipsePts(c, c, r, r, 0, 40), P.gold);
  const e = r * 0.32, lw = f1(Math.max(1.4, r * 0.05));
  sh.raw(`<g stroke="${INK}" stroke-width="${lw}" stroke-linecap="round" fill="none">
    <ellipse cx="${f1(c - e)}" cy="${f1(c - r * 0.12)}" rx="${f1(r * 0.14)}" ry="${f1(r * 0.1)}" fill="${P.cream}"/><ellipse cx="${f1(c + e)}" cy="${f1(c - r * 0.12)}" rx="${f1(r * 0.14)}" ry="${f1(r * 0.1)}" fill="${P.cream}"/>
    <circle cx="${f1(c - e)}" cy="${f1(c - r * 0.12)}" r="${f1(r * 0.05)}" fill="${INK}"/><circle cx="${f1(c + e)}" cy="${f1(c - r * 0.12)}" r="${f1(r * 0.05)}" fill="${INK}"/>
    <path d="M${f1(c)} ${f1(c - r * 0.05)}q${f1(-r * 0.08)} ${f1(r * 0.16)} ${f1(r * 0.02)} ${f1(r * 0.18)}"/>
    <path d="M${f1(c - r * 0.3)} ${f1(c + r * 0.3)}Q${f1(c)} ${f1(c + r * 0.55)} ${f1(c + r * 0.3)} ${f1(c + r * 0.3)}"/></g>
    <circle cx="${f1(c - r * 0.52)}" cy="${f1(c + r * 0.18)}" r="${f1(r * 0.14)}" fill="${P.pink}"/><circle cx="${f1(c + r * 0.52)}" cy="${f1(c + r * 0.18)}" r="${f1(r * 0.14)}" fill="${P.pink}"/>`);
  // a dove, flying past
  const dx = c + r * 0.9, dy = c + r * 0.55;
  sh.piece([[dx, dy], [dx + r * 0.5, dy - r * 0.1], [dx + r * 0.75, dy - r * 0.32], [dx + r * 0.55, dy], [dx + r * 0.95, dy + r * 0.05], [dx + r * 0.4, dy + r * 0.2]], P.cream, { step: 4 * sc });
  sh.piece([[dx + r * 0.2, dy - r * 0.02], [dx + r * 0.32, dy - r * 0.4], [dx + r * 0.48, dy - r * 0.05]], lighten(P.lilac, 0.55), { step: 4 * sc });
  const el = svgEl(stage, "sun", s, s, `<g class="cut c0">${sh.render(0, "sun")}</g>`, cx - c, cy - c);
  return el;
}
function addMoon(stage, [cx, cy, r], sc) {
  const s = r * 2.6, c = s / 2, sh = new Sheet(sc), lw = f1(Math.max(1.4, r * 0.05));
  const rim = []; for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2, rr = r * (1.08 + (i % 2 ? 0.05 : 0)); rim.push([c + Math.cos(a) * rr, c + Math.sin(a) * rr]); }
  sh.piece(rim, P.lilac, { step: 4 * sc }); sh.piece(ellipsePts(c, c, r * 0.98, r * 0.98, 0, 40), P.cream);
  sh.raw(`<g stroke="${darken(P.earth, 0.4)}" stroke-width="${lw}" stroke-linecap="round" fill="none"><path d="M${f1(c - r * 0.48)} ${f1(c - r * 0.08)}q${f1(r * 0.17)} ${f1(-r * 0.12)} ${f1(r * 0.34)} 0"/><path d="M${f1(c + r * 0.14)} ${f1(c - r * 0.08)}q${f1(r * 0.17)} ${f1(-r * 0.12)} ${f1(r * 0.34)} 0"/><path d="M${f1(c - r * 0.25)} ${f1(c + r * 0.32)}Q${f1(c)} ${f1(c + r * 0.5)} ${f1(c + r * 0.25)} ${f1(c + r * 0.32)}"/></g>
    <circle cx="${f1(c - r * 0.5)}" cy="${f1(c + r * 0.18)}" r="${f1(r * 0.13)}" fill="${P.pink}"/><circle cx="${f1(c + r * 0.5)}" cy="${f1(c + r * 0.18)}" r="${f1(r * 0.13)}" fill="${P.pink}"/>
    <circle cx="${f1(c - r * 0.2)}" cy="${f1(c - r * 0.55)}" r="${f1(r * 0.08)}" fill="${darken(P.cream, 0.12)}"/><circle cx="${f1(c + r * 0.36)}" cy="${f1(c - r * 0.45)}" r="${f1(r * 0.06)}" fill="${darken(P.cream, 0.12)}"/>`);
  const el = svgEl(stage, "moon", s, s, `<line x1="${f1(c)}" y1="${f1(-cy - s)}" x2="${f1(c)}" y2="${f1(c - r * 1.1)}" class="thread"/><g class="cut c0">${sh.render(0, "moon")}</g>`, cx - c, cy - c);
  return el;
}
function addStars(stage, spots, W, H, sc) {
  return spots.map(([x, y], i) => {
    const r = (10 + (i % 3) * 4) * Math.max(0.7, sc), s = r * 2.6, c = s / 2, sh = new Sheet(sc);
    sh.piece(starPts(c, c, r), i % 2 ? P.gold : P.cream, { step: 3 * sc, jit: 0.5 * sc, sh: 1.6 });
    return svgEl(stage, "star", s, s, `<line x1="${f1(c)}" y1="${f1(-y * H - 40)}" x2="${f1(c)}" y2="${f1(c - r)}" class="thread"/>${sh.render(0, "star" + i)}`, x * W - c, y * H - c);
  });
}
function addFlame(stage, fx, gy, ts) {
  const w = 60 * ts, h = 90 * ts, sc = Math.max(0.6, ts);
  let cuts = "";
  for (let k = 0; k < CUTS; k++) {
    const sh = new Sheet(sc), rand = rng(31 + k * 17), j = () => (rand() - 0.5) * w * 0.12;
    const tongue = (s, col, dy) => [[w / 2 - w * 0.42 * s, h], [w / 2 - w * 0.3 * s + j(), h * (0.5 + dy)], [w / 2 - w * 0.1 * s + j(), h * (0.62 + dy)], [w / 2 + j(), h * (0.06 + dy * 2)], [w / 2 + w * 0.16 * s + j(), h * (0.55 + dy)], [w / 2 + w * 0.3 * s + j(), h * (0.45 + dy)], [w / 2 + w * 0.42 * s, h]];
    sh.piece(tongue(1, P.poppy, 0), P.poppy, { step: 4 * sc, sh: 0 }); sh.piece(tongue(0.7, P.tangerine, 0.1), P.tangerine, { step: 4 * sc, sh: 0 }); sh.piece(tongue(0.4, P.gold, 0.22), P.gold, { step: 3 * sc, sh: 0 });
    cuts += `<g class="cut c${k}">${sh.render(k, "fl")}</g>`;
  }
  const el = svgEl(stage, "flame", w, h, cuts, fx - w / 2, gy - h * 0.95);
  el.dataset.cut = "0";
  return el;
}
function addFireflies(stage, W, H, portrait) {
  const box = div(stage, "flies"), rand = rng(77);
  for (let i = 0; i < (portrait ? 9 : 16); i++) { const f = document.createElement("i"); f.style.left = f1((0.05 + rand() * 0.9) * W) + "px"; f.style.top = f1((0.45 + rand() * 0.45) * H) + "px"; box.appendChild(f); }
  return box;
}
function addPlane(stage, [x, y], ts) {
  const w = 130 * ts, h = 90 * ts;
  const inner = `<g stroke="${INK}" stroke-width="${f1(Math.max(1.6, 3.4 * ts))}" stroke-linejoin="round">
    <path d="M${f1(w * 0.02)} ${f1(h * 0.42)}L${f1(w * 0.98)} ${f1(h * 0.04)}L${f1(w * 0.62)} ${f1(h * 0.92)}L${f1(w * 0.42)} ${f1(h * 0.6)}Z" fill="${P.cream}"/>
    <path d="M${f1(w * 0.42)} ${f1(h * 0.6)}L${f1(w * 0.98)} ${f1(h * 0.04)}L${f1(w * 0.44)} ${f1(h * 0.86)}Z" fill="#cfe7f6"/>
    <path d="M${f1(w * 0.44)} ${f1(h * 0.86)}L${f1(w * 0.42)} ${f1(h * 0.6)}L${f1(w * 0.55)} ${f1(h * 0.72)}Z" fill="#2f9fe0"/></g>`;
  const el = svgEl(stage, "plane", w, h, `<line x1="${f1(w * 0.5)}" y1="${f1(-y - 40)}" x2="${f1(w * 0.5)}" y2="${f1(h * 0.3)}" class="thread"/>${inner}`, x - w / 2, y - h / 2);
  return el;
}
function addCamper(stage, ts) {
  const w = 190 * ts, h = 120 * ts, lw = f1(Math.max(2, 4.5 * ts)), r = h * 0.15;
  const wheel = (cx) => `<g transform="translate(${f1(cx)} ${f1(h * 0.83)})"><circle r="${f1(r)}" fill="${INK}"/><circle r="${f1(r * 0.55)}" fill="${P.cream}"/><g class="hub" stroke="${INK}" stroke-width="${f1(Math.max(1.5, r * 0.18))}" stroke-linecap="round"><path d="M${f1(-r * 0.28)} ${f1(-r * 0.28)}L${f1(r * 0.28)} ${f1(r * 0.28)}M${f1(r * 0.28)} ${f1(-r * 0.28)}L${f1(-r * 0.28)} ${f1(r * 0.28)}"/></g></g>`;
  const win = (x, wd) => `<rect class="win" x="${f1(x)}" y="${f1(h * 0.3)}" width="${f1(wd)}" height="${f1(h * 0.2)}" rx="${f1(h * 0.04)}"/>`;
  const inner = `<g transform="translate(${f1(-w / 2)} ${f1(-h * 0.98)})" stroke="${INK}" stroke-width="${lw}" stroke-linejoin="round">
    <rect x="${f1(w * 0.2)}" y="${f1(h * 0.08)}" width="${f1(w * 0.26)}" height="${f1(h * 0.12)}" rx="${f1(h * 0.04)}" fill="${P.magenta}"/>
    <rect x="${f1(w * 0.52)}" y="${f1(h * 0.09)}" width="${f1(w * 0.22)}" height="${f1(h * 0.11)}" rx="${f1(h * 0.04)}" fill="${P.teal}"/>
    <path d="M${f1(w * 0.06)} ${f1(h * 0.78)}V${f1(h * 0.34)}Q${f1(w * 0.06)} ${f1(h * 0.2)} ${f1(w * 0.2)} ${f1(h * 0.2)}H${f1(w * 0.78)}Q${f1(w * 0.95)} ${f1(h * 0.2)} ${f1(w * 0.95)} ${f1(h * 0.45)}V${f1(h * 0.78)}Z" fill="${P.cream}"/>
    <path d="M${f1(w * 0.06)} ${f1(h * 0.6)}H${f1(w * 0.95)}V${f1(h * 0.78)}H${f1(w * 0.06)}Z" fill="${P.poppy}"/>
    <path d="M${f1(w * 0.06)} ${f1(h * 0.56)}Q${f1(w * 0.3)} ${f1(h * 0.5)} ${f1(w * 0.5)} ${f1(h * 0.57)}T${f1(w * 0.95)} ${f1(h * 0.55)}" fill="none" stroke="${P.teal}" stroke-width="${f1(h * 0.06)}"/>
    <circle cx="${f1(w * 0.87)}" cy="${f1(h * 0.42)}" r="${f1(h * 0.075)}" fill="${P.cream}"/>
    <g fill="none" stroke-width="${f1(Math.max(1.1, 2 * ts))}" stroke-linecap="round"><circle cx="${f1(w * 0.87)}" cy="${f1(h * 0.42)}" r="${f1(h * 0.045)}"/><path d="M${f1(w * 0.87)} ${f1(h * 0.375)}V${f1(h * 0.465)}M${f1(w * 0.87)} ${f1(h * 0.425)}l${f1(-h * 0.032)} ${f1(h * 0.03)}M${f1(w * 0.87)} ${f1(h * 0.425)}l${f1(h * 0.032)} ${f1(h * 0.03)}"/></g>
    ${wheel(w * 0.27)}${wheel(w * 0.75)}
    <g stroke="none">${[0.25, 0.47].map((x) => `<g transform="translate(${f1(w * x)} ${f1(h * 0.69)})">${[0, 1, 2, 3, 4].map((k) => `<circle cx="${f1(Math.cos(k * 1.2566) * h * 0.045)}" cy="${f1(Math.sin(k * 1.2566) * h * 0.045)}" r="${f1(h * 0.035)}" fill="${P.cream}"/>`).join("")}<circle r="${f1(h * 0.028)}" fill="${P.gold}"/></g>`).join("")}</g></g>`;
  const lights = `<g transform="translate(${f1(-w / 2)} ${f1(-h * 0.98)})" stroke="${INK}" stroke-width="${lw}">${win(w * 0.13, w * 0.19)}${win(w * 0.36, w * 0.19)}${win(w * 0.59, w * 0.19)}<circle class="lamp" cx="${f1(w * 0.94)}" cy="${f1(h * 0.66)}" r="${f1(h * 0.04)}"/></g>`;
  const wrap = div(stage, "camper");
  wrap.innerHTML = `<svg viewBox="${f1(-w / 2)} ${f1(-h)} ${f1(w)} ${f1(h)}" width="${f1(w)}" height="${f1(h)}" overflow="visible" style="position:absolute;left:${f1(-w / 2)}px;top:${f1(-h)}px"><defs><filter id="campNight" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0"/></filter></defs><g class="body">${inner}</g>${lights}</svg>`;
  return { el: wrap, wheels: [...wrap.querySelectorAll(".hub")], body: wrap.querySelector(".body"), mat: wrap.querySelector("feColorMatrix") };
}

/* paper fibre: short pale and dark hairs on a mottled ground, made once */
let FIBRE = null;
function fibreTexture() {
  if (FIBRE) return FIBRE;
  const c = document.createElement("canvas"), n = 240; c.width = c.height = n;
  const g = c.getContext("2d"), rand = rng(4242);
  g.fillStyle = "#808080"; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 2600; i++) { const v = 110 + rand() * 40; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(rand() * n, rand() * n, 2, 2); }
  for (let i = 0; i < 420; i++) {
    const x = rand() * n, y = rand() * n, a = rand() * Math.PI, l = 4 + rand() * 12, v = rand() > 0.5 ? 175 : 85;
    g.strokeStyle = `rgba(${v},${v},${v},.55)`; g.lineWidth = 0.6 + rand() * 0.6;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  return (FIBRE = c.toDataURL("image/png"));
}

/* ---------- maths ---------- */
function catmull(pts) {
  let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${f1(c1[0])} ${f1(c1[1])} ${f1(c2[0])} ${f1(c2[1])} ${f1(p2[0])} ${f1(p2[1])}`;
  }
  return d;
}
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = (t) => t * t * (3 - 2 * t);
