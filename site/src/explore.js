/* =========================================================
   EXPLORE THE DIAMOND DOME — the page text steps aside and the
   camera circles the dome. Drag to turn it, scroll or pinch to
   zoom, hover to name a diamond, tap one to open its page.
   Pages bundled in assets/diamonds/ open inside a glass sheet;
   where they aren't (a hosted preview), the sheet links to each
   diamond's published page instead. An index lists all 28.
   ========================================================= */
import { DIAMOND_STONES, RING_NAME } from "./diamond-dome-data.js";

const CENTRE = [0, 7, 0];

export function initExplore({ world, lenis }) {
  const root = document.getElementById("explore");
  if (!root || !world.pickDiamond) return null;
  const $ = (id) => document.getElementById(id);
  const stage = $("exploreStage"), readout = $("exploreReadout"), index = $("exploreIndex"), indexBtn = $("exploreIndexBtn");
  const sheet = $("diamondSheet"), sheetEyebrow = $("sheetEyebrow"), sheetTitle = $("sheetTitle"), sheetBody = $("sheetBody");
  const reduced = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const defText = readout.textContent;

  // are the diamond pages bundled next to this page? (true for the site, false in a hosted preview)
  // (checked on first entry, by content, so a host that answers every path with a page can't fool it)
  let local = null;
  function checkLocal() {
    if (local !== null) return;
    local = false;
    fetch("./assets/diamonds/" + DIAMOND_STONES.A1.file).then((r) => (r.ok ? r.text() : ""))
      .then((t) => { local = /Purpose/.test(t) && /<html/i.test(t); }).catch(() => { local = false; });
  }

  /* ---------- orbit ---------- */
  let open = false, raf = 0;
  const orb = { rot: 0, tRot: 0, tilt: 0.36, tTilt: 0.36, dist: 50, tDist: 50, last: 0, pan: 0 };
  function fitDist() {
    const t = Math.tan((48 * Math.PI) / 360), aspect = innerWidth / innerHeight;
    return Math.max(22 / t, 27 / (t * aspect));          // whole dome in view, with room for the title and readout
  }
  function frame(now) {
    if (!open && world.exploreMix() === 0) { raf = 0; return; }
    raf = requestAnimationFrame(frame);
    if (open && !reduced && !drag.on && now - orb.last > 2600) orb.tRot -= 0.0016;   // a slow turn when left alone
    orb.rot += (orb.tRot - orb.rot) * 0.09; orb.tilt += (orb.tTilt - orb.tilt) * 0.09; orb.dist += (orb.tDist - orb.dist) * 0.09;
    // with the sheet open on a wide screen, pan so the dome sits in the free left half
    const wantPan = !sheet.classList.contains("sheet--link") && !sheet.hidden && sheet.classList.contains("is-on") && innerWidth > 760 ? orb.dist * 0.34 : 0;
    orb.pan += (wantPan - orb.pan) * 0.08;
    const c = Math.cos(orb.tilt), rx = Math.cos(orb.rot) * orb.pan, rz = -Math.sin(orb.rot) * orb.pan;
    world.setExploreCam(
      [CENTRE[0] + Math.sin(orb.rot) * c * orb.dist + rx, CENTRE[1] + Math.sin(orb.tilt) * orb.dist, CENTRE[2] + Math.cos(orb.rot) * c * orb.dist + rz],
      [CENTRE[0] + rx, CENTRE[1], CENTRE[2] + rz],
    );
  }

  /* ---------- hover & selection ---------- */
  let hovered = null, selected = null;
  const label = (h) => {
    const st = DIAMOND_STONES[h.id];
    return `Diamond <b>${h.id}</b> · ring ${h.ring}, ${h.n} of ${h.of}` + (st ? ` · <b>${esc(st.title)}</b> · tap to open` : " · waiting for its diamond");
  };
  function setHover(h) {
    if ((h && h.id) === (hovered && hovered.id)) return;
    hovered = h;
    world.highlightDiamonds([hovered && hovered.id, selected]);
    readout.innerHTML = h ? label(h) : defText;
    stage.style.cursor = h && DIAMOND_STONES[h.id] ? "pointer" : "grab";
  }

  function openSheet(id) {
    const st = DIAMOND_STONES[id]; if (!st) return;
    selected = id;
    world.highlightDiamonds([hovered && hovered.id, selected]);
    sheetEyebrow.textContent = `Diamond ${id} · ${RING_NAME[id[0]] || ""}`;
    sheetTitle.textContent = st.title;
    const href = "./assets/diamonds/" + st.file;
    const embed = local && !!st.file;
    sheetBody.innerHTML = embed
      ? `<iframe class="sheet__frame" src="${href}" title="${esc(st.title)}" loading="lazy" allow="fullscreen" allowfullscreen></iframe>
         <a class="sheet__link" href="${href}" target="_blank" rel="noopener">Open the diamond in full ↗</a>`
      : `<p class="sheet__note">Diamond ${id} is ${ordinal(+id.slice(1))} in ring ${id[0]}. It lives on its own page, which opens in a new tab.</p>
         <a class="sheet__open" href="${st.url}" target="_blank" rel="noopener">Open ${esc(st.title)} ↗</a>`;
    sheet.classList.toggle("sheet--link", !embed);
    sheet.hidden = false; root.classList.toggle("has-sheet", embed);
    requestAnimationFrame(() => sheet.classList.add("is-on"));
    turnTo(id);
  }
  function closeSheet() {
    if (sheet.hidden) return;
    sheet.classList.remove("is-on"); root.classList.remove("has-sheet");
    selected = null;
    world.highlightDiamonds([hovered && hovered.id]);
    setTimeout(() => { if (!sheet.classList.contains("is-on")) { sheet.hidden = true; sheetBody.innerHTML = ""; } }, 500);
  }
  /** swing the camera round to face a diamond */
  function turnTo(id) {
    const c = world.diamondCentre(id); if (!c) return;
    const target = Math.atan2(c[0] - CENTRE[0], c[2] - CENTRE[2]);
    let d = target - orb.tRot; d = Math.atan2(Math.sin(d), Math.cos(d));
    orb.tRot += d;
    orb.tTilt = Math.min(1.1, Math.max(0.2, Math.asin(Math.min(1, (c[1] - CENTRE[1]) / 18)) * 0.9 + 0.2));
    orb.last = performance.now() + 6000;               // hold still on it for a while
  }

  /* ---------- index of the 28 ---------- */
  index.innerHTML = ["A", "B", "C"].map((r) => {
    const ids = Object.keys(DIAMOND_STONES).filter((k) => k[0] === r).sort((a, b) => +a.slice(1) - +b.slice(1));
    return `<div class="xi__ring"><div class="xi__name">Ring ${r} · ${RING_NAME[r]}</div>` +
      ids.map((id) => `<button type="button" class="xi__item" data-id="${id}"><span>${id}</span>${esc(DIAMOND_STONES[id].title)}</button>`).join("") + "</div>";
  }).join("");
  index.addEventListener("click", (e) => { const b = e.target.closest("[data-id]"); if (b) { toggleIndex(false); openSheet(b.dataset.id); } });
  index.addEventListener("mouseover", (e) => { const b = e.target.closest("[data-id]"); if (b) world.highlightDiamonds([b.dataset.id, selected]); });
  function toggleIndex(on = index.hidden) { index.hidden = !on; indexBtn.setAttribute("aria-expanded", String(on)); }
  indexBtn.addEventListener("click", () => toggleIndex());

  /* ---------- drag, pinch, wheel, tap ---------- */
  const pointers = new Map(), drag = { on: false, moved: 0, multi: false, pinch: 0 };
  stage.addEventListener("pointerdown", (e) => {
    if (!pointers.size) { drag.moved = 0; drag.multi = false; }
    stage.setPointerCapture(e.pointerId); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    drag.on = true; orb.last = performance.now();
    if (pointers.size === 2) { drag.multi = true; const [p, q] = [...pointers.values()]; drag.pinch = Math.hypot(p.x - q.x, p.y - q.y); }
  });
  stage.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId)) { if (e.pointerType === "mouse") setHover(world.pickDiamond(e.clientX, e.clientY)); return; }
    const p = pointers.get(e.pointerId), dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy); orb.last = performance.now();
    if (pointers.size === 1) { orb.tRot -= dx * 0.006; orb.tTilt = Math.max(0.04, Math.min(1.25, orb.tTilt + dy * 0.004)); }
    else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      orb.tDist = clampDist(orb.tDist * (1 - (d - drag.pinch) * 0.003)); drag.pinch = d;
    }
  });
  const end = (e) => { pointers.delete(e.pointerId); if (!pointers.size) drag.on = false; orb.last = performance.now(); };
  stage.addEventListener("pointerup", (e) => {
    const tap = pointers.has(e.pointerId) && pointers.size === 1 && !drag.multi && drag.moved < 8;
    end(e);
    if (!tap) return;
    const h = world.pickDiamond(e.clientX, e.clientY);
    setHover(h);
    if (h && DIAMOND_STONES[h.id]) openSheet(h.id);
    else if (!h) closeSheet();
  });
  stage.addEventListener("pointercancel", end);
  stage.addEventListener("pointerleave", () => { if (!pointers.size) setHover(null); });
  stage.addEventListener("wheel", (e) => { e.preventDefault(); orb.tDist = clampDist(orb.tDist * (1 + e.deltaY * 0.0012)); orb.last = performance.now(); }, { passive: false });
  const clampDist = (d) => Math.max(fitDist() * 0.5, Math.min(fitDist() * 1.5, d));

  /* ---------- in & out ---------- */
  function enter() {
    if (open) return;
    open = true; checkLocal();
    // start the orbit where the camera already is, so the flight in is one smooth move
    const cam = world.camera.position;
    orb.rot = orb.tRot = Math.atan2(cam.x - CENTRE[0], cam.z - CENTRE[2]);
    orb.tilt = orb.tTilt = 0.36; orb.dist = orb.tDist = fitDist(); orb.pan = 0; orb.last = performance.now();
    document.documentElement.classList.add("explore-open");
    if (lenis) lenis.stop();
    root.hidden = false;
    requestAnimationFrame(() => root.classList.add("is-on"));
    world.setExplore(true);
    if (!raf) raf = requestAnimationFrame(frame);
    $("exploreBack").focus({ preventScroll: true });
  }
  function leave() {
    if (!open) return;
    open = false;
    closeSheet(); toggleIndex(false); setHover(null);
    world.highlightDiamonds([]);
    world.setExplore(false);
    root.classList.remove("is-on");
    document.documentElement.classList.remove("explore-open");
    if (lenis) lenis.start();
    setTimeout(() => { if (!open) root.hidden = true; }, 700);
  }
  $("exploreBack").addEventListener("click", leave);
  $("sheetClose").addEventListener("click", closeSheet);
  addEventListener("keydown", (e) => {
    if (!open || e.key !== "Escape") return;
    if (!sheet.hidden) closeSheet(); else if (!index.hidden) toggleIndex(false); else leave();
  });
  document.querySelectorAll("[data-explore]").forEach((b) => b.addEventListener("click", (e) => { e.preventDefault(); enter(); }));

  return { enter, leave };
}

function ordinal(n) { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
function esc(t) { return String(t).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;"); }
