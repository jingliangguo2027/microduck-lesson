// Picture slot: art is delivered later by the product team. Dropping a PNG at
// the expected path makes it show up with no code change.
//
// Each picture is loaded as `<name>.webp` when that twin exists (written by
// scripts/optimize-images.mjs: 80 KB instead of 4 MB), else as the `.png`
// that was dropped in. Which one, and whether the picture exists at all:
//   - a production build knows from the list the build baked in
//     (`virtual:lesson-images`, see vite.config.js): no request is ever made
//     for a picture that is not there;
//   - the dev server has no such list (a PNG may be dropped in at any time),
//     so the page finds out by actually loading: .webp first, then .png.
//     NOT by HTTP status: Vite answers 200 (index.html) for unknown paths.
//
// What was found is remembered for the whole session and shared with
// preloadImages(), so a page whose art was preloaded paints it at once.
import { useEffect, useState } from "react";
import manifest from "virtual:lesson-images";
import { IconImage } from "./icons.jsx";

const BASE = "./lesson/img/";
const DEV = !!import.meta.env?.DEV;

export const optionImage = (optId, questionId, key) => `options/${optId}-${questionId}-${key}.png`;
export const problemImage = (optId, questionId) => `problem/${optId}-${questionId}.png`;
export const wrongImage = (duckId) => `wrong/${duckId}.png`;
export const stateImage = (stateId) => `state/${stateId}.png`;
export const mascotImage = (name) => `mascot/${name}.png`;
// The portrait of any duck of DUCKS: the four states, or one of the nine bad ones.
export const duckImage = (duck) => (/^s\d$/.test(duck) ? stateImage(duck) : wrongImage(duck));

const candidates = (path) => [BASE + path.replace(/\.png$/i, ".webp"), BASE + path];
const resolved = new Map(); // path -> url to load | null (no such picture)
const pending = new Map(); // path -> Promise<url | null>
const decoded = new Set(); // urls this session has already loaded and decoded
const drawings = new Map(); // url -> { from, top, bottom }: where the drawing is, under its title

if (manifest) {
  for (const [path, file] of Object.entries(manifest)) resolved.set(path, BASE + file);
}

// Every picture has its title drawn at the top, in one or two lines. A small
// slot shows the drawing only (the page prints the words as real text), so it
// has to know where the title ends. Measured on the picture itself, so art
// that is redrawn with a longer or lower title needs no number changed here.
// All in shares of the height: `from` = the title is above this line,
// `top` / `bottom` = first and last row of the drawing.
const PROBE = 128;
function measure(img) {
  const whole = { from: 0, top: 0, bottom: 1 };
  try {
    const c = document.createElement("canvas");
    c.width = PROBE; c.height = PROBE;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0, PROBE, PROBE);
    const px = g.getImageData(0, 0, PROBE, PROBE).data;
    // Rows with ink in them (the dark brown of titles and outlines), as bands.
    const bands = [];
    for (let y = 0; y < PROBE; y++) {
      let ink = false;
      for (let x = 0; x < PROBE && !ink; x++) {
        const i = (y * PROBE + x) * 4;
        ink = px[i] + px[i + 1] + px[i + 2] < 330;
      }
      if (!ink) continue;
      const last = bands[bands.length - 1];
      if (last && y - last[1] <= 1) last[1] = y;
      else bands.push([y, y]);
    }
    // A line of text starts in the top fifth and is 4-16 % tall: less is a
    // sparkle, more is the drawing. (Checked on all 52 pictures.)
    const isText = ([a, b]) => a < PROBE * 0.21 && b - a >= PROBE * 0.04 && b - a <= PROBE * 0.16;
    const text = bands.filter(isText);
    const rest = bands.slice(text.length ? bands.indexOf(text[text.length - 1]) + 1 : 0);
    if (!rest.length) return whole;
    return {
      from: text.length ? (text[text.length - 1][1] + 2) / PROBE : 0,
      top: rest[0][0] / PROBE,
      bottom: (rest[rest.length - 1][1] + 1) / PROBE,
    };
  } catch {
    return whole; // no canvas: show the picture whole
  }
}

// Where the title of a loaded picture ends (share of its height).
export const titleEnd = (url) => drawings.get(url)?.from ?? 0;

// Places a square picture in a slot of `ratio` (width / height): everything
// from under the title down, the drawing centred, no empty strip.
function cropStyle(url, ratio) {
  const { from, top, bottom } = drawings.get(url) ?? { from: 0, top: 0, bottom: 1 };
  const tall = Math.min(1 / ratio, 1 - from); // share of the picture's height on show
  const zoom = 1 / ratio / tall;
  const y = Math.min(Math.max((top + bottom) / 2 - tall / 2, from), 1 - tall);
  return {
    width: `${zoom * 100}%`, height: "auto", maxWidth: "none", aspectRatio: "1 / 1",
    marginLeft: `${(1 - zoom) * 50}%`, marginTop: `${-y * zoom * 100}%`,
  };
}

function loads(url) {
  return new Promise((done) => {
    const img = new Image();
    img.decoding = "async";
    const ok = () => { drawings.set(url, measure(img)); decoded.add(url); done(true); };
    img.onload = () => {
      // Decoded up front, so showing it later costs no frame.
      if (img.decode) img.decode().then(ok, ok);
      else ok();
    };
    img.onerror = () => done(false);
    img.src = url;
  });
}

async function find(path) {
  if (manifest) {
    const url = resolved.get(path) ?? null;
    resolved.set(path, url);
    if (url && !decoded.has(url)) await loads(url);
    return url;
  }
  let found = null;
  for (const url of candidates(path)) {
    if (await loads(url)) { found = url; break; }
  }
  resolved.set(path, found);
  return found;
}

// Loads and decodes the picture. Resolves to its url, or null when the
// picture does not exist.
export function preloadImage(path) {
  const known = resolved.get(path);
  if (known === null || (known && decoded.has(known))) return Promise.resolve(known);
  if (!pending.has(path)) {
    pending.set(path, find(path).finally(() => pending.delete(path)));
  }
  return pending.get(path);
}

// One after the other, in the order given (first = needed first): a slow
// connection is not split between pictures the student may never reach.
export function preloadImages(paths) {
  return paths.reduce((chain, p) => chain.then(() => preloadImage(p)), Promise.resolve());
}

// undefined = still finding out (dev only), null = no such picture, else its url.
function useImage(path) {
  const [, redraw] = useState(0);
  const known = manifest ? (resolved.get(path) ?? null) : resolved.get(path);
  useEffect(() => {
    if (known !== undefined) return undefined;
    let live = true;
    preloadImage(path).then(() => { if (live) redraw((n) => n + 1); });
    return () => { live = false; };
  }, [path, known]);
  return known;
}

// `caption`: the words drawn inside the picture. The page does not repeat them
// under it, so they stand in for the picture until it has loaded (or if it
// never does).
// `crop`: shows the drawing without its title, in a slot of this width / height.
export default function ImageSlot({ path, alt = "", caption = null, crop = null }) {
  const url = useImage(path);
  // Both are remembered per url, so a slot that is given another picture
  // starts clean. A picture decoded earlier (preloaded) counts as shown from
  // the first paint: it must not fade in again.
  const [loadedUrl, setLoadedUrl] = useState(null);
  const [failedUrl, setFailedUrl] = useState(null);
  const shown = !!url && (decoded.has(url) || loadedUrl === url);
  const failed = !!url && failedUrl === url;
  const shape = crop ? { aspectRatio: String(crop) } : undefined;

  if (url === null || failed) {
    // The file names are for whoever adds the art, not for students.
    return (
      <div className={`imgslot is-missing${DEV ? " is-dev" : ""}`} style={shape} title={DEV ? path : undefined}>
        {caption ? <strong className="imgslot-words">{caption}</strong> : <IconImage size={30} />}
        {DEV && <span className="imgslot-label">图片待添加</span>}
        {DEV && !caption && <span className="imgslot-file">{path.split("/").pop()}</span>}
      </div>
    );
  }
  return (
    <div className={`imgslot${shown ? " is-loaded" : ""}`} style={shape}>
      {caption && !shown && <span className="imgslot-caption" aria-hidden="true">{caption}</span>}
      {url && (
        <img
          src={url} alt={alt || caption || ""} draggable={false} decoding="async"
          style={crop && shown ? cropStyle(url, crop) : undefined}
          onLoad={(e) => {
            if (!drawings.has(url)) drawings.set(url, measure(e.currentTarget));
            decoded.add(url);
            setLoadedUrl(url);
          }}
          onError={() => setFailedUrl(url)}
        />
      )}
    </div>
  );
}
