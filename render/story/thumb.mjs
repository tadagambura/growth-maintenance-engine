#!/usr/bin/env node
// YouTube thumbnail, 1280x720: one frame of the episode with its title in large type beside it.
//   node render/story/thumb.mjs --in frame.png --title "The Mustard Job" --out ep.thumb.jpg
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const RENDER = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const arg = (n) => process.argv[process.argv.indexOf(`--${n}`) + 1];
async function loadChromium() {
  for (const d of [process.env.PLAYWRIGHT_DIR, join(RENDER, "node_modules")].filter(Boolean))
    for (const name of ["playwright-core", "playwright"]) { try { return (await import(pathToFileURL(join(d, name, "index.mjs")).href)).chromium; } catch {} }
  console.error("playwright-core not found: run `npm install` in render/"); process.exit(1);
}
const b64 = (p) => readFileSync(p).toString("base64");
const browser = await (await loadChromium()).launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox", "--disable-gpu"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.setContent(`<style>@font-face{font-family:B;src:url(data:font/woff2;base64,${b64(join(RENDER, "vendor", "fonts", "bagel-fat-one-latin.woff2"))})}
*{margin:0;box-sizing:border-box}body{width:1280px;height:720px;overflow:hidden;position:relative;font-family:B;background:#141414}
/* characters are framed in the middle, so the picture moves right and leaves the left to the title */
img{position:absolute;left:310px;top:0;width:1280px;height:720px;filter:saturate(1.25) contrast(1.08) brightness(1.12)}
.s{position:absolute;inset:0;background:linear-gradient(90deg,#141414 24.5%,rgba(20,20,20,.8) 38%,rgba(20,20,20,0) 60%)}
.t{position:absolute;left:52px;top:0;bottom:0;width:600px;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:26px}
h1{color:#fff3dc;line-height:.98;font-weight:400;text-transform:uppercase;-webkit-text-stroke:14px #141414;paint-order:stroke fill}
p{background:#ff4d2e;color:#fff3dc;font-size:38px;padding:10px 26px 12px;border-radius:40px;border:5px solid #141414}</style>
<img src="data:image/png;base64,${b64(arg("in"))}"><div class=s></div><div class=t><h1></h1><p>KAOTIC CHAINZ STORY</p></div>`);
await page.evaluate(async (title) => {
  await document.fonts.load("80px B");
  const h = document.querySelector("h1"); h.textContent = title;
  // the largest size at which no word is wider than the column and the block fits the height
  for (let s = 170; s > 50; s -= 4) { h.style.fontSize = s + "px"; if (h.scrollWidth <= 600 && h.offsetHeight <= 500) break; }
}, arg("title"));
await page.screenshot({ path: resolve(arg("out")), type: "jpeg", quality: 90 });
await browser.close();
