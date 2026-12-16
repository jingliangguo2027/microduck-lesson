// Lesson art: PNG (source of truth) -> WebP twin (what the page loads).
//
// The art is delivered as 2048x2048 PNGs of about 4 MB each (165 MB for the
// 43 pictures); the page shows them at 420 CSS px at most. This writes a
// `<name>.webp` next to every `<name>.png` under public/lesson/img: 1024 px
// wide, about 80 KB, visually the same picture. ImageSlot.jsx asks for the
// .webp first and falls back to the .png, so dropping a new PNG in still
// "just works" before (or without) this step.
//
//   node scripts/optimize-images.mjs            convert what is new or changed
//   node scripts/optimize-images.mjs --force    convert everything again
//
// Needs the `cwebp` command (macOS: brew install webp). Without it nothing is
// written and the page keeps using the PNGs. The Vite plugin in
// vite.config.js runs this on `npm run dev` / `npm run build`, and again
// whenever a PNG is added or changed while the dev server is up.
import { spawn, spawnSync } from "node:child_process";
import { open, readdir, rename, rm, stat } from "node:fs/promises";
import { cpus } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const APP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const LESSON_IMG_DIR = join(APP_ROOT, "public", "lesson", "img");

const MAX_WIDTH = 1024; // 420 CSS px at 2x = 840 px, with a little headroom
const QUALITY = 86;

export const webpTwin = (png) => png.replace(/\.png$/i, ".webp");

let cwebpChecked = null;
export function hasCwebp() {
  if (cwebpChecked === null) {
    const r = spawnSync("cwebp", ["-version"], { stdio: "ignore" });
    cwebpChecked = !r.error && r.status === 0;
  }
  return cwebpChecked;
}

async function walk(dir, match = /\.png$/i) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const out = [];
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...await walk(p, match));
    else if (match.test(e.name)) out.push(p);
  }
  return out;
}

// Width from the PNG header (IHDR is always the first chunk).
async function pngWidth(file) {
  const fh = await open(file, "r");
  try {
    const buf = Buffer.alloc(24);
    await fh.read(buf, 0, 24, 0);
    return buf.toString("latin1", 12, 16) === "IHDR" ? buf.readUInt32BE(16) : 0;
  } finally {
    await fh.close();
  }
}

const mtime = (file) => stat(file).then((s) => s.mtimeMs, () => -1);

export async function isStale(png) {
  const [src, out] = await Promise.all([mtime(png), mtime(webpTwin(png))]);
  return out < src;
}

function run(cmd, args) {
  return new Promise((ok, fail) => {
    const p = spawn(cmd, args, { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => { err += d; });
    p.on("error", fail);
    p.on("close", (code) => (code === 0 ? ok() : fail(new Error(err.trim() || `${cmd} exited ${code}`))));
  });
}

// Written to a temp name, then renamed: the dev server never serves half a file.
export async function convertOne(png) {
  const out = webpTwin(png);
  const tmp = `${out}.tmp`;
  const args = ["-quiet", "-q", String(QUALITY), "-m", "6", "-sharp_yuv"];
  if (await pngWidth(png) > MAX_WIDTH) args.push("-resize", String(MAX_WIDTH), "0");
  try {
    await run("cwebp", [...args, png, "-o", tmp]);
    await rename(tmp, out);
  } catch (err) {
    await rm(tmp, { force: true });
    throw err;
  }
  return out;
}

// Returns { converted, upToDate, failed, tool }. Never throws for one bad
// picture: the page falls back to its PNG.
export async function optimizeLessonImages({ dir = LESSON_IMG_DIR, force = false, log = () => {} } = {}) {
  const pngs = await walk(dir);
  if (!hasCwebp()) return { converted: 0, upToDate: 0, failed: 0, tool: false, total: pngs.length };
  const todo = [];
  for (const png of pngs) if (force || await isStale(png)) todo.push(png);
  let converted = 0;
  let failed = 0;
  const queue = [...todo];
  const worker = async () => {
    for (let png = queue.shift(); png; png = queue.shift()) {
      try {
        await convertOne(png);
        converted++;
      } catch (err) {
        failed++;
        log(`  ! ${relative(dir, png)}: ${err.message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(8, cpus().length - 1)) }, worker));
  return { converted, upToDate: pngs.length - todo.length, failed, tool: true, total: pngs.length };
}

// What the page should load for each picture, keyed the way the page names
// it (`options/opt1-walk-a.png`): the .webp twin when it is up to date, else
// the PNG. A picture that is not in here does not exist. The production
// build bakes this in (see vite.config.js), so the page never has to probe
// for a missing file.
export async function lessonManifest(dir = LESSON_IMG_DIR) {
  const out = {};
  const rel = (file) => relative(dir, file).split(/[\\/]/).join("/");
  for (const png of await walk(dir)) out[rel(png)] = rel(await isStale(png) ? png : webpTwin(png));
  // A twin whose PNG original was cleared away still counts.
  for (const webp of await walk(dir, /\.webp$/i)) {
    const key = rel(webp).replace(/\.webp$/i, ".png");
    if (!(key in out)) out[key] = rel(webp);
  }
  return out;
}

// PNG originals that have an up-to-date .webp twin (the build drops them
// from dist: nothing would ever request them).
export async function redundantPngs(dir) {
  const out = [];
  for (const png of await walk(dir)) if (!await isStale(png)) out.push(png);
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const force = process.argv.includes("--force");
  const t0 = Date.now();
  const r = await optimizeLessonImages({ force, log: console.log });
  if (!r.tool) {
    console.log(`cwebp not found: ${r.total} lesson pictures stay PNG (macOS: brew install webp).`);
    process.exit(1);
  }
  console.log(`lesson pictures: ${r.converted} converted, ${r.upToDate} up to date, ${r.failed} failed `
    + `(${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  process.exit(r.failed ? 1 : 0);
}
