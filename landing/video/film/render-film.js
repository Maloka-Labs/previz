// Drive scene.html frame by frame in headless Chromium and save each frame.
//   node render-film.js [outDir=./frames] [first=0] [last=1139] [step=1]
// Serves landing/video, so the film scene loads from /film with its capture in /film/cap.
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = process.argv[2] || path.join(__dirname, 'frames');
const FIRST = +(process.argv[3] ?? 0), LAST = +(process.argv[4] ?? 1139), STEP = +(process.argv[5] ?? 1);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png' };

const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
  page.on('requestfailed', r => errs.push('requestfailed: ' + r.url()));
  await page.goto(`http://127.0.0.1:${port}/film/scene-film.html`);
  await page.waitForFunction(() => window.ready === true, null, { timeout: 60000 }).catch(e => { console.log(errs.join('\n')); throw e; });
  const t0 = Date.now();
  for (let i = FIRST; i <= LAST; i += STEP) {
    await page.evaluate(i => window.renderFrame(i), i);
    await page.screenshot({ path: path.join(OUT, `g_${String(i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 95 });
    if ((i - FIRST) % 150 === 0) console.log('frame', i, ((Date.now() - t0) / 1000).toFixed(1) + 's');
  }
  fs.writeFileSync(path.join(OUT, 'sparks.json'), JSON.stringify(await page.evaluate(() => window.sparkTimes)));
  console.log('done', ((Date.now() - t0) / 1000).toFixed(1) + 's');
  console.log(errs.length ? errs.slice(0, 10).join('\n') : 'no page errors');
  await browser.close(); server.close();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
