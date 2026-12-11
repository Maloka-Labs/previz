/* =========================================================
   INTRO FILM — plays full-bleed after the loader on a first
   visit (muted: browsers only autoplay silently), with Sound
   on / Skip; on end or skip it fades into the scene. The hero's
   "Watch the film" button replays it with sound. Any failure
   (missing file, blocked autoplay, stall) just hands over to
   the page — the film is a bonus, never a gate.
   ========================================================= */
const SEEN_KEY = "mmt-film-seen";
const store = {
  get() { try { return localStorage.getItem(SEEN_KEY) === "1"; } catch { return false; } },
  set() { try { localStorage.setItem(SEEN_KEY, "1"); } catch { /* private mode: fine */ } },
};

export function initIntro({ lenis, world, auto = true } = {}) {
  const el = document.getElementById("intro");
  const v = document.getElementById("introVideo");
  if (!el || !v) return { autoplay: false, play: () => Promise.resolve() };

  const sound = document.getElementById("introSound");
  const skip = document.getElementById("introSkip");
  const bar = document.getElementById("introProgress");
  const reduced = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const big = Math.max(screen.width, screen.height) * Math.min(devicePixelRatio || 1, 2) > 1600 && !/Mobi|Android|iPhone/i.test(navigator.userAgent);
  const src = big ? v.dataset.srcHd : v.dataset.srcSd;

  const autoplay = auto && !reduced && !store.get() && !location.hash;
  if (autoplay) { v.preload = "auto"; v.src = src; }        // start buffering while the loader runs

  let open = false, finish = null, stallTimer = 0;
  const label = () => { sound.textContent = v.muted ? "Sound on" : "Sound off"; sound.setAttribute("aria-pressed", String(!v.muted)); };

  function close() {
    if (!open) return;
    open = false;
    clearTimeout(stallTimer);
    store.set();
    el.classList.remove("is-on");
    document.documentElement.classList.remove("intro-open");
    if (lenis) lenis.start();
    if (world && world.setPaused) world.setPaused(false);
    setTimeout(() => { v.pause(); el.hidden = true; }, 900);
    const f = finish; finish = null; if (f) f();
  }

  /** play the film; resolves when it ends, is skipped, or can't play */
  function play({ withSound = false } = {}) {
    if (open) return Promise.resolve();
    return new Promise((resolve) => {
      finish = resolve; open = true;
      if (!v.getAttribute("src")) v.src = src;
      v.currentTime = 0;
      v.muted = !withSound; label();
      el.hidden = false;
      document.documentElement.classList.add("intro-open");
      if (lenis) lenis.stop();
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("is-on")));
      // if it hasn't started within a few seconds (no file, slow network, blocked), move on
      stallTimer = setTimeout(() => { if (v.currentTime < 0.1) close(); }, 7000);
      v.play().then(() => { if (world && world.setPaused) world.setPaused(true); })
        .catch(() => { if (!v.muted) { v.muted = true; label(); v.play().catch(close); } else close(); });
      skip.focus({ preventScroll: true });
    });
  }

  v.addEventListener("ended", close);
  v.addEventListener("error", close);
  v.addEventListener("timeupdate", () => { if (v.duration) bar.style.transform = `scaleX(${v.currentTime / v.duration})`; });
  skip.addEventListener("click", close);
  sound.addEventListener("click", () => { v.muted = !v.muted; label(); if (v.paused) v.play().catch(() => {}); });
  addEventListener("keydown", (e) => { if (open && e.key === "Escape") close(); });
  // the page underneath must not scroll while the film is up
  const block = (e) => { if (open) { e.preventDefault(); e.stopPropagation(); } };
  el.addEventListener("wheel", block, { passive: false });
  el.addEventListener("touchmove", block, { passive: false });

  const replay = document.getElementById("heroFilm");
  if (replay) replay.addEventListener("click", () => play({ withSound: true }));

  return { autoplay, play };
}
