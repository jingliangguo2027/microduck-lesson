// Stations 1 and 2: every level can be finished, nobody gets stuck, and what
// the guide says is what the models do.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { MAPS, ARROW_STARTS, POND, learnByCuriosity, walkBy, step } from "../src/stages/maze/maze.js";
import {
  LESSON, ASK, DROPS, GOALS, arrowsStart, arrowsReduce, arrowsGuide, learnStart, learnReduce, learnGuide,
  curiousStart, curiousReduce, curiousGuide, curiousWon, typicalWalk,
} from "../src/stages/maze/levels.js";
import { many, advice, selfTune, newBall, tick, knobs, GOES, SECS, TUNE } from "../src/stages/ball/ball.js";
import {
  HAND_TRIES, HAND_GOAL, handStart, handReduce, handGuide, handWon, whyItFell, knobStart, knobReduce, knobGuide,
  TUNED, JUDGED, POKES, tuneStart, tuneReduce, tuneGuide,
} from "../src/stages/ball/levels.js";
import { STATIONS, ORDER } from "../src/stages/stations.js";

const run = (reduce, s, ...actions) => actions.reduce(reduce, s);
const toPond = (map) => Object.fromEntries(map.walk.map((i) => [i, [0, 1, 2, 3].find((d) => map.dist[step(map, i, d)] < map.dist[i])]));
const told = (g) => { assert.ok(g.title && g.text, JSON.stringify(g)); assert.ok(["sim", "lesson"].includes(g.at)); assert.doesNotMatch(g.title + g.text, /undefined|NaN|null/); return g; };

test("文案：每一站、每张卡都齐全，用到的图都在", () => {
  for (const id of ORDER) for (const k of ["name", "place", "sees", "does", "keeps", "learn", "meta"]) assert.ok(STATIONS[id][k], `${id}.${k}`);
  for (const id of ["maze", "ball"]) {
    assert.equal(STATIONS[id].cards.length, 3);
    assert.equal(STATIONS[id].report.learnt.length, 3);
    for (const c of STATIONS[id].cards) assert.ok(existsSync(new URL(`../public/stages/duck-${c.pose}.webp`, import.meta.url)));
  }
});

test("迷宫：三张图里，每一格都走得到池塘", () => {
  for (const map of Object.values(MAPS)) for (const i of map.walk) assert.ok(Number.isFinite(map.dist[i]));
});

test("画箭头：画对就过关；没画、撞墙、绕圈各有各的说法", () => {
  const map = MAPS.arrows;
  const draw = (arrows) => Object.entries(arrows).reduce((s, [at, dir]) => arrowsReduce(s, { type: "TURN", at: Number(at), dir }), arrowsStart());
  assert.equal(arrowsReduce(arrowsStart(), { type: "GO" }).phase, "draw");
  let s = draw(toPond(map));
  for (const _ of ARROW_STARTS) { s = run(arrowsReduce, s, { type: "GO" }, { type: "ARRIVED" }); told(arrowsGuide(s)); }
  assert.equal(s.phase, "won");
  for (const [arrows, end] of [[{ 1: 3 }, "blank"], [{ 0: 0 }, "bump"], [{ 0: 1, 1: 3 }, "loop"]]) {
    const bad = run(arrowsReduce, draw(arrows), { type: "GO" }, { type: "ARRIVED" });
    assert.equal(bad.phase, "bad"); assert.equal(bad.walk.end, end); told(arrowsGuide(bad));
  }
  // clicking round gives all four directions
  let c = arrowsStart(); const seen = [];
  for (let i = 0; i < 4; i++) { c = arrowsReduce(c, { type: "TURN", at: 0 }); seen.push(c.arrows[0]); }
  assert.deepEqual(seen, [0, 1, 2, 3]);
});

test("自己学：头两趟正好写下 16 和 8；学完每格都是前一格的一半，放哪儿都走最短的路", () => {
  const map = MAPS.learn;
  ASK.forEach((ask, r) => {
    const walk = LESSON.log[r];
    assert.equal(walk.at(-1).at, map.pond);
    assert.ok(walk.some((x) => x.worth === ask.half));
    assert.equal(ask.half * 2, ask.whole);
    assert.ok(ask.options.includes(ask.half));
    for (const n of ask.options) if (n !== ask.half) assert.ok(ask.no[n]);
  });
  assert.ok(!LESSON.log[0].some((x) => x.worth && x.worth !== 16));
  for (const i of map.walk) {
    assert.equal(LESSON.values[i], POND / 2 ** map.dist[i]);
    const w = walkBy(map, LESSON.q, { from: i });
    assert.equal(w.end, "pond"); assert.equal(w.path.length - 1, map.dist[i]);
  }
});

test("自己学：整关走得完，答错不会卡住", () => {
  let s = learnStart();
  for (const ask of ASK) {
    s = run(learnReduce, s, { type: "GO" }, { type: "ARRIVED" });
    for (const n of ask.options.filter((x) => x !== ask.half)) { s = learnReduce(s, { type: "ANSWER", n }); assert.equal(s.phase, "ask"); told(learnGuide(s)); }
    s = learnReduce(s, { type: "ANSWER", n: ask.half }); assert.equal(s.phase, "seen"); told(learnGuide(s));
  }
  s = run(learnReduce, s, { type: "GO" }, { type: "ARRIVED" });
  assert.equal(s.phase, "try");
  for (const at of MAPS.learn.walk.slice(0, DROPS)) { s = run(learnReduce, s, { type: "DROP", at }, { type: "ARRIVED" }); told(learnGuide(s)); }
  assert.equal(s.drops.length, DROPS);
});

test("好奇心：太小只吃小鱼，适中找到大池塘，太大老走神", () => {
  const ends = Array.from({ length: 11 }, (_, l) => learnByCuriosity(l));
  assert.deepEqual(ends.map((r) => r.end), [..."fffppppwwww"].map((c) => ({ f: "fish", p: "pond", w: "wander" })[c]));
  for (const r of ends) {
    assert.equal(r.tally.pond + r.tally.fish + r.tally.tired, 100);
    const most = Object.entries(r.tally).sort((a, b) => b[1] - a[1])[0][0];
    assert.equal(typicalWalk(r).end, most);
    let s = { ...curiousStart(), lever: r.lever };
    s = run(curiousReduce, s, { type: "GO" }, { type: "TRAINED" }, { type: "ARRIVED" });
    told(curiousGuide(s)); assert.ok(GOALS.some(([id]) => id === r.end));
  }
  let s = curiousStart();
  for (const to of [0, 10, 4]) { assert.ok(!curiousWon(s)); s = run(curiousReduce, s, { type: "LEVER", to }, { type: "GO" }, { type: "TRAINED" }, { type: "ARRIVED" }); }
  assert.ok(curiousWon(s));
});

// What a pair of hands does: a key while it leans, `late` ticks behind.
function hands(seed, late, sign = 1) {
  const s = newBall("hand", seed); const eyes = Array(late).fill([0, 0]); const seen = [];
  while (!s.fell && s.t < 20) {
    eyes.push([s.lean, s.rate]);
    const [l, r] = eyes.shift(); const e = l + 0.3 * r;
    const push = sign && Math.abs(e) > 0.08 ? 4 * Math.sign(e) * sign : 0;
    tick(s, push); seen.push({ lean: s.lean, push });
  }
  return { t: s.t, why: whyItFell(seen) };
}
test("用手救：做得到，也不容易；说得出为什么摔", () => {
  const tries = Array.from({ length: 7 }, (_, i) => hands(i + 1, 18));
  assert.ok(tries.some((x) => x.t >= HAND_GOAL) && tries.some((x) => x.t < HAND_GOAL));
  for (let i = 1; i <= 7; i++) { assert.equal(hands(i, 18, 0).why, "late"); assert.equal(hands(i, 18, -1).why, "wrong"); assert.ok(hands(i, 18, 0).t < HAND_GOAL); }
  let s = handStart();
  for (let i = 0; i < HAND_TRIES; i++) { assert.ok(!handWon(s)); s = run(handReduce, s, { type: "GO" }, { type: "FELL", t: 1.2, why: "late", side: 1 }); told(handGuide(s)); }
  assert.ok(handWon(s)); // after a few honest tries the lesson goes on
});

test("两个旋钮：一个不够；太轻太猛都会摔；照着提示拧，很快就能拧好", () => {
  for (let a = 0; a <= 10; a++) assert.ok(many(a, 0).held <= 2);
  assert.ok(many(10, 10).held <= 2);
  assert.equal(many(6, 5).held, GOES);
  for (let a0 = 0; a0 <= 10; a0++) for (let b0 = 0; b0 <= 10; b0++) {
    let k = { a: a0, b: b0 };
    for (let i = 0; i < 5 && many(k.a, k.b).held < GOES; i++) { const [id, by] = advice(k.a, k.b); k = { ...k, [id]: k[id] + by }; }
    assert.equal(many(k.a, k.b).held, GOES, `${a0},${b0}`);
  }
  let s = knobStart();
  assert.equal(knobReduce(s, { type: "TURN", knob: "b", to: 3 }), s); // not there yet
  for (const a of [3, 6]) s = run(knobReduce, s, { type: "TURN", knob: "a", to: a }, { type: "GO" }, { type: "FELL", t: 2 });
  assert.equal(s.knobs, 2); told(knobGuide(s));
  s = run(knobReduce, s, { type: "TURN", knob: "b", to: 1 }, { type: "GO" }, { type: "FELL", t: 2 }); told(knobGuide(s));
  s = run(knobReduce, s, { type: "TURN", knob: "b", to: 5 }, { type: "GO" }, { type: "HELD" });
  assert.equal(s.phase, "won"); told(knobGuide(s));
});

test("自己拧：越留越好，最后站得稳，还不在边上；推几下也不倒", () => {
  assert.deepEqual(selfTune().best, TUNED.best);
  assert.equal(TUNED.log.length, TUNE.rounds + 1);
  for (const x of TUNED.log.slice(1)) assert.ok(x.kept ? x.stood >= x.before.stood - 0.05 : true);
  const first = TUNED.log.slice(1, JUDGED + 1);
  assert.ok(first.some((x) => x.kept) && first.some((x) => !x.kept));
  for (const x of first) assert.ok(Math.abs(x.stood - x.before.stood) > 0.5); // plain to see
  const { a, b, held, stood } = TUNED.best;
  assert.equal(held, GOES); assert.equal(stood, SECS);
  assert.ok(a > 1 && a < 9 && b > 1 && b < 9);
  for (let at = 20; at < 200; at += 9) {
    const s = newBall("big", 1); const brain = knobs(a, b);
    for (let i = 0; i < 1200; i++) tick(s, brain(s), { poke: i >= at && (i - at) % 45 === 0 && i < at + 45 * POKES ? (((i - at) / 45) % 2 ? -0.75 : 0.75) : 0 });
    assert.ok(!s.fell, `poke at ${at}`);
  }
  let s = tuneReduce(tuneStart(), { type: "GO" });
  for (let i = 1; i <= JUDGED; i++) {
    const wrong = tuneReduce(s, { type: "JUDGE", keep: !TUNED.log[i].kept }); assert.equal(wrong.phase, "ask"); told(tuneGuide(wrong));
    s = tuneReduce(wrong, { type: "JUDGE", keep: TUNED.log[i].kept }); told(tuneGuide(s));
    s = tuneReduce(s, { type: "GO" });
  }
  assert.equal(s.phase, "auto");
  s = run(tuneReduce, s, { type: "TUNED" }, ...Array(POKES).fill({ type: "POKE" }));
  assert.equal(s.pokes, POKES); told(tuneGuide(s));
});
