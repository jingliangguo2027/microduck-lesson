// The maze station's arithmetic. Pure: no DOM, no timers, seeded randomness.
//
// Everything the page shows is computed here, for real, in the browser: the
// duck of a round is whatever the student's arrows / halving / curiosity make of
// it. The learning is plain tabular Q-learning (one number per square and
// direction, learning rate 1; a square is worth half of the one it leads to), which is small enough to run in a few
// milliseconds and to be shown step by step.

export function randomFrom(seed) {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 0 up, 1 right, 2 down, 3 left
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

// "S" start, "P" pond, "F" a little fish, "#" hedge, "." path
export function parseMap(rows) {
  const w = rows[0].length;
  const cells = rows.join("").split("");
  const find = (c) => cells.indexOf(c);
  const map = {
    w, h: rows.length, cells, start: find("S"), pond: find("P"), fish: find("F"),
    open: cells.flatMap((c, i) => (c === "#" ? [] : [i])),
  };
  map.walk = map.open.filter((i) => i !== map.pond && i !== map.fish); // squares that need an answer
  map.dist = distances(map);
  return map;
}

// Where a step ends: the same square when a hedge or the edge is in the way.
export function step(map, i, d) {
  const x = (i % map.w) + DIRS[d][0];
  const y = Math.floor(i / map.w) + DIRS[d][1];
  if (x < 0 || y < 0 || x >= map.w || y >= map.h) return i;
  const j = y * map.w + x;
  return map.cells[j] === "#" ? i : j;
}

// Steps to the pond from every square (walking round the fish, which ends a walk).
function distances(map) {
  const dist = Array(map.cells.length).fill(Infinity);
  dist[map.pond] = 0;
  const queue = [map.pond];
  for (const i of queue) {
    for (let d = 0; d < 4; d++) {
      const j = step(map, i, d);
      if (j === map.fish || dist[j] <= dist[i] + 1) continue;
      dist[j] = dist[i] + 1;
      queue.push(j);
    }
  }
  return dist;
}

export const MAPS = {
  arrows: parseMap(["S.#P", ".#..", "...#"]),
  learn: parseMap(["S.#..", "#...P", "....#", "#.#.#"]),
  curious: parseMap(["F.S.#", "#.#..", "#...#", "..P.."]),
};

// ── level 1: one arrow per square ────────────────────────────────────────
// arrows: { square: direction }. The walk from `from`, until the pond, a hedge,
// a square without an arrow, or one it has been on before.
export function followArrows(map, arrows, from) {
  const path = [from];
  const seen = new Set([from]);
  for (let i = from; ;) {
    if (arrows[i] === undefined) return { path, end: "blank", at: i };
    const j = step(map, i, arrows[i]);
    if (j === i) return { path, end: "bump", at: i };
    path.push(j);
    if (j === map.pond) return { path, end: "pond", at: j };
    if (seen.has(j)) return { path, end: "loop", at: j };
    seen.add(j);
    i = j;
  }
}
// It is put down here, one after the other: the way in, then the dead end.
export const ARROW_STARTS = [MAPS.arrows.start, 1];

// ── levels 2 and 3: it learns by itself ──────────────────────────────────
export const POND = 32;
export const FISH = 2;
const KEEP = 0.5; // a square is worth half of the one it leads to

// Walks, and after every step: the square just left is worth half of the one
// stepped on. `home`: so many walks begin at the start, the rest anywhere (it
// gets to know every square). `table`: what it knows already.
// log: for every walk its steps { at, from, worth } (worth = the score written
// on the square it left).
export function learn(map, { curiosity = 0.3, walks = 40, most = 40, home = Infinity, seed = 1, table = null } = {}) {
  const rand = randomFrom(seed);
  const q = table ? table.map((r) => [...r]) : map.cells.map(() => [0, 0, 0, 0]);
  const worth = (i) => (i === map.pond ? POND : i === map.fish ? FISH : Math.max(...q[i]));
  const log = [];
  for (let n = 0; n < walks; n++) {
    let i = n < home ? map.start : map.walk[Math.floor(rand() * map.walk.length)];
    const steps = [{ at: i }];
    for (let t = 0; t < most; t++) {
      const d = rand() < curiosity ? Math.floor(rand() * 4) : best(q[i], rand);
      const j = step(map, i, d);
      q[i][d] = KEEP * worth(j);
      steps.push({ at: j, from: i, worth: worth(i) });
      i = j;
      if (i === map.pond || i === map.fish) break;
    }
    log.push(steps);
  }
  return { q, log, values: map.cells.map((c, i) => (c === "#" ? 0 : worth(i))) };
}

// The best direction; between equals it tosses a coin.
export function best(row, rand) {
  const top = Math.max(...row);
  const same = row.flatMap((v, d) => (v >= top - 1e-6 ? [d] : []));
  return same[Math.floor(rand() * same.length)];
}

// A walk of the duck that has learnt `q`. `curiosity`: how often it still strays.
export function walkBy(map, q, { from = map.start, seed = 1, curiosity = 0, most = 16 } = {}) {
  const rand = randomFrom(seed);
  const path = [from];
  let i = from;
  for (let t = 0; t < most; t++) {
    const d = rand() < curiosity ? Math.floor(rand() * 4) : best(q[i], rand);
    i = step(map, i, d);
    path.push(i);
    if (i === map.pond) return { path, end: "pond" };
    if (i === map.fish) return { path, end: "fish" };
  }
  return { path, end: "tired" };
}

// How many of 100 walks end where.
export function tally(map, q, options = {}) {
  const n = { pond: 0, fish: 0, tired: 0 };
  for (let s = 1; s <= 100; s++) n[walkBy(map, q, { ...options, seed: 500 + s }).end]++;
  return n;
}

// Level 2. The first two walks are shown step by step, and the student writes
// the score each of them adds: this seed has two short ones that add 16, then 8.
export const LEARN_SEED = 4520;
export const LEARN_WALKS = 30;
export const lessonWalks = (seed = LEARN_SEED) => learn(MAPS.learn, { walks: LEARN_WALKS, home: 2, seed });

// Level 3. It already knows the little fish next door.
export const FISH_TABLE = (() => {
  const { curious: map } = MAPS;
  const q = map.cells.map(() => [0, 0, 0, 0]);
  q[map.fish + 1][3] = FISH * KEEP;
  q[map.start][3] = FISH * KEEP * KEEP;
  return q;
})();
export const CURIOUS_WALKS = 500;
export const ENOUGH = 70; // of 100 walks have to end at the big pond
export function learnByCuriosity(lever, seed = 11) {
  const { curious: map } = MAPS;
  const curiosity = lever / 10;
  const out = learn(map, { curiosity, walks: CURIOUS_WALKS, most: 24, seed, table: FISH_TABLE });
  // Judged as it walks: still as curious as it was told to be.
  const n = tally(map, out.q, { curiosity });
  const knows = walkBy(map, out.q).end === "pond";
  const found = out.log.filter((w) => w.at(-1).at === map.pond).length;
  const visits = map.cells.map(() => 0);
  for (const w of out.log) for (const s of w) visits[s.at]++;
  return { ...out, lever, tally: n, found, visits, end: !knows ? "fish" : n.pond >= ENOUGH ? "pond" : "wander" };
}
