#!/usr/bin/env node
// Burn the hook card, word captions and end strip into a letterboxed short: the landscape episode sits in the
// middle of a 1080x1920 frame (rows 656-1264); the hook and end card use the black band above, captions the band below.
//   node render/story/overlay_short.mjs --in cut.mp4 --overlay sh1.overlay.json --out cut.ov.mp4
// overlay.json: {hook, captions:[{text,start,end,emphasis}], dur, title, part, of}
// Text is kept inside the area every vertical platform leaves clear (top 12% and bottom 22% hold their UI,
// the right edge holds the like/share column), so one file serves Shorts, TikTok, Reels and Facebook Reels.
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url)), RENDER = resolve(HERE, "..");
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const input = resolve(arg("in")), out = resolve(arg("out")), ov = JSON.parse(readFileSync(resolve(arg("overlay")), "utf8"));
const W = 1080, H = 1920, HOOK = 2.8, END = 2.2;

async function loadChromium() {
  for (const d of [process.env.PLAYWRIGHT_DIR, join(RENDER, "node_modules")].filter(Boolean))
    for (const name of ["playwright-core", "playwright"]) { try { return (await import(pathToFileURL(join(d, name, "index.mjs")).href)).chromium; } catch {} }
  console.error("playwright-core not found: run `npm install` in render/"); process.exit(1);
}

// the overlay states: every moment where what is on screen changes
const cuts = new Set([0, ov.dur, Math.min(HOOK, ov.dur), Math.max(0, ov.dur - END)]);
for (const c of ov.captions) { cuts.add(Math.max(0, Math.min(ov.dur, c.start))); cuts.add(Math.max(0, Math.min(ov.dur, c.end))); }
const times = [...cuts].sort((a, b) => a - b);
const states = [];
for (let i = 0; i < times.length - 1; i++) {
  const a = times[i], b = times[i + 1]; if (b - a < 1 / 60) continue; const m = (a + b) / 2;
  const cap = ov.captions.find((c) => c.start <= m && m < c.end);
  states.push({ a, b, hook: m < HOOK, end: m > ov.dur - END, cap: cap ? { text: cap.text, emphasis: cap.emphasis || [] } : null });
}

const font = readFileSync(join(RENDER, "vendor", "fonts", "bagel-fat-one-latin.woff2")).toString("base64");
const chromium = await loadChromium();
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox", "--disable-gpu"] });
const page = await browser.newPage();
await page.setContent(`<html><head><style>@font-face{font-family:"Bagel Fat One";src:url(data:font/woff2;base64,${font})}</style></head><body><canvas id=c width=${W} height=${H}></canvas></body></html>`);
await page.evaluate(() => document.fonts.load('80px "Bagel Fat One"'));

const tmp = mkdtempSync(join(tmpdir(), "kc-ov-"));
const cache = new Map(), list = [];
for (const st of states) {
  const key = JSON.stringify([st.hook, st.end, st.cap]);
  let file = cache.get(key);
  if (!file) {
    const data = await page.evaluate(({ st, hook, title, part, of, W, H }) => {
      const c = document.getElementById("c"), g = c.getContext("2d"); g.clearRect(0, 0, W, H);
      const F = '"Bagel Fat One"', SAFE_R = W * 0.86, MID = W * 0.47;
      const wrap = (text, size, maxW) => { g.font = `${size}px ${F}`; const out = []; let line = "";
        for (const w of text.split(/\s+/)) { const t = line ? line + " " + w : w; if (g.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; } if (line) out.push(line); return out; };
      // brand tag, always on (top-left, under the platform header)
      g.font = `34px ${F}`; g.fillStyle = "rgba(20,20,20,0.75)"; g.beginPath(); g.roundRect(48, 240, g.measureText("KAOTIC CHAINZ").width + 40, 58, 29); g.fill();
      g.fillStyle = "#c6f432"; g.fillText("KAOTIC CHAINZ", 68, 282);
      // which part this is, always on, so nobody takes the middle for the beginning
      const tag = `PART ${part} OF ${of}`, tw = g.measureText(tag).width + 40, tx = SAFE_R - tw;
      g.fillStyle = "#c6f432"; g.beginPath(); g.roundRect(tx, 240, tw, 58, 29); g.fill();
      g.fillStyle = "#141414"; g.fillText(tag, tx + 20, 282);
      if (st.hook) {   // the hook: a tomato card in the top band
        let size = 64, lines = wrap(hook, size, SAFE_R - 140);
        while (lines.length > 3 && size > 40) lines = wrap(hook, size -= 4, SAFE_R - 140);      // stay under the part number
        const step = size + 14, h = lines.length * step + 66, y = 620 - h;
        g.fillStyle = "#ff4d2e"; g.strokeStyle = "#141414"; g.lineWidth = 8; g.beginPath(); g.roundRect(60, y, SAFE_R - 60, h, 36); g.fill(); g.stroke();
        g.fillStyle = "#fff3dc"; g.textAlign = "center"; lines.forEach((l, i) => g.fillText(l, (60 + SAFE_R) / 2, y + size + 20 + i * step)); g.textAlign = "left";
      }
      if (st.cap) {    // captions: cream with ink outline, emphasis in lime
        const size = 76, em = new Set(st.cap.emphasis.map(Number));
        g.font = `${size}px ${F}`; g.lineJoin = "round"; const lines = wrap(st.cap.text, size, SAFE_R - 120); let wi = 0;
        lines.forEach((l, li) => {
          const y = 1365 + li * (size + 12), lw = g.measureText(l).width; let x = MID - lw / 2;
          for (const w of l.split(" ")) { const idx = wi++, ww = g.measureText(w + " ").width;
            g.strokeStyle = "#141414"; g.lineWidth = 16; g.strokeText(w, x, y); g.fillStyle = em.has(idx) ? "#c6f432" : "#fff3dc"; g.fillText(w, x, y); x += ww; }
        });
      }
      if (st.end) {    // end strip: what to watch next
        const last = part === of, top = last ? "THE END" : "UP NEXT", big = last ? "Full story on YouTube" : `Part ${part + 1} of ${of}`;
        const y = 410; g.fillStyle = "rgba(20,20,20,0.88)"; g.beginPath(); g.roundRect(60, y, SAFE_R - 60, 210, 30); g.fill();
        g.textAlign = "center"; g.fillStyle = "#c6f432"; g.font = `40px ${F}`; g.fillText(top, (60 + SAFE_R) / 2, y + 74);
        g.fillStyle = "#fff3dc"; g.font = `58px ${F}`; g.fillText(big, (60 + SAFE_R) / 2, y + 154); g.textAlign = "left";
      }
      return c.toDataURL("image/png").split(",")[1];
    }, { st, hook: ov.hook || ov.title, title: ov.title, part: ov.part, of: ov.of, W, H });
    file = join(tmp, `o${cache.size}.png`); writeFileSync(file, Buffer.from(data, "base64")); cache.set(key, file);
  }
  list.push(`file '${file}'\nduration ${(st.b - st.a).toFixed(4)}`);
}
await browser.close();
list.push(`file '${cache.get([...cache.keys()].at(-1))}'`);   // concat demuxer needs the last file repeated
writeFileSync(join(tmp, "list.txt"), "ffconcat version 1.0\n" + list.join("\n") + "\n");

const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", input, "-f", "concat", "-safe", "0", "-i", join(tmp, "list.txt"),
  "-filter_complex", "[1:v]format=rgba,fps=30[o];[0:v][o]overlay=0:0:eof_action=pass:shortest=0,format=yuv420p[v]", "-map", "[v]",
  "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-r", "30", "-t", ov.dur.toFixed(3), out], { stdio: "inherit" });
rmSync(tmp, { recursive: true, force: true });
process.exit(r.status ?? 1);
