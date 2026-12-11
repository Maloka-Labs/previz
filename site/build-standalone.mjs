/* Inlines fonts + CSS + bundle into single double-click-able HTML files.
   Usage:  node build-standalone.mjs   (after `npm run build`)
   Also writes artifact-camper.html (body-only fragment, gitignored) for hosted previews. */
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const dir = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => fs.readFileSync(path.join(dir, p), "utf8");

// fonts.css with every url(...) swapped for a base64 data URI
const fontsCss = read("styles/fonts.css").replace(/url\("\.\.\/(assets\/fonts\/[^"]+\.woff2)"\)/g, (_, p) =>
  `url("data:font/woff2;base64,${fs.readFileSync(path.join(dir, p)).toString("base64")}")`);
const FONTS_LINK = `<link rel="stylesheet" href="./styles/fonts.css" />`;
const stripPreloads = (html) => html.replace(/^\s*<link rel="preload"[^>]*as="font"[^>]*\/>\n/gm, "");

const PAGES = [
  { html: "index.html", css: "styles/main.css", js: "dist/maloka.bundle.js", jsRef: "./dist/maloka.bundle.js", cssRef: "./styles/main.css", out: "Maloka-Dome.html" },
  { html: "camper.html", css: "styles/camper.css", js: "dist/camper.bundle.js", jsRef: "./dist/camper.bundle.js", cssRef: "./styles/camper.css", out: "Magical-Mystery-Tour.html", fragment: "artifact-camper.html" },
  { html: "camper-diamond.html", css: "styles/camper.css", js: "dist/camper.bundle.js", jsRef: "./dist/camper.bundle.js", cssRef: "./styles/camper.css", out: "Magical-Mystery-Tour-Diamond.html", fragment: "artifact-camper-diamond.html" },
];

for (const p of PAGES) {
  let html = stripPreloads(read(p.html));
  const css = read(p.css);
  const js = read(p.js).split("</script>").join("<\\/script>");
  html = html.replace(FONTS_LINK, () => `<style>\n${fontsCss}\n</style>`);
  html = html.replace(`<link rel="stylesheet" href="${p.cssRef}" />`, () => `<style>\n${css}\n</style>`);
  html = html.replace(`<script src="${p.jsRef}"></script>`, () => `<script>\n${js}\n</script>`);
  fs.writeFileSync(path.join(dir, p.out), html);
  console.log("wrote", p.out, "(" + (Buffer.byteLength(html) / 1024).toFixed(0) + " KB)");

  if (p.fragment) {
    const body = html.split("<body>")[1].split("</body>")[0];
    const head = html.split("<head>")[1].split("</head>")[0];
    const title = (head.match(/<title>[^<]*<\/title>/) || [""])[0];
    const styles = head.match(/<style>[\s\S]*?<\/style>/g).join("\n");
    fs.writeFileSync(path.join(dir, p.fragment), `${title}\n${styles}\n${body}`);
    console.log("wrote", p.fragment);
  }
}
