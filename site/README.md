# Maloka Labs — Living Dome sites 🌸🛸🚐

Real-time WebGL2 scroll experiences with the visual DNA of [igloo.inc](https://www.igloo.inc/)
(scroll-scrubbed camera, assembling loader, procedural hero object, chromatic-aberration
transitions, morphing particle footer) re-skinned as **Drop City summer × interstellar
flower-power**. Stack: **Three.js · GSAP · Lenis · vanilla ES modules**, bundled locally.

Two pages:

- **`index.html` — The Dome (v2).** A geodesic Drop City dome in a summer meadow that
  dissolves into the cosmos; each gem is a facet of the business (the Wylde-Diamond mechanic).
- **`camper.html` — Magical Mystery Tour (v2.5).** The Camper recruitment narrative: a
  psychedelic **VW combi (GaiA)** parked beside the dome, parallax scrollytelling through the
  story, then the van **drives off to a glowing Telegram portal**. Content in `src/camper-content.js`.

## Run it

Libraries are **bundled locally** (`dist/*.bundle.js`) — no CDN, works offline.

- **Double-click:** open `Maloka-Dome.html` or `Magical-Mystery-Tour.html` (self-contained single files).
- **As a site:** `cd site && python3 -m http.server 8000` → open `http://localhost:8000/` or `/camper.html`.
  (ES-module sites must be served over http — a `file://` multi-file page won't run; the single files above are the exception.)

## Build (after editing `src/`)
```bash
cd site
npm install                 # three, gsap, lenis, esbuild (dev only)
npm run build               # → dist/maloka.bundle.js + dist/camper.bundle.js
node build-standalone.mjs   # → Maloka-Dome.html + Magical-Mystery-Tour.html
```

## Edit the content
- **v2 facets:** `src/config.js` → `FACETS[]`.
- **v2.5 camper copy / seats / CTA:** `src/camper-content.js` (incl. the **Telegram link** — set `TELEGRAM_URL`).

## Mobile
`world.js` detects mobile (iOS/Android, coarse pointer + small viewport) and drops to a light
tier — pixelRatio 1.5, no anti-aliasing, no shadows, fewer instances — so phone GPUs don't
run out of memory. A lost WebGL context falls back to the readable content + CTA.
On top of that, a frame-time governor steps the pixel ratio down (never up) if a device
can't hold ~40fps after the first few seconds.

## Intro film (placeholder)
- First visit: after the loader the film in `assets/video/` plays full-bleed (muted autoplay, *Sound on* / *Skip intro*),
  then fades into the scene and GaiA drives in. Returning visitors skip straight to the page; the hero's
  *Watch the film* button replays it with sound. Reduced-motion, deep links (`#…`) and `?debug` never autoplay.
- To swap the film: replace `intro-1080.mp4`, `intro-720.mp4` and `intro-poster.jpg` (same names), e.g.
  `ffmpeg -i film.mp4 -c:v libx264 -crf 23 -maxrate 2800k -bufsize 5600k -c:a aac -b:a 128k -movflags +faststart intro-1080.mp4`
  (and `-vf scale=1280:720 -crf 24 -maxrate 1500k` for the 720p). Update the `0:38` label in `camper.html`.
- To see it again as a first-timer: clear the `mmt-film-seen` key in localStorage.

## Diamond Dome cut (`camper-diamond.html`)
- Same tour with the Wylde Ecosystem Diamond Dome (`src/diamond-dome.js`, layout in `src/diamond-dome-data.js`).
- **Explore the Diamond Dome** (hero pill / ◆ in the nav): the text steps aside and the camera circles the dome —
  drag to turn, scroll or pinch to zoom, hover to name a diamond, tap to open it; *All 28* lists them. Esc backs out.
- Tapped diamonds open their page from `assets/diamonds/` inside a glass sheet. Where those files aren't served
  (e.g. a hosted preview), the sheet links to each diamond's published page instead (`url` in `DIAMOND_STONES`).
- To add a diamond: drop its page in `assets/diamonds/`, then add its code, title, file and link to `DIAMOND_STONES`
  (codes run A1–A4, B1–B12, C1–C20 … from the crown down; `isCut()` in `diamond-dome.js` decides which ones glow).

## Paper-cut version (`paper.html`)
- The same tour, copy and Telegram link, made as a 1967 kitchen-table cut-paper stop-motion set
  instead of WebGL: layered SVG built for the screen it's on (`paper/scene.js`), styles in `paper/paper.css`.
- No build step: plain ES modules (`paper/main.js` imports `src/camper-content.js` and `src/intro.js`).
  `node build-standalone.mjs` also stitches them into `Magical-Mystery-Tour-Paper.html`.
- Every paper piece is cut three slightly different ways; the cuts cycle at 7 poses a second, while
  scrolling and the camper stay smooth. Night is a violet lamp (multiply); fire, stars, fireflies and
  lit windows glow untinted. Reduced motion gets the complete still scene.
- Palette and type follow the geodome style kit (Fraunces headlines, Courier-style labels, plum glass
  panels, marigold buttons with a hard vermilion shadow). Fonts come from Google Fonts, with Space Mono
  and Georgia as fallbacks. Share image: `assets/img/social-paper.jpg`.
- `paper.html?debug`: `__paper.setP(0..1)` jumps the story; the breathing governor is off.

## Sharing & hosting
- Link previews use `assets/img/social.jpg` (1200×630). Most scrapers (Telegram, WhatsApp,
  iMessage, X) need an **absolute** URL — once the page has a domain, change `og:image` and
  `twitter:image` in `camper.html` to `https://<your-domain>/…/assets/img/social.jpg`.
- `site/` is fully static (fonts self-hosted, no third-party requests): any static host works
  — GitHub Pages, Netlify, Cloudflare Pages — or a single `Magical-Mystery-Tour.html`.
- Dev aids on `camper.html?debug`: `__mmt.debugCam(pos, look)`, `__mmt.setProgress(p)`,
  `__mmt.debugArrive(0..1)` (freeze GaiA's entrance); `?debug` also disables the governor.

## Structure (highlights)
```
src/
  world.js      Three.js stage: camera path, lights, bloom + RGB-shift, facets, van/rainbow/portal, quality tier
  van.js        procedural psychedelic VW combi (canvas paint, split screen, whitewalls, surfboard)
  dome.js meadow.js shaders.js particles.js   the summer⇄cosmos world
  main.js entry.js                v2 boot
  camper-main.js camper-entry.js camper-content.js parallax.js   v2.5 boot + scrollytelling
assets/  img (svg marks) · video (drop AI clips + manifest.json)
prompts/VIDEO_PROMPTS.md          ready-to-run Kling/Higgsfield prompts
```

## Optional AI video
Drop Kling/Higgsfield clips in `assets/video/`, list them in `manifest.json` — blended over
the WebGL at chosen scroll ranges. No-op when empty. See `prompts/VIDEO_PROMPTS.md`.

> This `site/` is self-contained and unrelated to the ComfyUI World Labs nodes in the repo root.
