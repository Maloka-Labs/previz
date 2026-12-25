/* =========================================================
   PAPER-CUT PAGE — wires the copy, the paper scene and the film.
   Plain modules, no build step.
   ========================================================= */
import { buildScene } from "./scene.js";
import { SEATS, ACCESS, TELEGRAM_URL } from "../src/camper-content.js";
import { initIntro } from "../src/intro.js";

const reduced = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
const debug = /[?&]debug\b/.test(location.search);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

document.querySelectorAll("[data-telegram]").forEach((a) => { a.href = TELEGRAM_URL; });
document.getElementById("year").textContent = new Date().getFullYear();

document.getElementById("seatsGrid").innerHTML = SEATS.map((s) =>
  `<article class="seat${s.shotgun ? " seat--shotgun" : ""}"><p class="label">${s.shotgun ? "Shotgun · launches first" : "Seat " + esc(s.seat)}</p><h3>${esc(s.vertical)}</h3><p>${esc(s.note)}</p></article>`).join("");
document.getElementById("accessLadder").innerHTML = ACCESS.map((a) =>
  `<div class="rung"><div><div class="who">${esc(a.who)}</div><p class="meets">${esc(a.meets)} · ${esc(a.tier)}</p></div><p>${esc(a.why)}</p></div>`).join("");

// panels unfold like paper flaps as they come into view
const io = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
}), { threshold: 0.12 });
document.querySelectorAll("[data-pop]").forEach((el) => io.observe(el));

// the paper world: scroll moves it smoothly, the paper itself breathes at 7 poses a second
const scene = buildScene(document.getElementById("stage"), { reduced });
let last = -1, prev = 0;
const slow = [];
function frame(time) {
  const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
  const p = Math.min(1, Math.max(0, scrollY / max));
  if (p !== last) { scene.update(p); last = p; }
  scene.tick(time);
  // governor: if frames run long for a while, let only the near paper breathe
  if (!debug && prev && !document.hidden) {
    slow.push(time - prev > 26 ? 1 : 0);
    if (slow.length > 90) slow.shift();
    if (slow.length === 90) { const n = slow.reduce((a, b) => a + b, 0); if (!scene.lite && n > 45) scene.lite = true; else if (scene.lite && n < 6) scene.lite = false; }
  }
  prev = time;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// the intro film: first visit only, never a gate
const intro = initIntro({ auto: !debug });
if (intro.autoplay) intro.play();

if (debug) window.__paper = { scene, setP(p) { scrollTo(0, p * (document.documentElement.scrollHeight - innerHeight)); } };
