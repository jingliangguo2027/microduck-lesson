// The ball station's arithmetic: a duck that balances on a rolling ball. Pure,
// seeded, the same for the student's hands, for the rules and for the knobs.
//
// It is an upside-down pendulum on a thing that moves. Leaning makes it lean
// more; rolling the ball TOWARDS the side it leans to brings it back up (like a
// broom on the palm of a hand). The "brain" of rounds 2 and 3 is one line:
//   push = a x (how far it leans) + b x (how fast it leans)
import { randomFrom } from "../maze/maze.js";

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const gaussFrom = (rand) => () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());

export const DT = 1 / 60;
export const FALL = 0.62; // rad: further than this and it is off the ball
export const MAX_PUSH = 14;
export const SECS = 8; // one go
export const KNOB_MAX = 10;

// hand   level 1, for the student's own hands: slow and heavy;
// small  level 2, for the knobs. Its pushes arrive a sixth of a second late, so
//        too strong is as bad as too weak: what works lies in the middle;
// big    level 3: tips faster and answers more strongly.
export const BALLS = {
  hand: { tip: 1.5, drag: 1, push: 0.6, late: 2, gust: 1.1, r: 1 },
  small: { tip: 4, drag: 0.5, push: 1.5, late: 10, gust: 1.5, r: 1 },
  big: { tip: 5, drag: 0.3, push: 2, late: 8, gust: 2.2, r: 1.3 },
};
export const HAND_PUSH = 4; // a key held down

export function newBall(ball = "small", seed = 1, lean = null) {
  const rand = randomFrom(seed * 131 + 7);
  return {
    kind: ball, lean: lean ?? 0.07 * (seed % 2 ? 1 : -1), rate: 0, x: 0, v: 0, t: 0, fell: false,
    push: 0, late: Array(BALLS[ball].late).fill(0), gauss: gaussFrom(rand), wind: 0,
  };
}

// One tick. `push`: to the right is positive. `poke`: a shove (rad/s).
export function tick(s, push, { poke = 0, calm = false } = {}) {
  if (s.fell) return s;
  const b = BALLS[s.kind];
  const want = clamp(push, -MAX_PUSH, MAX_PUSH);
  s.late.push(want);
  s.push = s.late.shift(); // what it decides arrives a moment later
  // a soft gust that wanders, never a jolt
  s.wind = calm ? 0 : s.wind * 0.97 + s.gauss() * b.gust * 0.24;
  s.rate += (b.tip * Math.sin(s.lean) - b.drag * s.rate - b.push * s.push * Math.cos(s.lean) + s.wind) * DT + poke;
  s.lean += s.rate * DT;
  s.v = s.v * 0.985 + s.push * DT; // the ball rolls where it is pushed
  s.x += s.v * DT;
  s.t += DT;
  if (Math.abs(s.lean) > FALL) s.fell = true;
  return s;
}

// The brain of levels 2 and 3: two knobs.
export const pushes = (a, b, s) => [a * 2 * s.lean, b * 0.8 * s.rate];
export const knobs = (a, b) => (s) => { const [p, q] = pushes(a, b, s); return p + q; };

// One go: how long it stood, how much it swayed (mean lean, rad).
export function go(brain, { ball = "small", seed = 1, secs = SECS } = {}) {
  const s = newBall(ball, seed);
  let sway = 0;
  let n = 0;
  while (s.t < secs && !s.fell) {
    tick(s, brain(s));
    sway += Math.abs(s.lean); n++;
  }
  return { stood: Math.min(s.t, secs), fell: s.fell, sway: sway / n };
}
export const GOES = 8; // one setting is tried this often: once could be luck
export function many(a, b, ball = "small") {
  const all = Array.from({ length: GOES }, (_, i) => go(knobs(a, b), { ball, seed: i + 1 }));
  const mean = (f) => all.reduce((x, r) => x + f(r), 0) / GOES;
  return { goes: all.map((r) => !r.fell), held: all.filter((r) => !r.fell).length, stood: mean((r) => r.stood), sway: mean((r) => r.sway) };
}

// Which turn of one knob helps most from here: ["a", 2], ["b", -2]... or null.
export function advice(a, b, ball = "small") {
  const here = many(a, b, ball);
  let best = null;
  for (const [k, by] of [["a", 2], ["a", -2], ["b", 2], ["b", -2]]) {
    const [x, y] = [k === "a" ? a + by : a, k === "b" ? b + by : b];
    if (x < 0 || y < 0 || x > KNOB_MAX || y > KNOB_MAX) continue;
    const r = many(x, y, ball);
    if (better(r, best?.r ?? here)) best = { k, by, r };
  }
  return best && [best.k, best.by];
}

// Level 3: it turns its knobs by itself. Try something near the best so far,
// keep it if it stood longer (both at the full time: if it swayed less).
export const better = (x, y) => (Math.abs(x.stood - y.stood) > 0.05 ? x.stood > y.stood : x.sway < y.sway - 1e-4);
export const TUNE = { start: [1, 1], rounds: 40, seed: 138 };
export function selfTune({ start, rounds, seed } = TUNE, ball = "big") {
  const gauss = gaussFrom(randomFrom(seed));
  let best = { a: start[0], b: start[1], ...many(start[0], start[1], ball) };
  const log = [{ ...best, kept: true, before: null }];
  for (let i = 0; i < rounds; i++) {
    const move = (v) => clamp(Math.round((v + gauss() * 1.6) * 2) / 2, 0, KNOB_MAX);
    const [a, b] = [move(best.a), move(best.b)];
    const now = { a, b, ...many(a, b, ball) };
    const kept = better(now, best);
    log.push({ ...now, kept, before: best });
    if (kept) best = now;
  }
  return { log, best };
}
