// Deterministic screen plate: drive the real page on a virtual clock and
// screenshot every 1/30 s, so the capture is perfectly smooth regardless of
// how fast this container can render.
//   node capture.js [outDir=./cap] [width=1024] [height=716] [seconds=5] [page=../index.html]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const OUT = process.argv[2] || path.join(__dirname, 'cap');
const W = +(process.argv[3] || 1024), H = +(process.argv[4] || 716);
const SECS = +(process.argv[5] || 5);
const PAGE = path.resolve(process.argv[6] || path.join(__dirname, '..', 'index.html'));
const FPS = 30, PREROLL = 2.0;

const ease = t => t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3) / 2;   // easeInOutCubic

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));

  await page.clock.install({ time: new Date('2026-06-21T20:30:00') });
  await page.clock.pauseAt(new Date('2026-06-21T20:30:01'));     // page time moves only when we step it
  // CSS animations/transitions run on the compositor's real clock; pin each
  // one to the virtual clock through the Web Animations API instead.
  await page.addInitScript(() => {
    window.__syncAnims = now => {
      for (const a of document.getAnimations()) {
        if (a.__t0 === undefined) { a.__t0 = now; a.pause(); }
        a.currentTime = Math.max(0, now - a.__t0);
      }
    };
  });
  await page.goto('file://' + PAGE);

  let vt = 0;                                    // virtual ms since load
  const step = async (target, scrollY) => {
    if (scrollY !== undefined) await page.evaluate(y => scrollTo(0, y), scrollY);
    const ms = Math.round(target) - Math.round(vt);
    if (ms > 0) await page.clock.runFor(ms);
    vt = target;
    await page.evaluate(n => window.__syncAnims(n), vt);
  };

  const pre = Math.round(PREROLL * FPS);
  for (let i = 1; i <= pre; i++) await step(i * 1000 / FPS, 0);

  const total = await page.evaluate(() => innerHeight * 0.78);
  const N = Math.round(SECS * FPS), HOLD = 0.7, t0 = performance.now();
  for (let f = 0; f < N; f++) {
    const s = f / FPS;
    const k = Math.min(1, Math.max(0, (s - HOLD) / (SECS - HOLD - 0.15)));
    await step((pre + f + 1) * 1000 / FPS, ease(k) * total);
    await page.screenshot({ path: path.join(OUT, `f_${String(f).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 94 });
  }
  console.log(`${N} frames at ${W}x${H} in ${((performance.now() - t0) / 1000).toFixed(1)}s wall`);
  console.log(errs.length ? 'PAGEERRORS:\n' + errs.join('\n') : 'pageerrors: none');
  await browser.close();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
