// What the two training scenes play. Pure: no DOM, no timers.
//   ui/TrainShow.jsx  the short show of every training: the points are planFor's;
//   ui/Training.jsx   the training ground (advanced): runs the PPO below.
//
// The real training (demo/train) runs PPO on a neural network with 14 joints,
// for an hour on a graphics card. No page can do that while a child waits. So
// the page runs the SAME algorithm on a smaller problem, for real, in a few
// milliseconds: the policy is not "an angle for every joint" but "how often do
// I use each of these five moves". What is kept is what the lesson is about:
//
//   1. try      4096 ducks act at once, each by the current policy, with chance;
//   2. score    the student's three reward rules give each duck its points;
//   3. compare  was it better or worse than the average? (the advantage)
//   4. learn    moves that did better become more likely, the others less -
//               by a small step only (PPO's clipping);
//   and again, 500 times.
//
// Nothing scripts which move wins: it wins because the rules pay it the most.
// That the points go UP for a loophole duck as nicely as for a good one is
// what the real training logs show too (demo/train/results).
import { OPTIMIZATIONS, MOVES } from "./lessonData.js";

export const DUCKS_AT_ONCE = 4096;
export const ITERATIONS = 500;

// Points a rule gives to a duck that does this move, in the order of
// MOVES[optId]: flailing, the good move, then the three loophole moves (in the
// order of the questions).
const RIGHT = {
  opt1: { walk: [0, 3, 1, 0, 0], turn: [0, 3, 0, 1, 0], fall: [0, 3, 1, 3, 0] },
  opt2: { foot: [1, 3, 0, 1, 0], body: [0, 3, 1, 0, 3], head: [0, 3, 1, 0, 2] },
  opt3: { shake: [0, 3, 0, 2, 3], turn: [0, 3, 0, 3, 0], stop: [0, 3, 0, 0, 1] },
};
// The same for the rule with the loophole. "一晃就扣分" is a penalty: it only
// takes points away, and the duck that never moves loses none.
const WRONG = {
  opt1: { walk: [1, 2, 12, 0, 0], turn: [1, 2, 0, 12, 0], fall: [2, 3, 2, 2, 12] },
  opt2: { foot: [1, 1, 12, 1, 0], body: [1, 0, 0, 12, 0], head: [-6, -5, -3, -5, 0] },
  opt3: { shake: [4, 1, 12, 1, 0], turn: [1, 4, 0, 12, 0], stop: [0, 1, 0, 0, 12] },
};

// A duck that has learnt nothing has no preference: every move is as likely as
// the next. It also keeps the first iteration readable: exactly the moves above
// the average grow and the others shrink (from an uneven start, a poor move can
// grow a little just because an even poorer and commoner one shrinks).
const START = [0.2, 0.2, 0.2, 0.2, 0.2];

// The training that breeds `duck` (a bad duck's id, or null for "all rules are
// right") under the student's picks.
//   moves   the five moves, with `points` per question and their `total`;
//   target  index of the move the rules pay the most;
//   hidden  moves the scene must not show close up: when two rules are wrong,
//           the lesson demonstrates one and must not give the other away. The
//           duck that would profit from the other one stays in the crowd.
export function planFor(optId, duck, picks = {}) {
  const opt = OPTIMIZATIONS.find((o) => o.id === optId);
  const moves = MOVES[optId].map((m, i) => {
    const points = {};
    let total = 0;
    for (const q of opt.questions) {
      const bad = q.options[q.options.a.correct ? "b" : "a"].wrongDuck;
      points[q.id] = (duck && bad === duck ? WRONG : RIGHT)[optId][q.id][i];
      total += points[q.id];
    }
    return { ...m, points, total };
  });
  const target = moves.reduce((best, m, i) => (m.total > moves[best].total ? i : best), 0);
  const hidden = opt.questions
    .map((q) => q.options[picks[q.id]]?.wrongDuck)
    .filter((d) => d && d !== duck);
  return { optId, moves, target, hidden };
}

// A small repeatable random source: the same training plays the same way.
export function randomFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function softmax(logits) {
  const top = Math.max(...logits);
  const e = logits.map((x) => Math.exp(x - top));
  const sum = e.reduce((a, b) => a + b, 0);
  return e.map((x) => x / sum);
}

const CLIP = 0.2; // the same clip range as the real training
const EPOCHS = 5; // ...and the same number of passes over each batch
const STEP = 0.0115; // learning rate: learns over a few hundred iterations, as the real one does
const CURIOSITY = 0.12; // entropy bonus: a few ducks always keep trying other moves
const LUCK = 1.5; // the same move does not always earn exactly the same

// PPO. Returns one entry per iteration, 0..iterations: the policy at that
// moment (`probs`) and what its 4096 ducks earned on average (`mean`).
export function runPPO(plan, { iterations = ITERATIONS, ducks = DUCKS_AT_ONCE, seed = 7 } = {}) {
  const rand = randomFrom(seed);
  const K = plan.moves.length;
  const pay = plan.moves.map((m) => m.total);
  const logits = START.map(Math.log);
  const history = [];
  for (let it = 0; it <= iterations; it++) {
    const old = softmax(logits);
    // 1 + 2: every duck draws a move from the policy and gets its points.
    const count = new Array(K).fill(0);
    const sum = new Array(K).fill(0);
    let all = 0;
    let squares = 0;
    for (let d = 0; d < ducks; d++) {
      let u = rand();
      let k = 0;
      while (k < K - 1 && u >= old[k]) u -= old[k++];
      const points = pay[k] + (rand() + rand() - 1) * LUCK;
      count[k]++;
      sum[k] += points;
      all += points;
      squares += points * points;
    }
    const mean = all / ducks;
    const spread = Math.sqrt(Math.max(squares / ducks - mean * mean, 1e-6));
    history.push({ probs: old, mean });
    // 3: better or worse than the average, per move.
    const advantage = sum.map((s, k) => (count[k] ? (s / count[k] - mean) / spread : 0));
    // 4: gradient steps on the clipped objective. Once a move has become
    // CLIP more (or less) likely than it was, it gets no further push.
    for (let e = 0; e < EPOCHS; e++) {
      const now = softmax(logits);
      const entropy = -now.reduce((acc, p) => acc + p * Math.log(p), 0);
      const push = now.map((p, k) => {
        const ratio = p / old[k];
        const clipped = advantage[k] > 0 ? ratio > 1 + CLIP : ratio < 1 - CLIP;
        return clipped ? 0 : (count[k] / ducks) * ratio * advantage[k];
      });
      const total = push.reduce((a, b) => a + b, 0);
      for (let k = 0; k < K; k++) {
        const curious = -now[k] * (Math.log(now[k]) + entropy);
        logits[k] += STEP * (push[k] - now[k] * total + CURIOSITY * curious);
      }
    }
  }
  return history;
}

// ── what the two scenes draw from it ───────────────────────────────────
// The short show: the moves the duck tries before our eyes (indices), `n` at
// most, the one the rules pay the most last. It starts with flailing.
export function triesFor(plan, n) {
  const others = plan.moves.map((_, i) => i)
    .filter((i) => i !== plan.target && !plan.hidden.includes(plan.moves[i].duck));
  return [...others.slice(0, n - 1), plan.target];
}

// The training ground: HERD ducks stand for the 4096, each in the pen of the
// move it does. Returns the move of every duck. `now`: where they stand - only
// as many as needed change pens.
export const HERD = 100;
export function seat(probs, now = null) {
  const want = probs.map((p) => Math.floor(p * HERD));
  const rest = probs.map((p, k) => [p * HERD - want[k], k]).sort((a, b) => b[0] - a[0]);
  for (let i = 0, left = HERD - want.reduce((a, b) => a + b, 0); i < left; i++) want[rest[i][1]]++;
  if (!now) return want.flatMap((n, k) => new Array(n).fill(k));
  const more = want.map((n, k) => n - now.filter((x) => x === k).length);
  const out = [...now];
  for (let i = HERD - 1; i >= 0; i--) {
    if (more[out[i]] >= 0) continue;
    const to = more.findIndex((n) => n > 0);
    more[out[i]]++;
    more[to]--;
    out[i] = to;
  }
  return out;
}
