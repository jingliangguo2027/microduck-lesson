import { rm } from "node:fs/promises";
import { relative, resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import {
  LESSON_IMG_DIR, convertOne, hasCwebp, isStale, lessonManifest, optimizeLessonImages, redundantPngs,
} from "./scripts/optimize-images.mjs";

const MANIFEST_ID = "virtual:lesson-images";

// Lesson art is delivered as 4 MB PNGs; the page loads 80 KB WebP twins
// (see scripts/optimize-images.mjs). This keeps the twins in step with no
// manual step:
//   dev    converts what is new at startup (in the background) and again
//          whenever a PNG under public/lesson/img is added or changed;
//   build  converts first, then drops from dist the PNGs that have a twin
//          (165 MB the page would never ask for).
// Without the `cwebp` command it only warns: the page falls back to the PNGs.
//
// It also provides `virtual:lesson-images` to ImageSlot.jsx: in a build, the
// list of pictures that exist and the file to load for each, so a missing
// picture (art not drawn yet) costs no failed request and no flicker. In dev
// it is null and the page probes instead: a PNG dropped in shows on reload.
function lessonImages() {
  let config;
  const log = (msg) => config.logger.info(`[lesson-images] ${msg}`);
  const report = (r) => {
    if (!r.tool) {
      config.logger.warn(`[lesson-images] cwebp not found: ${r.total} pictures stay PNG `
        + "(about 4 MB each). macOS: brew install webp");
    } else if (r.converted || r.failed) {
      log(`${r.converted} converted, ${r.upToDate} up to date${r.failed ? `, ${r.failed} failed` : ""}`);
    }
  };
  return {
    name: "lesson-images",
    configResolved(c) { config = c; },
    resolveId(id) { return id === MANIFEST_ID ? `\0${MANIFEST_ID}` : null; },
    async load(id) {
      if (id !== `\0${MANIFEST_ID}`) return null;
      // buildStart (below) has finished converting by the time this runs.
      const manifest = config.command === "build" ? await lessonManifest() : null;
      return `export default ${JSON.stringify(manifest)};`;
    },
    async buildStart() {
      const job = optimizeLessonImages({ log }).then(report, (err) => log(`skipped: ${err.message}`));
      if (config.command === "build") await job; // dev: don't hold the server up
    },
    configureServer(server) {
      const onPng = async (file) => {
        if (!/\.png$/i.test(file) || !file.startsWith(LESSON_IMG_DIR) || !hasCwebp()) return;
        try {
          if (!await isStale(file)) return;
          await convertOne(file);
          log(`converted ${relative(LESSON_IMG_DIR, file)}`);
        } catch (err) {
          log(`could not convert ${relative(LESSON_IMG_DIR, file)}: ${err.message}`);
        }
      };
      server.watcher.on("add", onPng);
      server.watcher.on("change", onPng);
    },
    async closeBundle() {
      if (config.command !== "build") return;
      const out = resolve(config.root, config.build.outDir, "lesson", "img");
      const dropped = await redundantPngs(LESSON_IMG_DIR);
      await Promise.all(dropped.map((png) => rm(resolve(out, relative(LESSON_IMG_DIR, png)), { force: true })));
      if (dropped.length) log(`left ${dropped.length} PNG originals out of the build`);
    },
  };
}

export default defineConfig({
  // Deploy prefix: "/" standalone (the HF Space), "/play/" when the bundle
  // is served under the Microduck Academy (VITE_BASE=/play/ npm run build).
  // Runtime asset URLs are base-relative ("./assets", "./policies") so
  // only the bundle references in index.html depend on this.
  base: process.env.VITE_BASE || "/",
  plugins: [react(), lessonImages()],
  // MuJoCo WASM and onnxruntime-web stay on the CDN (dynamic import with
  // @vite-ignore in game/boot.js), exactly like the pre-Vite app: their
  // .wasm sidecars resolve relative to the CDN URL and never touch the
  // bundle.
  server: {
    port: 5173,
  },
  build: {
    // Keep the JS/CSS bundle out of dist/assets/: the game's static assets
    // (public/assets/) land there and must keep their historical URLs.
    assetsDir: "bundle",
    chunkSizeWarningLimit: 1500,
  },
});
