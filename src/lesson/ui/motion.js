// Small motion helpers on the Web Animations API (no library): things on the
// board never jump, they travel. Everything here only animates `transform`,
// `opacity` or one height, and does nothing when the system asks for less
// motion (the layout is already final when these run).
import { useCallback, useLayoutEffect, useRef } from "react";

export const EASE = "cubic-bezier(0.22, 0.9, 0.26, 1)";

export const calm = () =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

// Scroll `el` into view if it is not: gliding, or at once when calm.
export function bringIntoView(el) {
  el?.scrollIntoView({ block: "nearest", behavior: calm() ? "auto" : "smooth" });
}

const between = (from, to) => ({
  dx: from.left + from.width / 2 - (to.left + to.width / 2),
  dy: from.top + from.height / 2 - (to.top + to.height / 2),
});

// `el` has just appeared; let it arrive from where `from` (a rect) was.
export function flyFrom(el, from, { duration = 440 } = {}) {
  if (!el || !from || calm()) return;
  const to = el.getBoundingClientRect();
  if (!to.width) return;
  const { dx, dy } = between(from, to);
  el.animate(
    [{ transform: `translate(${dx}px, ${dy}px) scale(${from.width / to.width})` }, { transform: "none" }],
    { duration, easing: EASE },
  );
}

// A copy of an element that has left the page, drawn where it was. React is
// done with the original; the copy lives in the round's root (whose sizes it
// was drawn with) until it is gone.
function ghostOf(el, rect) {
  const layer = document.querySelector(".meet");
  if (!layer) return null;
  const g = el.cloneNode(true);
  g.removeAttribute("data-glide");
  g.setAttribute("aria-hidden", "true");
  g.inert = true;
  // rect is the box AFTER any tilt; the copy is laid out by its own size.
  Object.assign(g.style, {
    position: "fixed", margin: 0, zIndex: 8, animation: "none", transition: "none", pointerEvents: "none",
    width: `${el.dataset.w}px`, height: `${el.dataset.h}px`,
    left: `${rect.left + rect.width / 2 - el.dataset.w / 2}px`,
    top: `${rect.top + rect.height / 2 - el.dataset.h / 2}px`,
  });
  layer.appendChild(g);
  return g;
}

function play(g, frames, options) {
  const a = g.animate(frames, { fill: "forwards", ...options });
  a.onfinish = () => g.remove();
  a.oncancel = () => g.remove();
}

// Layout changes as motion. Mark elements with data-glide="key" under `root`,
// call the returned take(exits) right BEFORE the change. After it:
//   - what is still there glides from its old place to the new one;
//   - what is gone leaves the way `exits[key]` says: "pop" (default: shrinks
//     away), "shrug" (shakes its head first), or { land: selector } (travels
//     to that element and becomes it).
export function useGlide(root) {
  const before = useRef(null);
  const take = useCallback((exits = {}) => {
    const items = new Map();
    for (const el of root.current?.querySelectorAll("[data-glide]") ?? []) {
      el.dataset.w = el.offsetWidth;
      el.dataset.h = el.offsetHeight;
      items.set(el.dataset.glide, { el, rect: el.getBoundingClientRect() });
    }
    before.current = { items, exits };
  }, [root]);

  useLayoutEffect(() => {
    if (!before.current) return;
    const { items, exits } = before.current;
    before.current = null;
    if (calm() || !root.current) return;
    const now = [...root.current.querySelectorAll("[data-glide]")];
    // Old glides off first, so that what is measured is the final layout.
    for (const el of now) for (const a of el.getAnimations()) if (a.id === "glide") a.cancel();
    const rects = now.map((el) => el.getBoundingClientRect());
    now.forEach((el, i) => {
      const old = items.get(el.dataset.glide);
      items.delete(el.dataset.glide);
      if (!old) return; // new here: it has its own entrance (CSS)
      const { dx, dy } = between(old.rect, rects[i]);
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      const a = el.animate(
        [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }],
        { duration: 460, easing: EASE },
      );
      a.id = "glide";
    });
    for (const [key, { el, rect }] of items) {
      const g = ghostOf(el, rect);
      if (!g) continue;
      const exit = exits[key] ?? "pop";
      const target = exit.land && root.current.querySelector(exit.land)?.getBoundingClientRect();
      if (target) {
        const { dx, dy } = between(target, rect);
        play(g, [
          { transform: "none", opacity: 1 },
          { transform: `translate(${dx * 0.9}px, ${dy * 0.9}px) scale(0.96)`, opacity: 1, offset: 0.7 },
          { transform: `translate(${dx}px, ${dy}px) scale(0.9)`, opacity: 0 },
        ], { duration: 460, easing: EASE });
      } else if (exit === "shrug") {
        play(g, [
          { transform: "none", opacity: 1 },
          { transform: "translateX(-7px)", opacity: 1, offset: 0.12 },
          { transform: "translateX(6px)", opacity: 1, offset: 0.26 },
          { transform: "translateX(-3px)", opacity: 1, offset: 0.4 },
          { transform: "none", opacity: 1, offset: 0.5 },
          { transform: "translateY(-10px) scale(0.72)", opacity: 0 },
        ], { duration: 620, easing: "ease-out" });
      } else {
        play(g, [
          { transform: "none", opacity: 1 },
          { transform: "translateY(-10px) scale(0.72)", opacity: 0 },
        ], { duration: 340, easing: "ease-out" });
      }
    }
  });
  return take;
}

// The height of a fold that opens, closes or changes its content. Returns the
// ref for the box; `onClosed` fires when there is nothing left to see.
export function useFoldHeight(id, onClosed) {
  const box = useRef(null);
  const last = useRef({ id, height: 0, anim: null });
  useLayoutEffect(() => {
    const el = box.current;
    const s = last.current;
    const natural = () => (id ? el.firstElementChild?.offsetHeight ?? 0 : 0);
    if (s.id !== id) {
      const from = s.anim ? el.getBoundingClientRect().height : s.height;
      s.anim?.cancel();
      s.id = id;
      el.style.height = id ? "" : "0px";
      el.style.overflow = "hidden"; // clips while it moves; open, it must not cut hover lifts
      const settle = () => {
        s.anim = null;
        if (id) el.style.overflow = "";
        else onClosed?.();
      };
      const to = natural();
      if (calm() || from === to) settle();
      else {
        s.anim = el.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: 360, easing: EASE });
        s.anim.onfinish = settle;
      }
    }
    s.height = natural();
  });
  return box;
}
