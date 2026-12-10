// The full film's screen plate: the real page, driven on a virtual clock along
// a keyframed scroll and screenshotted every 1/30 s. A temporary copy of the
// page logs each on-screen backfire and the parking horn, so Fangz and the
// soundtrack can react on cue.
//   node capture-film.js [outDir=./cap] [first=0] [last=all]
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');

const OUT = process.argv[2] || path.join(__dirname, 'cap');
const W = 1024, H = 716, FPS = 30, PREROLL = 2.0;
const { SECS, SCROLL } = require('./timeline.json');
const N = Math.round(SECS * FPS);
const FIRST = +(process.argv[3] ?? 0), LAST = +(process.argv[4] ?? N - 1);

// Monotone cubic (Fritsch–Carlson) through the scroll keyframes: no overshoot,
// and flat segments stay perfectly still.
function monotone(keys){
  const x = keys.map(k => k[0]), y = keys.map(k => k[1]), n = x.length;
  const d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / (x[i + 1] - x[i]));
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++){
    if (d[i] === 0){ m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9){ const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return t => {
    if (t <= x[0]) return y[0];
    if (t >= x[n - 1]) return y[n - 1];
    let i = 0; while (t > x[i + 1]) i++;
    const h = x[i + 1] - x[i], u = (t - x[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * y[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * y[i + 1] + (u3 - u2) * h * m[i + 1];
  };
}
const scrollAt = monotone(SCROLL);

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8');
  const log = name => `function ${name}(){ (window.__ev = window.__ev || []).push(['${name}', Date.now()]);`;
  const patched = src.replace('function backfire(){', log('backfire')).replace('function horn(){', log('horn'));
  if (patched === src || !patched.includes("['horn'")) throw new Error('could not attach the event logger');
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'film-')), 'index.html');
  fs.writeFileSync(tmp, patched);

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.clock.install({ time: new Date('2026-06-21T20:30:00') });
  await page.clock.pauseAt(new Date('2026-06-21T20:30:01'));     // page time moves only when we step it
  await page.addInitScript(() => {
    // a seeded Math.random, so the page's backfires and sparkle repeat exactly run to run
    let s = 1967;
    Math.random = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    window.__syncAnims = now => {
      for (const a of document.getAnimations()){
        if (a.__t0 === undefined){ a.__t0 = now; a.pause(); }
        a.currentTime = Math.max(0, now - a.__t0);
      }
    };
  });
  await page.goto('file://' + tmp);

  let vt = 0;
  const step = async (target, y) => {
    await page.evaluate(y => scrollTo(0, y), y);
    const ms = Math.round(target) - Math.round(vt);
    if (ms > 0) await page.clock.runFor(ms);
    vt = target;
    await page.evaluate(n => window.__syncAnims(n), vt);
  };
  const pre = Math.round(PREROLL * FPS);
  for (let i = 1; i <= pre; i++) await step(i * 1000 / FPS, 0);
  const T0 = await page.evaluate(() => Date.now());
  const t0 = Date.now();
  for (let f = 0; f < N; f++){
    await step((pre + f + 1) * 1000 / FPS, Math.round(scrollAt(f / FPS)));
    if (f >= FIRST && f <= LAST)
      await page.screenshot({ path: path.join(OUT, `f_${String(f).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 94 });
    if (f % 150 === 0) console.log('frame', f, ((Date.now() - t0) / 1000).toFixed(0) + 's');
  }
  const ev = await page.evaluate(T0 => (window.__ev || []).map(([n, t]) => [n, +((t - T0) / 1000).toFixed(3)]).filter(e => e[1] >= 0), T0);
  fs.writeFileSync(path.join(OUT, 'events.json'), JSON.stringify(ev));
  console.log('events', JSON.stringify(ev));
  console.log(N + ' frames in ' + ((Date.now() - t0) / 1000).toFixed(0) + 's;', errs.length ? 'PAGEERRORS: ' + errs.join(' | ') : 'no page errors');
  await browser.close();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
