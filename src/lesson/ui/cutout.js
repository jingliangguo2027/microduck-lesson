// The ducks of the training scene and of the cards stand free, without the
// plain background their pictures are drawn on. Cut out HERE, in the browser,
// from the same files the rest of the lesson shows: art that is redrawn needs
// no second version of itself.
//
// Works because every picture is drawn the same way: a plain (at most gently
// shaded) background, dark outlines around everything, the title on top.
// If anything goes wrong the caller gets null and shows the picture as it is.
import { useEffect, useState } from "react";
import { preloadImage, titleEnd } from "./ImageSlot.jsx";

const SIZE = 512; // enough for a 250 px card on a 2x screen
const cuts = new Map(); // path -> { url, ratio } | null
const pending = new Map();

const load = (url) => new Promise((ok, fail) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = fail;
  img.src = url;
});

function cut(img, from) {
  const c = document.createElement("canvas");
  c.width = SIZE; c.height = SIZE;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(img, 0, 0, SIZE, SIZE);
  const pic = g.getImageData(0, 0, SIZE, SIZE);
  const px = pic.data;
  const N = SIZE * SIZE;
  const skip = Math.ceil(from * SIZE); // rows of the title
  const isBg = new Uint8Array(N);
  // The background colour each background pixel was reached with: it follows a
  // gentle shading, it does not jump an outline.
  const near = new Float32Array(N * 3);
  const queue = new Int32Array(N);
  let tail = 0;
  const add = (i, r, gr, b, reach) => {
    if (isBg[i]) return;
    const o = i * 4;
    const d = Math.hypot(px[o] - r, px[o + 1] - gr, px[o + 2] - b);
    if (d > reach) return;
    isBg[i] = 1;
    near[i * 3] = r * 0.9 + px[o] * 0.1;
    near[i * 3 + 1] = gr * 0.9 + px[o + 1] * 0.1;
    near[i * 3 + 2] = b * 0.9 + px[o + 2] * 0.1;
    queue[tail++] = i;
  };
  const corner = (x, y) => { const o = (y * SIZE + x) * 4; return [px[o], px[o + 1], px[o + 2]]; };
  for (let y = 0; y < SIZE; y++) for (const x of [0, SIZE - 1]) add(y * SIZE + x, ...corner(x, y), 1);
  for (let x = 0; x < SIZE; x++) for (const y of [0, SIZE - 1]) add(y * SIZE + x, ...corner(x, y), 1);
  for (let head = 0; head < tail; head++) {
    const i = queue[head];
    const x = i % SIZE;
    const [r, gr, b] = [near[i * 3], near[i * 3 + 1], near[i * 3 + 2]];
    if (x > 0) add(i - 1, r, gr, b, 26);
    if (x < SIZE - 1) add(i + 1, r, gr, b, 26);
    if (i >= SIZE) add(i - SIZE, r, gr, b, 26);
    if (i < N - SIZE) add(i + SIZE, r, gr, b, 26);
  }
  // Background shut in by outlines (between the legs): the same colour as the
  // background overall, and more than a speck of it.
  const mean = [0, 0, 0];
  let bgCount = 0;
  for (let i = skip * SIZE; i < N; i++) {
    if (!isBg[i]) continue;
    bgCount++;
    for (let k = 0; k < 3; k++) mean[k] += px[i * 4 + k];
  }
  if (bgCount < N * 0.2) return null; // not a picture on a plain background
  for (let k = 0; k < 3; k++) mean[k] /= bgCount;
  const seen = new Uint8Array(N);
  const alike = (i) => !isBg[i] && !seen[i]
    && Math.hypot(px[i * 4] - mean[0], px[i * 4 + 1] - mean[1], px[i * 4 + 2] - mean[2]) < 16;
  for (let s = skip * SIZE; s < N; s++) {
    if (!alike(s)) continue;
    seen[s] = 1;
    const hole = [s];
    for (let h = 0; h < hole.length; h++) {
      const i = hole[h];
      for (const j of [i - 1, i + 1, i - SIZE, i + SIZE]) {
        if (j >= 0 && j < N && alike(j)) { seen[j] = 1; hole.push(j); }
      }
    }
    if (hole.length > 60) for (const i of hole) isBg[i] = 1;
  }
  // Out with the background; a pixel on its edge is a blend of the outline and
  // the background, so it keeps the outline's share only.
  let x0 = SIZE, x1 = 0, y0 = SIZE, y1 = 0;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      const o = i * 4;
      if (isBg[i] || y < skip) { px[o + 3] = 0; continue; }
      const edge = (x > 0 && isBg[i - 1]) || (x < SIZE - 1 && isBg[i + 1]) || (y > 0 && isBg[i - SIZE]) || (y < SIZE - 1 && isBg[i + SIZE]);
      if (edge) {
        const d = Math.hypot(px[o] - mean[0], px[o + 1] - mean[1], px[o + 2] - mean[2]);
        const a = Math.max(0.15, Math.min(1, d / 170));
        for (let k = 0; k < 3; k++) px[o + k] = Math.max(0, Math.min(255, (px[o + k] - (1 - a) * mean[k]) / a));
        px[o + 3] = Math.round(a * 255);
      }
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 <= x0 || y1 <= y0) return null;
  g.putImageData(pic, 0, 0);
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const out = document.createElement("canvas");
  out.width = w; out.height = h;
  out.getContext("2d").drawImage(c, x0, y0, w, h, 0, 0, w, h);
  return new Promise((ok) => out.toBlob((blob) => ok(blob && { url: URL.createObjectURL(blob), ratio: w / h }), "image/png"));
}

// Resolves to { url, ratio } (trimmed to the drawing), or null.
export function cutout(path) {
  if (cuts.has(path)) return Promise.resolve(cuts.get(path));
  if (!pending.has(path)) {
    const job = preloadImage(path)
      .then((url) => (url ? load(url).then((img) => cut(img, titleEnd(url))) : null))
      .catch(() => null)
      .then((done) => { cuts.set(path, done); pending.delete(path); return done; });
    pending.set(path, job);
  }
  return pending.get(path);
}

// One after the other, with a breath between them: each takes a few hundredths
// of a second, and nobody should feel it.
export function preloadCutouts(paths) {
  return paths.reduce((chain, p) => chain.then(() => (cuts.has(p) ? null
    : cutout(p).then(() => new Promise((r) => { setTimeout(r, 30); })))), Promise.resolve());
}

// undefined while it is being made.
export function useCutout(path) {
  const [, redraw] = useState(0);
  const known = cuts.get(path);
  useEffect(() => {
    if (cuts.has(path)) return undefined;
    let live = true;
    cutout(path).then(() => { if (live) redraw((n) => n + 1); });
    return () => { live = false; };
  }, [path]);
  return known;
}
