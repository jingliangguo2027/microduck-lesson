// The duck on its ball, alive: steps the physics of ball.js in real time and
// writes straight to the DOM (60 times a second is no business of React's).
import { useCallback, useEffect, useMemo, useRef } from "react";
import { newBall, tick, DT, BALLS, MAX_PUSH, pushes } from "./ball.js";
import { DuckPic } from "../parts.jsx";

const ROLL = 150; // px of ground for one unit of x

// `brain(s)`: the push, asked every tick. `onFell(s, seen)`; `onTime(s)`: after
// every frame. seen = the last moments, { lean, push }.
export function useBall({ kind, brain, onFell, onTime }) {
  const root = useRef(null);
  const now = useRef(null);
  const raf = useRef(0);
  const seen = useRef([]);
  const poked = useRef(0);
  const fns = useRef({});
  fns.current = { brain, onFell, onTime };

  const draw = useCallback(() => {
    const el = root.current;
    const s = now.current;
    if (!el || !s) return;
    const set = (k, v) => el.style.setProperty(k, v);
    set("--lean", `${(s.lean * 57.3).toFixed(2)}deg`);
    set("--x", `${(-s.x * ROLL).toFixed(1)}px`);
    set("--spin", `${((s.x * ROLL) / (BALLS[s.kind].r * 80) * 57.3).toFixed(1)}deg`);
    set("--push", Math.max(-1, Math.min(1, s.push / MAX_PUSH * 1.6)).toFixed(3));
    const t = el.querySelector(".bclock b");
    if (t) t.textContent = s.t.toFixed(1);
  }, []);
  const stop = useCallback(() => cancelAnimationFrame(raf.current), []);
  const put = useCallback((seed = 1, lean) => { // on the ball, at rest
    stop();
    now.current = newBall(kind, seed, lean);
    seen.current = [];
    root.current?.classList.remove("is-down", "is-left", "is-right");
    draw();
  }, [kind, stop, draw]);
  const start = useCallback((seed) => {
    put(seed);
    let last = performance.now();
    let owed = 0;
    const frame = (t) => {
      const s = now.current;
      owed += Math.min(0.1, (t - last) / 1000);
      last = t;
      while (owed >= DT && !s.fell) {
        owed -= DT;
        const push = fns.current.brain(s);
        tick(s, push, { poke: poked.current });
        poked.current = 0;
        seen.current.push({ lean: s.lean, push });
        if (seen.current.length > 120) seen.current.shift();
      }
      draw();
      if (s.fell) {
        root.current?.classList.add("is-down", s.lean > 0 ? "is-right" : "is-left");
        fns.current.onFell?.(s, seen.current);
        return;
      }
      raf.current = requestAnimationFrame(frame); // (asked before onTime: it may stop us)
      fns.current.onTime?.(s);
    };
    raf.current = requestAnimationFrame(frame);
  }, [put, draw]);
  const poke = useCallback((v) => { poked.current += v; }, []);
  useEffect(() => { put(1, 0); return stop; }, [put, stop]);
  return useMemo(() => ({ root, start, stop, put, poke, now }), [start, stop, put, poke]);
}

// Bars that follow the two looks of the duck and what the knobs make of them.
export function showPushes(el, s, a, b) {
  if (!el) return;
  const [p, q] = pushes(a, b, s);
  const c = (v, m) => Math.max(-1, Math.min(1, v / m)).toFixed(3);
  el.style.setProperty("--see-a", c(s.lean, 0.5));
  el.style.setProperty("--see-b", c(s.rate, 1.5));
  el.style.setProperty("--do-a", c(p, 6));
  el.style.setProperty("--do-b", c(q, 6));
}

export function BallScene({ ball, kind, pose = "step", clock = true, goal, extra }) {
  return (
    <div className={`bscene is-${kind}`} ref={ball.root} style={{ "--r": BALLS[kind].r }}>
      <i className="bhill" /><i className="bground" />
      <div className="bplace">
        <i className="bupright" />
        <div className="bball"><i /></div>
        <div className="bduck"><span className="bduck-up"><DuckPic pose={pose} /></span><span className="bduck-down"><DuckPic pose="fall" /></span></div>
        <i className="bpush is-l" /><i className="bpush is-r" />
      </div>
      {clock && <p className="bclock"><b>0.0</b> 秒{goal && <small>目标 {goal} 秒</small>}</p>}
      {extra}
    </div>
  );
}
