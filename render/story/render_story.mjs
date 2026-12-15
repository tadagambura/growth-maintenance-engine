#!/usr/bin/env node
// Render a story episode (or its vertical version) from plan.json.
//   node render/story/render_story.mjs --plan plan.json --out picture.mp4 [--jobs 8] [--vertical] [--only s05]
//   node render/story/render_story.mjs --plan plan.json --still s05@3.2 --out frame.png [--vertical]
// Each scene renders in its own Chrome page into a cached segment (keyed by the scene's timing and the code
// that draws it), so an interrupted run resumes and an unchanged scene is never rendered twice.
// Writes <out>.cues.json with every sound cue the scenes asked for (absolute seconds).
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync, createReadStream, statSync, mkdirSync, renameSync, readdirSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url)), RENDER = resolve(HERE, "..");
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const flag = (n) => process.argv.includes(`--${n}`);
const planPath = resolve(arg("plan")), plan = JSON.parse(readFileSync(planPath, "utf8"));
const out = resolve(arg("out", "picture.mp4")), jobs = Number(arg("jobs", 6)), vertical = flag("vertical");
const only = arg("only"), still = arg("still");
const fps = plan.fps || 30;

async function loadChromium() {
  for (const d of [process.env.PLAYWRIGHT_DIR, join(RENDER, "node_modules")].filter(Boolean))
    for (const name of ["playwright-core", "playwright"]) { try { return (await import(pathToFileURL(join(d, name, "index.mjs")).href)).chromium; } catch {} }
  console.error("playwright-core not found: run `npm install` in render/"); process.exit(1);
}

// loudness envelope of a scene's narration, one value per frame (drives mouths)
function envelope(sc) {
  const frames = Math.ceil(sc.dur * fps), env = new Float32Array(frames), win = 8000 / fps;
  for (const ln of sc.lines) {
    if (!ln.audio) continue;
    const r = spawnSync("ffmpeg", ["-v", "error", "-i", ln.audio, "-f", "f32le", "-ac", "1", "-ar", "8000", "-"], { maxBuffer: 1 << 28 });
    if (r.status !== 0) continue;
    const f = new Float32Array(r.stdout.buffer, r.stdout.byteOffset, Math.floor(r.stdout.length / 4));
    for (let i = Math.floor(ln.start * fps); i < frames; i++) {
      const a = Math.round((i / fps - ln.start) * 8000); if (a >= f.length) break; let s = 0, c = 0;
      for (let j = a; j < Math.min(f.length, a + win); j++) { s += f[j] * f[j]; c++; } env[i] = Math.max(env[i], c ? Math.sqrt(s / c) : 0);
    }
  }
  const sorted = [...env].filter((v) => v > 0).sort((a, b) => a - b), ref = sorted[Math.floor(sorted.length * 0.9)] || 1;
  let prev = 0; return [...env].map((v) => { const k = Math.min(1, v / ref), o = v < ref * 0.12 ? 0 : k; prev = 0.45 * prev + 0.55 * o; return Math.round(prev * 100) / 100; });
}

const MIME = { ".html": "text/html", ".js": "text/javascript", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg" };
const roots = { "/render/": RENDER };
const server = createServer((req, res) => {
  const u = decodeURIComponent(req.url.split("?")[0]);
  if (u === "/episode/scenes.js") { res.writeHead(200, { "content-type": "text/javascript" }); return res.end(SCENES_JS); }
  if (u === "/story.html") { res.writeHead(200, { "content-type": "text/html" }); return createReadStream(join(HERE, "story.html")).pipe(res); }
  for (const [prefix, root] of Object.entries(roots)) if (u.startsWith(prefix)) {
    const p = resolve(root, "." + u.slice(prefix.length - 1));
    if (p.startsWith(root) && existsSync(p) && statSync(p).isFile()) { res.writeHead(200, { "content-type": MIME[extname(p)] || "application/octet-stream" }); return createReadStream(p).pipe(res); }
  }
  res.writeHead(404); res.end();
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
const chromium = await loadChromium();
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox", "--disable-gpu", "--disable-gpu-vsync"] });

async function openScene(sc) {
  const page = await browser.newPage({ viewport: vertical ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "warning" || m.type() === "error") console.error(`[${sc.id}] ${m.text()}`); });
  await page.goto(`${base}/story.html`);
  const info = await page.evaluate(([p, id, v, env]) => window.CINE.setup({ plan: p, scene: id, vertical: v, envelope: env }), [plan, sc.id, vertical, envelope(sc)]);
  if (errors.length) throw new Error(`${sc.id}: ${errors.join("; ")}`);
  return { page, info, errors };
}

// an episode's staging may be split across scenes*.js files; they are served as one script, in name order
const epDir = dirname(plan.scenesFile);
const SCENES_JS = readdirSync(epDir).filter((f) => /^scenes.*\.js$/.test(f)).sort().map((f) => readFileSync(join(epDir, f), "utf8")).join("\n;\n");
const codeHash = createHash("sha256");
for (const f of ["vendor/fluidstick.js", "story/cine.js", "story/kit.js", "story/cast.js", "story/sets.js", "story/director.js", "story/story.html"]) codeHash.update(readFileSync(join(RENDER, f)));
// a generated episode (staging.json) is keyed scene by scene, so restaging one scene re-renders only that scene
const stagingFile = join(epDir, "staging.json"), staging = existsSync(stagingFile) ? JSON.parse(readFileSync(stagingFile, "utf8")) : null;
if (staging) codeHash.update(JSON.stringify(staging.characters || {})); else codeHash.update(SCENES_JS);
const CODE = codeHash.digest("hex").slice(0, 12);

if (still) {
  const [id, at] = still.split("@"), sc = plan.scenes.find((s) => s.id === id);
  const { page } = await openScene(sc);
  const n = Math.round(Number(at) * fps); let b64;
  for (let i = 0; i <= n; i++) b64 = await page.evaluate((k) => window.CINE.frame(k), i);
  writeFileSync(out, Buffer.from(b64, "base64")); console.log(`still ${id}@${at} -> ${out}`);
  await browser.close(); server.close(); process.exit(0);
}

const segDir = join(dirname(out), vertical ? "segments-v" : "segments"); mkdirSync(segDir, { recursive: true });
const todo = plan.scenes.filter((s) => !only || only.split(",").includes(s.id));
const cues = { sfx: [] };
const segKey = (sc) => createHash("sha256").update(JSON.stringify([sc.id, sc.dur, sc.words, sc.lines.map((l) => [l.start, l.duration]), vertical, CODE, staging ? staging.scenes[sc.id] : 0])).digest("hex").slice(0, 12);

async function renderScene(sc) {
  const seg = join(segDir, `${sc.id}-${segKey(sc)}.mp4`), cueFile = seg.replace(/\.mp4$/, ".cues.json");
  if (existsSync(seg) && existsSync(cueFile)) { cues.sfx.push(...JSON.parse(readFileSync(cueFile, "utf8"))); console.log(`cached ${sc.id}`); return seg; }
  const t0 = Date.now();
  const { page, info, errors } = await openScene(sc);
  const tmp = seg + ".part.mp4";
  const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "mjpeg", "-i", "-",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "veryfast", "-r", String(fps), tmp], { stdio: ["pipe", "inherit", "inherit"] });
  const done = new Promise((r) => ff.on("close", r));
  for (let n = 0; n < info.frames; n++) {
    const b64 = await page.evaluate((k) => window.CINE.frame(k), n);
    if (!ff.stdin.write(Buffer.from(b64, "base64"))) await new Promise((r) => ff.stdin.once("drain", r));
  }
  ff.stdin.end();
  if ((await done) !== 0) throw new Error(`ffmpeg failed on ${sc.id}`);
  if (errors.length) throw new Error(`${sc.id}: ${errors.join("; ")}`);
  await page.close();
  renameSync(tmp, seg); writeFileSync(cueFile, JSON.stringify(info.sfx));
  cues.sfx.push(...info.sfx);
  console.log(`rendered ${sc.id} (${info.frames} frames) in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  return seg;
}

const segs = new Array(todo.length); let next = 0, failed = null;
await Promise.all(Array.from({ length: Math.min(jobs, todo.length) }, async () => {
  while (next < todo.length && !failed) { const i = next++; try { segs[i] = await renderScene(todo[i]); } catch (e) { failed = e; } }
}));
await browser.close(); server.close();
if (failed) { console.error(String(failed.stack || failed)); process.exit(1); }
const list = join(segDir, "concat.txt");
writeFileSync(list, segs.map((s) => `file '${s.replace(/'/g, "'\\''")}'`).join("\n"));
const r = spawnSync("ffmpeg", ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", "-movflags", "+faststart", out], { stdio: "inherit" });
if (r.status !== 0) process.exit(1);
cues.sfx.sort((a, b) => a.t - b.t);
writeFileSync(out.replace(/\.mp4$/, ".cues.json"), JSON.stringify(cues, null, 1));
console.log(`ok ${out}`);
