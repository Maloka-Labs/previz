/* Inlines fonts + CSS + bundle into single double-click-able HTML files.
   Usage:  node build-standalone.mjs   (after `npm run build`)
   Also writes artifact-camper.html (body-only fragment, gitignored) for hosted previews.
   The paper-cut page needs no build step: its plain ES modules are stitched into one script here. */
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

/* tiny module stitcher for the paper-cut page: named imports/exports only */
function stitch(entry) {
  const mods = new Map(), order = [];
  const load = (abs) => {
    if (mods.has(abs)) return mods.get(abs).id;
    const id = "mod" + mods.size, names = [];
    mods.set(abs, { id });
    let code = fs.readFileSync(abs, "utf8");
    code = code.replace(/^import\s*\{([^}]*)\}\s*from\s*"([^"]+)";?[ \t]*$/gm, (_, list, spec) => `const {${list}} = ${load(path.resolve(path.dirname(abs), spec))};`);
    code = code.replace(/^export\s+(function|const|let|class)\s+([A-Za-z_$][\w$]*)/gm, (_, kw, name) => { names.push(name); return `${kw} ${name}`; });
    if (/^\s*(import|export)\s/m.test(code)) throw new Error("unsupported import/export in " + abs);
    mods.get(abs).code = `const ${id} = (() => {\n${code}\nreturn { ${names.join(", ")} };\n})();`;
    order.push(abs);
    return id;
  };
  load(entry);
  return `(() => {\n${order.map((a) => mods.get(a).code).join("\n")}\n})();`;
}

{
  // only the one face the paper page can fall back to (Space Mono bold), not the whole font set
  const mono = fontsCss.split("\n").find((l) => l.includes('"Space Mono"') && l.includes("font-weight: 700"));
  const fav = `data:image/svg+xml;base64,${fs.readFileSync(path.join(dir, "assets/img/favicon.svg")).toString("base64")}`;
  let html = read("paper.html");
  const css = read("paper/paper.css");
  const js = stitch(path.join(dir, "paper/main.js")).split("</script>").join("<\\/script>");
  html = html.replace(FONTS_LINK, () => `<style>\n${mono}\n</style>`);
  html = html.replace(`<link rel="stylesheet" href="./paper/paper.css" />`, () => `<style>\n${css}\n</style>`);
  html = html.replace(`<script type="module" src="./paper/main.js"></script>`, () => `<script>\n${js}\n</script>`);
  html = html.replace(`href="./assets/img/favicon.svg"`, () => `href="${fav}"`);
  if (html.includes("./paper/") || html.includes("styles/fonts.css")) throw new Error("paper page still links a local file");
  fs.writeFileSync(path.join(dir, "Magical-Mystery-Tour-Paper.html"), html);
  console.log("wrote Magical-Mystery-Tour-Paper.html (" + (Buffer.byteLength(html) / 1024).toFixed(0) + " KB)");
}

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
