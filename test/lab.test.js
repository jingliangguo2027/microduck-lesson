// The lab's prototypes: every goal a page sets must be within reach, and what
// the pages say about the models must be what the models do.
import test from "node:test";
import assert from "node:assert/strict";
import {
  WALKS, totalOf, trainWeights, winnersOf, WIDTHS, climbHill, hillOutcome, TRIES, explore, exploreAverage,
  climbSteps, climbOutcome, PLANS, choiceFor, REAL_KEEP_PER_SECOND, KNOB, balance, knobScore, selfTune,
  boardAny, boardLeft,
} from "../src/lab/models.js";
import { LABS } from "../src/lab/labs.js";

const levers = (n, from = 1) => Array.from({ length: n }, (_, i) => i + from);

test("陈列室：九个小样，编号不重复，文字齐全", () => {
  assert.equal(LABS.length, 9);
  assert.equal(new Set(LABS.map((l) => l.id)).size, 9);
  for (const l of LABS) for (const k of ["title", "kid", "teach", "math", "real"]) assert.ok(l[k], `${l.id}.${k}`);
});

test("调参台：五种走法都练得出来，练出来的就是总分最高的", () => {
  const reached = new Set();
  for (let a = 0; a <= 5; a++) for (let b = 0; b <= 5; b++) for (let c = 0; c <= 5; c++) {
    const top = winnersOf([a, b, c]);
    if (top.length === 1) reached.add(top[0]);
  }
  assert.equal(reached.size, WALKS.length);
  for (const w of [[1, 1, 0], [2, 2, 2], [0, 5, 0], [0, 0, 5], [5, 0, 0]]) {
    const [top] = winnersOf(w);
    const end = trainWeights(w).at(-1);
    const probs = end.probs ?? end;
    assert.equal(probs.indexOf(Math.max(...probs)), top, `${w}: ${WALKS.map((x) => totalOf(x, w))}`);
  }
});

test("分数山：太瘦迷路，适中到旗子，太胖偷懒", () => {
  const got = WIDTHS.map((w) => hillOutcome(climbHill(w), w));
  assert.deepEqual(got, ["lost", "lost", "lost", "lost", "there", "there", "there", "there", "lazy", "lazy"]);
});

test("好奇心：一点不好奇和太好奇都不如刚刚好，700 分拿得到", () => {
  const avg = levers(11, 0).map((c) => exploreAverage(c));
  assert.equal(Math.round(avg[0]), 300);
  const best = avg.indexOf(Math.max(...avg));
  assert.ok(best >= 1 && best <= 4, `best at ${best}`);
  assert.ok(avg[best] > avg[10] + 150);
  const totals = levers(40).map((s) => explore(2, s)[TRIES - 1].total);
  assert.ok(totals.filter((t) => t >= 700).length >= 8, `${totals}`);
});

test("蒙眼爬山：小步慢，中步到顶，大步来回跳，左边起步会困在小山上", () => {
  assert.equal(climbOutcome(climbSteps(45, 1)), "slow");
  for (const l of [2, 3, 4, 5, 6, 7]) assert.equal(climbOutcome(climbSteps(60, l)), "top", `lever ${l}`);
  for (const l of [8, 9, 10]) assert.equal(climbOutcome(climbSteps(60, l)), "jumping", `lever ${l}`);
  assert.equal(climbOutcome(climbSteps(12, 3)), "small");
});

test("眼光：越看越远，依次选猛冲、拖脚、好好走路；真实训练落在第 6 格", () => {
  const names = levers(11, 0).map((k) => PLANS[choiceFor(k)].name);
  assert.deepEqual(names, [...Array(5).fill("闷头猛冲"), "拖着脚走", ...Array(5).fill("好好走路")]);
  assert.equal(Math.round(REAL_KEEP_PER_SECOND * 10), 6);
});

test("两个旋钮：角落站不住，中间站得住，它自己从哪里开始都能找到", () => {
  assert.ok(balance(1, 1).length * KNOB.dt < 3);
  assert.ok(balance(4, 6).length * KNOB.dt > KNOB.secs - 0.1);
  for (const start of [[1, 1], [9, 1], [1, 9], [9, 9]]) {
    const end = selfTune(start).at(-1);
    assert.ok(end.score > 80, `${start} -> ${end.score}`);
  }
  assert.ok(knobScore(4, 6) > knobScore(9, 9));
});

test("转圈记分牌：来回扭能骗过牌子 1，骗不过牌子 2", () => {
  const wiggle = Array.from({ length: 80 }, (_, i) => (i % 2 ? -45 : 45));
  assert.equal(boardAny(wiggle), 100);
  assert.equal(boardLeft(wiggle), 0);
  assert.equal(boardLeft(Array(80).fill(45)), 100);
});
