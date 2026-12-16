// The arithmetic behind the lab's prototypes. Pure: no DOM, no timers, seeded
// randomness, so test/lab.test.js can check that every goal a page sets can
// really be reached. The two prototypes that run the real robot simulation
// (hand, ground) are in sim.js instead.
import { randomFrom, runPPO } from "../lesson/training.js";

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export function gaussFrom(rand) {
  return () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
}

// ── 调参台: three rules, how much each of them counts ─────────────────────
// The scores (0-10) are made up for teaching, not measured on the robot.
export const RULES = [
  { id: "speed", name: "跟上速度", color: "#2f7fe0" },
  { id: "steady", name: "身子稳", color: "#2f9e5f" },
  { id: "feet", name: "好好抬脚", color: "#eda100" },
];
export const WALKS = [
  { name: "站着不动", duck: "lazy", score: [2, 10, 0] },
  { name: "拖着脚走", duck: "s1", score: [7, 8, 1] },
  { name: "好好走路", duck: "s3", score: [8, 6, 8] },
  { name: "原地踏步", duck: "s2", score: [1, 4, 10] },
  { name: "闷头猛赶", duck: "sprint", score: [10, 2, 5] },
];
export const partsOf = (walk, weights) => walk.score.map((s, i) => s * weights[i]);
export const totalOf = (walk, weights) => partsOf(walk, weights).reduce((a, b) => a + b, 0);

// The same PPO as the training ground. What counts is how the rules compare to
// each other, so the pay is put back on the 0-10 scale of one rule.
export function trainWeights(weights, seed = 7) {
  const sum = weights.reduce((a, b) => a + b, 0);
  const moves = WALKS.map((w) => ({ total: sum ? totalOf(w, weights) / sum : 0 }));
  const history = runPPO({ moves }, { seed });
  // No rule, no reason to change: what would be left is drift, not learning.
  return sum ? history : history.map(() => history[0]);
}
// The moves that share the first place (more than one: a tie).
export function winnersOf(weights) {
  const t = WALKS.map((w) => totalOf(w, weights));
  const top = Math.max(...t);
  return top > 0 ? t.flatMap((x, i) => (x === top ? [i] : [])) : [];
}

// ── 分数山: the closer to the target, the higher ─────────────────────────
export const TARGET = 6; // of 0..10
export const WIDTHS = [0.8, 1.2, 1.7, 2.3, 4, 5, 6.5, 9, 15, 24]; // lever 1..10
export const EFFORT = 3; // moving is tiring: points lost per unit of speed
export const hillScore = (x, width) => 100 * Math.exp(-(((x - TARGET) / width) ** 2));
// 30 ducks that try speeds around what they do now, and shift towards the ones
// that paid better than the average. Returns their speeds, round after round.
export function climbHill(width, { rounds = 70, n = 30, seed = 3 } = {}) {
  const rand = randomFrom(seed);
  const gauss = gaussFrom(rand);
  const SPREAD = 0.55;
  let mean = 0.3;
  const history = [];
  for (let r = 0; r <= rounds; r++) {
    const xs = Array.from({ length: n }, () => clamp(mean + SPREAD * gauss(), 0, 10));
    history.push({ xs, mean });
    const pay = xs.map((x) => hillScore(x, width) - EFFORT * x + 2 * gauss());
    const avg = pay.reduce((a, b) => a + b, 0) / n;
    const dev = Math.sqrt(pay.reduce((a, b) => a + (b - avg) ** 2, 0) / n) + 1;
    const push = xs.reduce((a, x, i) => a + ((pay[i] - avg) / dev) * (x - mean), 0) / n / SPREAD;
    mean = clamp(mean + 0.28 * push, 0, 10);
  }
  return history;
}
// What became of them: "there", "lazy" (standing pays well enough) or "lost"
// (from where they stand no direction pays more than another).
export function hillOutcome(history, width) {
  const end = history[history.length - 1].mean;
  if (Math.abs(end - TARGET) < 1.6) return "there";
  return hillScore(0, width) > 50 ? "lazy" : "lost";
}

// ── 好奇心: use what you know, or try something else ─────────────────────
export const TRIES = 100;
export const DOORS = [
  { name: "站着不动", duck: "lazy", pay: 3, color: "#b9b1a4" },
  { name: "原地踏步", duck: "s2", pay: 4, color: "#2f7fe0" },
  { name: "躺着不动", duck: "lying", pay: 2, color: "#e0559b" },
  { name: "乱动", duck: "s0", pay: 1, color: "#5b3fc0" },
  { name: "好好走路", duck: "s3", pay: 9, color: "#eda100" },
];
// curiosity 0..10: so many of ten tries are spent on a move picked blindly.
export function explore(curiosity, seed = 1) {
  const rand = randomFrom(seed * 7919 + 13);
  const known = DOORS.map((d, i) => (i === 0 ? d.pay : null)); // it knows how to stand
  const log = [];
  let total = 0;
  for (let t = 0; t < TRIES; t++) {
    const curious = rand() < curiosity / 10;
    let k = 0;
    if (curious) k = Math.floor(rand() * DOORS.length);
    else known.forEach((p, i) => { if (p !== null && p > known[k]) k = i; });
    const found = known[k] === null;
    known[k] = DOORS[k].pay;
    total += DOORS[k].pay;
    log.push({ k, curious, found, total });
  }
  return log;
}
export function exploreAverage(curiosity, ducks = 400) {
  let sum = 0;
  for (let s = 0; s < ducks; s++) sum += explore(curiosity, 1000 + s)[TRIES - 1].total;
  return sum / ducks;
}

// ── 蒙眼爬山: feel the slope, take a step ────────────────────────────────
export const MOUNTAIN = { small: 24, big: 70 }; // where the two tops are, of 0..100
export const height = (x) =>
  46 * Math.exp(-(((x - MOUNTAIN.small) / 11) ** 2)) + 96 * Math.exp(-(((x - MOUNTAIN.big) / 17) ** 2));
export const slope = (x) => (height(x + 0.01) - height(x - 0.01)) / 0.02;
export const STRIDES = [0.1, 0.25, 0.5, 0.9, 1.4, 2, 2.7, 3.5, 5, 8]; // lever 1..10: step = stride x slope
export const stepFrom = (x, lever) => clamp(x + STRIDES[lever - 1] * slope(x), 0, 100);
export function climbSteps(start, lever, n = 40) {
  const path = [start];
  for (let i = 0; i < n; i++) path.push(stepFrom(path[i], lever));
  return path;
}
// "top", "small" (stuck on the small hill), "jumping" (over the top and back)
// or "slow" (still on its way).
export function climbOutcome(path) {
  const x = path[path.length - 1];
  // The last few steps, not only the last one: a big jumper lands near a top
  // now and then.
  const late = path.slice(-6);
  if (late.some((p, i) => i && Math.abs(p - late[i - 1]) > 4)) return "jumping";
  if (Math.abs(x - MOUNTAIN.big) < 4) return "top";
  if (Math.abs(x - MOUNTAIN.small) < 4) return "small";
  return "slow";
}

// ── 眼光: points that come later count for less ──────────────────────────
export const PLANS = [
  { name: "闷头猛冲", duck: "sprint", pay: [7, 0, 0, 0, 0, 0, 0, 0], note: "第 1 秒分很高，然后就摔倒了" },
  { name: "拖着脚走", duck: "s1", pay: [4, 4, 4, 4, 4, 4, 4, 4], note: "每秒都有一点分" },
  { name: "好好走路", duck: "s3", pay: [1, 5, 7, 7, 7, 7, 7, 7], note: "刚开始分少，走稳了以后分很高" },
];
// keep 0..10: each second keeps so many tenths of what the one before it did.
export const seen = (pay, keep) => pay.map((p, t) => p * (keep / 10) ** t);
export const seenTotal = (pay, keep) => seen(pay, keep).reduce((a, b) => a + b, 0);
export function choiceFor(keep) {
  const t = PLANS.map((p) => seenTotal(p.pay, keep));
  return t.indexOf(Math.max(...t));
}
// The real training: 0.99 per control step, 50 steps a second.
export const REAL_KEEP_PER_SECOND = 0.99 ** 50;

// ── 两个旋钮的大脑: a duck that balances on its feet ─────────────────────
// An upside-down pendulum. The "brain" is one line:
//   push back = a x (how far it leans) + b x (how fast it leans)
export const KNOB = { max: 10, secs: 8, dt: 0.02, fall: 0.7 };
const GRAVITY = 14;
export function balance(a, b, seed = 1) {
  const gauss = gaussFrom(randomFrom(seed * 104729 + 5));
  const path = [];
  let lean = 0.1 * (seed % 2 ? 1 : -1);
  let rate = 0;
  const late = [0, 0, 0, 0, 0]; // the push arrives 5 ticks late, as on the robot
  for (let t = 0; t < KNOB.secs / KNOB.dt; t++) {
    path.push(lean);
    if (Math.abs(lean) > KNOB.fall) break;
    late.push(clamp(-(a * 9 * lean + b * 1.9 * rate), -14, 14));
    const gust = gauss() * 4.5;
    rate += (GRAVITY * Math.sin(lean) + late.shift() + gust) * KNOB.dt;
    lean += rate * KNOB.dt;
  }
  return path;
}
// Seconds on its feet, minus a little for wobbling: 0..100.
export function knobScore(a, b) {
  let sum = 0;
  for (let s = 1; s <= 6; s++) {
    const path = balance(a, b, s);
    const stood = (path.length * KNOB.dt) / KNOB.secs;
    const wobble = path.reduce((x, y) => x + Math.abs(y), 0) / path.length;
    sum += stood * (1 - Math.min(0.6, wobble * 2.2));
  }
  return (sum / 6) * 100;
}
// It turns its own knobs: 8 tries around where it is, then over to the middle
// of the best three.
export function selfTune(start, { rounds = 14, seed = 4 } = {}) {
  const gauss = gaussFrom(randomFrom(seed));
  let at = [...start];
  const history = [];
  for (let r = 0; r < rounds; r++) {
    const reach = Math.max(0.5, 2.2 - r * 0.15);
    const tries = Array.from({ length: 8 }, () => {
      const a = clamp(at[0] + reach * gauss(), 0, KNOB.max);
      const b = clamp(at[1] + reach * gauss(), 0, KNOB.max);
      return { a, b, score: knobScore(a, b) };
    });
    const here = { a: at[0], b: at[1], score: knobScore(...at) };
    const best = [...tries, here].sort((x, y) => y.score - x.score).slice(0, 3);
    const from = at;
    at = [0, 1].map((i) => best.reduce((s, t) => s + (i ? t.b : t.a), 0) / 3);
    history.push({ from, tries, to: at, score: knobScore(...at) });
  }
  return history;
}

// ── 转圈记分牌: does the direction count? ────────────────────────────────
// `turns`: degrees, left is positive.
export const boardAny = (turns) => turns.reduce((a, t) => a + Math.abs(t), 0) / 36;
export const boardLeft = (turns) => turns.reduce((a, t) => a + t, 0) / 36;
