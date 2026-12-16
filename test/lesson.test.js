import test from "node:test";
import assert from "node:assert/strict";

import {
  DUCKS, STATES, OPTIMIZATIONS, BAD_DUCKS, MOVES, CARDS, LOCKED, SAY, evaluate, bubblesFor, levelOf,
} from "../src/lesson/lessonData.js";
import {
  initialState, reduce, allPicked, allSpotted, nextOpen, roundIdx, duckKeyFor, currentOpt, labOptions,
  jobFor, deckFor, lastWon, LAST_STATE,
} from "../src/lesson/lessonMachine.js";
import { guideFor, fallMatters } from "../src/lesson/guide.js";
import { planFor, runPPO, triesFor, seat, ITERATIONS, HERD } from "../src/lesson/training.js";

const KEYS = ["a", "b"];
const combos = (opt) => {
  const [q0, q1, q2] = opt.questions;
  const out = [];
  for (const x of KEYS) for (const y of KEYS) for (const z of KEYS) {
    out.push({ [q0.id]: x, [q1.id]: y, [q2.id]: z });
  }
  return out;
};
const run = (s, ...actions) => actions.reduce(reduce, s);
// The lesson starts with the card the duck brought along; here it is taken.
const begin = (s = initialState(), stateIdx = 0) => run(s, { type: "START", stateIdx }, { type: "SEE_RESULT" });
// The three problems named, then on to the rules.
const spotAll = (s) =>
  currentOpt(s).questions.reduce((acc, q) => reduce(acc, { type: "SPOT", questionId: q.id }), s);
const fix = (s) => reduce(spotAll(s), { type: "FIX" });
const toChoose = (stateIdx = 0) => fix(begin(initialState(), stateIdx));
const pickAll = (s, picks) =>
  Object.entries(picks).reduce(
    (acc, [questionId, optionKey]) => reduce(acc, { type: "PICK", questionId, optionKey }), s);
const correctKey = (q) => KEYS.find((k) => q.options[k].correct);
const correctPicks = (opt) => Object.fromEntries(opt.questions.map((q) => [q.id, correctKey(q)]));
// One optimization played without a mistake, up to the "success" page.
const passRound = (s) => run(
  pickAll(fix(s), correctPicks(currentOpt(s))),
  { type: "TRAIN" }, { type: "TRAIN_DONE" }, { type: "SEE_RESULT" });

test("data is consistent: every wrong option names a real duck, one correct per question", () => {
  assert.equal(STATES.length, OPTIMIZATIONS.length + 1);
  for (const st of STATES) assert.ok(DUCKS[st.id], st.id);
  for (const opt of OPTIMIZATIONS) {
    assert.deepEqual([...opt.severity].sort(), opt.questions.map((q) => q.id).sort());
    for (const q of opt.questions) {
      const correct = KEYS.filter((k) => q.options[k].correct);
      assert.equal(correct.length, 1, `${opt.id}-${q.id}`);
      const wrong = KEYS.find((k) => !q.options[k].correct);
      assert.ok(DUCKS[q.options[wrong].wrongDuck], `${opt.id}-${q.id} wrongDuck`);
    }
  }
});

test("problem bubbles: each state's 3 problems are the 3 questions' fixes, decoys are mixed in", () => {
  OPTIMIZATIONS.forEach((opt, idx) => {
    const problems = STATES[idx].problems;
    assert.deepEqual(problems.map((p) => p.text).sort(), opt.questions.map((q) => q.fixes).sort());
    const bubbles = bubblesFor(idx);
    const texts = bubbles.map((b) => b.text);
    assert.equal(new Set(texts).size, texts.length, "bubble texts are unique");
    assert.equal(bubbles.filter((b) => b.correct).length, 3);
    for (const p of problems) {
      assert.ok(p.cheer && p.desc && p.decoys.length >= 1, p.text);
      const q = opt.questions.find((x) => x.fixes === p.text);
      const mine = bubbles.filter((b) => b.questionId === q.id);
      assert.equal(mine.length, 1 + p.decoys.length);
      for (const b of mine) assert.ok(b.say, b.text);
    }
    // Not sorted "all right answers first": a decoy sits among the first three.
    assert.ok(bubbles.slice(0, 3).some((b) => !b.correct));
  });
  assert.deepEqual(bubblesFor(STATES.length - 1), []);
});

test("evaluate: all 8 combinations of each optimization", () => {
  for (const opt of OPTIMIZATIONS) {
    let passes = 0;
    for (const picks of combos(opt)) {
      const res = evaluate(opt, picks);
      const wrongIds = opt.questions.filter((q) => !q.options[picks[q.id]].correct).map((q) => q.id);
      if (wrongIds.length === 0) {
        assert.equal(res, null);
        passes++;
        continue;
      }
      // Only the most severe wrong question is demonstrated.
      const expected = opt.severity.find((id) => wrongIds.includes(id));
      const q = opt.questions.find((x) => x.id === expected);
      assert.deepEqual(res, {
        questionId: expected,
        optionKey: picks[expected],
        duck: q.options[picks[expected]].wrongDuck,
      });
    }
    assert.equal(passes, 1, `${opt.id}: exactly one passing combination`);
  }
});

test("at most 3 wrong trainings per optimization, whatever the student picks", () => {
  for (let idx = 0; idx < OPTIMIZATIONS.length; idx++) {
    for (const first of combos(OPTIMIZATIONS[idx])) {
      let s = pickAll(toChoose(idx), first);
      let wrong = 0;
      for (let guard = 0; guard < 10; guard++) {
        assert.ok(allPicked(s));
        s = run(s, { type: "TRAIN" }, { type: "TRAIN_DONE" });
        assert.equal(s.phase, "trained"); // same phase whatever the verdict
        s = reduce(s, { type: "SEE_RESULT" });
        if (s.phase === "success") break;
        assert.equal(s.phase, "reveal");
        wrong++;
        assert.equal(s.wrongCount, wrong);
        s = reduce(s, { type: "UNDO" });
        // Stubborn student: re-pick the same wrong option (must be refused),
        // then take the only option left.
        const { questionId, optionKey } = s.result;
        const refused = reduce(s, { type: "PICK", questionId, optionKey });
        assert.equal(refused, s);
        s = reduce(s, { type: "PICK", questionId, optionKey: optionKey === "a" ? "b" : "a" });
      }
      assert.equal(s.phase, "success");
      assert.ok(wrong <= 3, `wrong=${wrong}`);
      assert.equal(s.stateIdx, idx + 1);
    }
  }
});

test("undo greys exactly one option and keeps the other two picks", () => {
  // opt1 all wrong: severity fall > walk > turn, so "fall" is demonstrated.
  let s = pickAll(toChoose(0), { walk: "a", turn: "b", fall: "a" });
  s = run(s, { type: "TRAIN" }, { type: "TRAIN_DONE" });
  assert.deepEqual(s.result, { questionId: "fall", optionKey: "a", duck: "lying" });
  assert.equal(s.phase, "trained");
  assert.equal(duckKeyFor(s), null); // still a card, face down
  assert.equal(reduce(s, { type: "UNDO" }), s); // no undo before seeing the result
  s = reduce(s, { type: "SEE_RESULT" });
  assert.equal(duckKeyFor(s), "lying");
  s = reduce(s, { type: "UNDO" });
  assert.equal(s.phase, "choose");
  assert.deepEqual(s.disabled, { fall: { a: true } });
  assert.deepEqual(s.picks, { walk: "a", turn: "b" }); // other (wrong) picks untouched
  assert.equal(allPicked(s), false);
  assert.equal(duckKeyFor(s), "s0");
});

test("guards: train needs 3 picks, double train / double done are no-ops", () => {
  let s = toChoose(0);
  assert.equal(reduce(s, { type: "TRAIN" }), s);
  s = pickAll(s, { walk: "b", turn: "a" });
  assert.equal(reduce(s, { type: "TRAIN" }), s);
  s = reduce(s, { type: "PICK", questionId: "fall", optionKey: "b" });
  const training = reduce(s, { type: "TRAIN" });
  assert.equal(training.phase, "training");
  assert.equal(duckKeyFor(training), null);
  assert.equal(reduce(training, { type: "TRAIN" }), training);
  assert.equal(reduce(training, { type: "PICK", questionId: "fall", optionKey: "a" }), training);
  assert.equal(reduce(training, { type: "SEE_RESULT" }), training);
  const trained = reduce(training, { type: "TRAIN_DONE" });
  assert.equal(trained.phase, "trained");
  assert.equal(trained.stateIdx, 0); // not promoted until the result is seen
  assert.equal(duckKeyFor(trained), null); // the card is still face down
  assert.equal(reduce(trained, { type: "TRAIN_DONE" }), trained);
  const done = reduce(trained, { type: "SEE_RESULT" });
  assert.equal(done.phase, "success");
  assert.equal(reduce(done, { type: "SEE_RESULT" }), done);
});

test("full run: all-correct clears the game, restart resets everything", () => {
  let s = begin();
  for (let idx = 0; idx < OPTIMIZATIONS.length; idx++) {
    assert.equal(s.phase, "explore");
    assert.equal(duckKeyFor(s), `s${idx}`);
    s = fix(s);
    const opt = currentOpt(s);
    const picks = Object.fromEntries(
      opt.questions.map((q) => [q.id, KEYS.find((k) => q.options[k].correct)]));
    s = run(pickAll(s, picks), { type: "TRAIN" }, { type: "TRAIN_DONE" });
    s = reduce(s, { type: "SEE_RESULT" });
    assert.equal(s.phase, "success");
    assert.equal(duckKeyFor(s), `s${idx + 1}`);
    s = reduce(s, { type: "CONTINUE" });
    assert.deepEqual(s.spotted, []);
    assert.deepEqual(s.picks, {});
    assert.deepEqual(s.disabled, {});
  }
  assert.equal(s.stateIdx, LAST_STATE);
  assert.equal(reduce(s, { type: "FIX" }), s); // nothing left to fix
  s = reduce(s, { type: "FINISH" });
  assert.equal(s.phase, "finished");
  assert.equal(s.history.length, 3);
  s = reduce(s, { type: "RESTART" });
  assert.deepEqual({ ...s, round: 0 }, initialState());
});

test("?s= debug start clamps to a valid state", () => {
  assert.equal(reduce(initialState(), { type: "START", stateIdx: 2 }).stateIdx, 2);
  assert.equal(reduce(initialState(), { type: "START", stateIdx: 9 }).stateIdx, LAST_STATE);
  assert.equal(reduce(initialState(), { type: "START", stateIdx: -4 }).stateIdx, 0);
});

test("bad ducks: one per question, bred by the option that is not the right one", () => {
  assert.equal(BAD_DUCKS.length, 9);
  assert.equal(new Set(BAD_DUCKS.map((b) => b.duck)).size, 9);
  for (const b of BAD_DUCKS) {
    const opt = OPTIMIZATIONS.find((o) => o.id === b.optId);
    const q = opt.questions.find((x) => x.id === b.questionId);
    assert.notEqual(b.optionKey, correctKey(q));
    assert.equal(q.options[b.optionKey].wrongDuck, b.duck);
    assert.equal(b.rule, q.options[b.optionKey].text);
    assert.equal(b.ask, q.ask);
    assert.ok(DUCKS[b.duck].name && DUCKS[b.duck].why, b.duck);
    // "If you had picked this one, this duck is what you would have got."
    const picks = { ...correctPicks(opt), [q.id]: b.optionKey };
    assert.equal(evaluate(opt, picks).duck, b.duck);
  }
});

test("the reason stays hidden until the student points at the rule that did it", () => {
  const opt = OPTIMIZATIONS[0];
  const [q0, q1] = opt.questions;
  const wrongKey = KEYS.find((k) => k !== correctKey(q0));
  let s = pickAll(toChoose(0), { ...correctPicks(opt), [q0.id]: wrongKey });
  s = run(s, { type: "TRAIN" }, { type: "TRAIN_DONE" });
  assert.equal(reduce(s, { type: "FOUND", questionId: q0.id }), s); // nothing to find yet
  s = reduce(s, { type: "SEE_RESULT" });
  assert.equal(s.phase, "reveal");
  assert.equal(s.found, false);
  assert.equal(reduce(s, { type: "FOUND", questionId: q1.id }), s); // a wrong guess changes nothing
  const found = reduce(s, { type: "FOUND", questionId: q0.id });
  assert.equal(found.found, true);
  assert.equal(reduce(found, { type: "FOUND", questionId: q0.id }), found);
  // Undo, pick again, fail again: the next bad duck starts unexplained.
  const again = reduce(found, { type: "UNDO" });
  assert.equal(again.found, false);
});

test("the report's record: trainings are counted, bad ducks met are remembered", () => {
  const opt = OPTIMIZATIONS[0];
  const q0 = opt.questions[0];
  const wrongKey = KEYS.find((k) => k !== correctKey(q0));
  const duck = q0.options[wrongKey].wrongDuck;
  let s = pickAll(toChoose(0), { ...correctPicks(opt), [q0.id]: wrongKey });
  assert.equal(s.trains, 0);
  s = run(s, { type: "TRAIN" }, { type: "TRAIN_DONE" });
  assert.equal(s.trains, 1);
  assert.deepEqual(s.seen, []); // driven, but not named yet: the verdict comes with SEE_RESULT
  s = reduce(s, { type: "SEE_RESULT" });
  assert.deepEqual(s.seen, [duck]);
  s = run(s, { type: "UNDO" }, { type: "PICK", questionId: q0.id, optionKey: correctKey(q0) },
    { type: "TRAIN" }, { type: "TRAIN_DONE" }, { type: "SEE_RESULT" });
  assert.equal(s.phase, "success");
  assert.equal(s.trains, 2);
  assert.deepEqual(s.seen, [duck]);
  // Play on to the end and start over: the trainings start from 0 again, the
  // ducks met stay met.
  s = reduce(s, { type: "CONTINUE" });
  while (s.stateIdx < LAST_STATE) s = reduce(passRound(s), { type: "CONTINUE" });
  s = reduce(s, { type: "FINISH" });
  assert.equal(s.trains, 4);
  s = reduce(s, { type: "RESTART" });
  assert.equal(s.phase, "welcome");
  assert.equal(s.trains, 0);
  assert.deepEqual(s.seen, [duck]);
  s = begin(s);
  assert.deepEqual(s.seen, [duck]);
  assert.deepEqual(s.history, []);
});

// Train with the other rule, "just to see", up to the card being taken.
const lab = (s, duck) => run(s, { type: "LAB", duck }, { type: "TRAIN_DONE" }, { type: "SEE_RESULT" });

test("another rule's duck is only ever met by training with that rule", () => {
  const all = BAD_DUCKS.map((b) => b.duck);
  const refusesAll = (s) => {
    assert.deepEqual(labOptions(s), []);
    for (const duck of all) assert.equal(reduce(s, { type: "LAB", duck }), s);
  };
  let s = begin();
  refusesAll(s); // explore
  s = fix(s);
  refusesAll(s); // choose: offering the other rule here would give an answer away
  s = pickAll(s, correctPicks(currentOpt(s)));
  s = reduce(s, { type: "TRAIN" });
  refusesAll(s);
  s = reduce(s, { type: "TRAIN_DONE" });
  refusesAll(s);
  s = reduce(s, { type: "SEE_RESULT" });
  assert.equal(s.phase, "success");
  // Round 1 is passed: its three rules, and only those.
  const mine = BAD_DUCKS.filter((b) => b.optId === OPTIMIZATIONS[0].id).map((b) => b.duck);
  assert.deepEqual(labOptions(s).map((b) => b.duck), mine);
  const later = all.find((d) => !mine.includes(d));
  assert.equal(reduce(s, { type: "LAB", duck: later }), s);
  assert.equal(reduce(s, { type: "LAB", duck: "s1" }), s); // not a bad duck at all

  // The training runs beside the lesson: nothing else moves, nothing is known
  // until its card is taken, and the round stays exactly as it was.
  const running = reduce(s, { type: "LAB", duck: mine[1] });
  assert.equal(running.lab.step, "training");
  assert.equal(running.phase, "success");
  assert.equal(reduce(running, { type: "CONTINUE" }), running);
  assert.equal(reduce(running, { type: "SEE_RESULT" }), running);
  const card = reduce(running, { type: "TRAIN_DONE" });
  assert.deepEqual(card.seen, []);
  const seen = reduce(card, { type: "SEE_RESULT" });
  assert.deepEqual({ ...seen, labs: 0 }, { ...s, seen: [mine[1]] });
  assert.equal(seen.labs, 1);
  assert.equal(seen.trains, 1); // the report counts the lesson's trainings only

  // A failed round opens nothing either.
  let r = pickAll(fix(reduce(seen, { type: "CONTINUE" })),
    Object.fromEntries(OPTIMIZATIONS[1].questions.map((q) => [q.id, KEYS.find((k) => k !== correctKey(q))])));
  r = run(r, { type: "TRAIN" }, { type: "TRAIN_DONE" }, { type: "SEE_RESULT" });
  assert.equal(r.phase, "reveal");
  refusesAll(r);
  // The report: all nine.
  let end = reduce(seen, { type: "CONTINUE" });
  while (end.stateIdx < LAST_STATE) end = reduce(passRound(end), { type: "CONTINUE" });
  end = reduce(end, { type: "FINISH" });
  assert.deepEqual(labOptions(end), BAD_DUCKS);
  for (const duck of all) end = lab(end, duck);
  assert.equal(end.phase, "finished");
  assert.deepEqual([...end.seen].sort(), [...all].sort());
});

test("every training is one job, and it survives the card", () => {
  assert.equal(jobFor(initialState()), null);
  const opt = OPTIMIZATIONS[0];
  const ready = pickAll(toChoose(0), correctPicks(opt));
  assert.equal(jobFor(ready), null);
  const training = reduce(ready, { type: "TRAIN" });
  const job = jobFor(training);
  assert.deepEqual({ ...job, key: "" }, {
    key: "", optId: "opt1", picks: ready.picks, duck: "s1", bad: false, card: false, first: true, again: false,
  });
  const trained = reduce(training, { type: "TRAIN_DONE" });
  assert.deepEqual(jobFor(trained), { ...job, card: true }); // the same one: the scene stays
  const won = reduce(trained, { type: "SEE_RESULT" });
  assert.equal(jobFor(won), null);
  // In the lab: the round's right rules with the one that is tried out.
  const other = reduce(won, { type: "LAB", duck: "spinner" });
  const trial = jobFor(other);
  assert.notEqual(trial.key, job.key);
  assert.deepEqual([trial.duck, trial.bad, trial.first, trial.again], ["spinner", true, false, false]);
  assert.deepEqual(trial.picks, { ...correctPicks(opt), turn: "b" });
  assert.equal(evaluate(opt, trial.picks).duck, "spinner");
  // A second training in the same round is a new job.
  const twice = lab(won, "spinner");
  assert.equal(jobFor(reduce(twice, { type: "LAB", duck: "spinner" })).again, true);
  assert.notEqual(jobFor(reduce(twice, { type: "LAB", duck: "spinner" })).key, trial.key);
});

test("the hand: cards the student has, and as many blanks as this round can still give", () => {
  const ducks = (s) => deckFor(s).map((c) => c.duck);
  let s = begin();
  assert.deepEqual(ducks(s), ["s0", null, null, null, null]); // nothing says which ones
  assert.deepEqual(deckFor(s).map((c) => c.level), [0, 1, 1, 1, 2]); // three loopholes and the good one
  const opt = OPTIMIZATIONS[0];
  s = pickAll(fix(s), { ...correctPicks(opt), fall: "a" });
  s = run(s, { type: "TRAIN" }, { type: "TRAIN_DONE" });
  assert.deepEqual(ducks(s), ["s0", null, null, null, null]); // not before the card is turned
  s = reduce(s, { type: "SEE_RESULT" });
  assert.deepEqual(ducks(s), ["s0", "lying", null, null, null]);
  s = run(s, { type: "UNDO" }, { type: "PICK", questionId: "fall", optionKey: "b" },
    { type: "TRAIN" }, { type: "TRAIN_DONE" }, { type: "SEE_RESULT" });
  assert.deepEqual(ducks(s), ["s0", "lying", "s1", null, null]);
  s = reduce(s, { type: "CONTINUE" });
  assert.deepEqual(ducks(s), ["s0", "lying", "s1", null, null, null, null]);
  while (s.stateIdx < LAST_STATE) s = reduce(passRound(s), { type: "CONTINUE" });
  assert.deepEqual(ducks(s), ["s0", "lying", "s1", "s2", "s3"]);
  assert.deepEqual(deckFor(s).map((c) => c.level), [0, 1, 2, 4, 6]);
  for (const d of Object.keys(DUCKS)) assert.ok(CARDS[d], `card text of ${d}`);
  for (const phase of ["explore", "choose", "reveal", "success"]) assert.ok(LOCKED[phase], `how to win a card in ${phase}`);
  // A second playthrough: cards of rounds not reached yet stay out of the hand
  // (they would give those rounds away).
  let again = { ...initialState(), seen: ["lying", "shock"] };
  again = begin(again);
  assert.deepEqual(ducks(again), ["s0", "lying", null, null, null]);
});

// ── the training scene (training.js) ───────────────────────────────────
test("PPO finds the duck the rules pay the most, for every outcome of the lesson", () => {
  for (const [i, opt] of OPTIMIZATIONS.entries()) {
    const outcomes = [null, ...BAD_DUCKS.filter((b) => b.optId === opt.id).map((b) => b.duck)];
    for (const duck of outcomes) {
      const plan = planFor(opt.id, duck);
      assert.equal(plan.moves.length, 5);
      assert.equal(plan.moves[plan.target].duck, duck ?? STATES[i + 1].id, `${opt.id} ${duck}`);
      const run = runPPO(plan);
      assert.equal(run.length, ITERATIONS + 1);
      for (const { probs } of [run[0], run[100], run[ITERATIONS]]) {
        assert.ok(Math.abs(probs.reduce((a, b) => a + b, 0) - 1) < 1e-9);
      }
      const best = run.map((h) => h.probs[plan.target]);
      assert.ok(Math.abs(best[1] - best[0]) < 0.02, "one round changes little");
      assert.ok(best[ITERATIONS] > 0.95, `${duck}: ${best[ITERATIONS]}`);
      // The points go up whether the rules are good or not.
      assert.ok(run[ITERATIONS].mean > run[0].mean + 2);
    }
  }
});

test("the training scene shows one loophole and keeps the others to itself", () => {
  const opt = OPTIMIZATIONS[0];
  const wrong = Object.fromEntries(opt.questions.map((q) => [q.id, KEYS.find((k) => k !== correctKey(q))]));
  const { duck } = evaluate(opt, wrong);
  const plan = planFor(opt.id, duck, wrong);
  const others = opt.questions.map((q) => q.options[wrong[q.id]].wrongDuck).filter((d) => d !== duck);
  assert.deepEqual([...plan.hidden].sort(), others.sort());
  // A rule that is wrong as well is scored like a right one: nothing in the
  // numbers may hint at it.
  assert.deepEqual(plan.moves, planFor(opt.id, duck, { ...correctPicks(opt) }).moves);
  for (const n of [3, 4]) for (const k of triesFor(plan, n)) assert.ok(!plan.hidden.includes(plan.moves[k].duck));
});

test("the show: a few tries, flailing first, the one that scores best last", () => {
  for (const [i, opt] of OPTIMIZATIONS.entries()) {
    for (const duck of [null, ...BAD_DUCKS.filter((b) => b.optId === opt.id).map((b) => b.duck)]) {
      const plan = planFor(opt.id, duck, correctPicks(opt));
      for (const n of [3, 4]) {
        const tries = triesFor(plan, n);
        assert.equal(tries.length, n);
        assert.equal(new Set(tries).size, n);
        assert.equal(plan.moves[tries[0]].duck, "s0");
        assert.equal(plan.moves[tries[n - 1]].duck, duck ?? STATES[i + 1].id);
        for (const k of tries.slice(0, -1)) assert.ok(plan.moves[k].total < plan.moves[plan.target].total);
      }
    }
  }
  // All three rules wrong: what is left to show still makes a show.
  const opt = OPTIMIZATIONS[0];
  const wrong = Object.fromEntries(opt.questions.map((q) => [q.id, KEYS.find((k) => k !== correctKey(q))]));
  assert.equal(triesFor(planFor(opt.id, evaluate(opt, wrong).duck, wrong), 4).length, 3);
});

test("the herd: a hundred ducks follow the policy, and only as many as needed move", () => {
  const plan = planFor("opt1", null);
  const history = runPPO(plan);
  const count = (seats) => plan.moves.map((_, k) => seats.filter((x) => x === k).length);
  let seats = seat(history[0].probs);
  assert.deepEqual(count(seats), [20, 20, 20, 20, 20]);
  // What the ground says of the first iteration: the moves above the average
  // grow a little, the others shrink a little.
  plan.moves.forEach((m, k) => {
    const shown = (i) => Number((history[i].probs[k] * 100).toFixed(1));
    assert.ok(m.total > history[0].mean ? shown(1) > shown(0) : shown(1) < shown(0), m.name);
  });
  for (const i of [1, 20, 60, 120, 300, ITERATIONS]) {
    const next = seat(history[i].probs, seats);
    assert.equal(next.length, HERD);
    assert.deepEqual(count(next), count(seat(history[i].probs)));
    const moved = next.filter((k, d) => k !== seats[d]).length;
    const gone = count(seats).reduce((acc, n, k) => acc + Math.max(0, n - count(next)[k]), 0);
    assert.equal(moved, gone);
    seats = next;
  }
  assert.ok(count(seats)[plan.target] >= 98);
});

test("stars go up with the lesson: 0 for the first duck, +1 for a loophole, +2 for a good one", () => {
  assert.deepEqual(STATES.map((st) => levelOf(st.id)), [0, 2, 4, 6]);
  for (const b of BAD_DUCKS) assert.equal(levelOf(b.duck), OPTIMIZATIONS.findIndex((o) => o.id === b.optId) * 2 + 1);
});

test("the first card is a present, opened before the lesson starts", () => {
  const s = reduce(initialState(), { type: "START" });
  assert.equal(s.gift, "s0");
  const job = jobFor(s);
  assert.deepEqual([job.duck, job.card, job.gift, job.bad], ["s0", true, true, false]);
  assert.equal(reduce(s, { type: "SPOT", questionId: "walk" }), s); // nothing else until then
  const open = reduce(s, { type: "SEE_RESULT" });
  assert.deepEqual([open.gift, open.phase, open.trains, jobFor(open)], [null, "explore", 0, null]);
  assert.equal(open.round, s.round + 1); // a fresh duck on stage
});

test("moves and cards: every round has its five moves, good one second, loopholes in question order", () => {
  OPTIMIZATIONS.forEach((opt, i) => {
    const bad = opt.questions.map((q) => q.options[correctKey(q) === "a" ? "b" : "a"].wrongDuck);
    assert.deepEqual(MOVES[opt.id].map((m) => m.duck), ["s0", STATES[i + 1].id, ...bad]);
    for (const m of MOVES[opt.id]) assert.ok(m.name);
  });
});

test("problems are named one by one; the rules open only when all three are", () => {
  const opt = OPTIMIZATIONS[0];
  const [a, b, c] = opt.questions.map((q) => q.id);
  let s = begin();
  assert.equal(reduce(s, { type: "FIX" }), s);
  s = reduce(s, { type: "SPOT", questionId: c });
  assert.equal(reduce(s, { type: "SPOT", questionId: c }), s); // once is enough
  assert.equal(reduce(s, { type: "SPOT", questionId: "nope" }), s);
  s = reduce(s, { type: "SPOT", questionId: a });
  assert.equal(allSpotted(s), false);
  assert.equal(reduce(s, { type: "FIX" }), s);
  s = reduce(s, { type: "SPOT", questionId: b });
  assert.ok(allSpotted(s));
  // The modules keep the order of the student, and the rules are asked for in it.
  s = reduce(s, { type: "FIX" });
  assert.deepEqual(s.spotted, [c, a, b]);
  assert.equal(nextOpen(s), c);
  s = reduce(s, { type: "PICK", questionId: c, optionKey: "a" });
  assert.equal(nextOpen(s), a);
  // Nothing found is lost for the rest of the round, not even by an undo.
  const order = s.spotted;
  s = pickAll(s, Object.fromEntries(opt.questions.map((q) => [q.id, KEYS.find((k) => k !== correctKey(q))])));
  s = run(s, { type: "TRAIN" }, { type: "TRAIN_DONE" }, { type: "SEE_RESULT" });
  assert.deepEqual(s.spotted, order);
  const culprit = s.result.questionId;
  s = reduce(s, { type: "UNDO" });
  assert.deepEqual(s.spotted, order);
  assert.equal(nextOpen(s), culprit); // the one that lost its rule opens
});

test("from solved to the next problems: the same duck, and what was solved stays in sight", () => {
  let s = begin();
  assert.equal(lastWon(s), null);
  for (let idx = 0; idx < OPTIMIZATIONS.length; idx++) {
    const won = passRound(s);
    assert.equal(lastWon(won).optId, OPTIMIZATIONS[idx].id);
    assert.deepEqual(lastWon(won).spotted, won.spotted);
    s = reduce(won, { type: "CONTINUE" });
    assert.equal(s.phase, "explore");
    assert.equal(s.round, won.round); // no new duck, no new start
    assert.equal(duckKeyFor(s), duckKeyFor(won));
    assert.equal(lastWon(s), lastWon(won));
    // The rules of that round can still be gone back on, the next ones cannot.
    const mine = BAD_DUCKS.filter((b) => b.optId === OPTIMIZATIONS[idx].id);
    assert.deepEqual(labOptions(s), mine);
    const after = lab(s, mine[0].duck);
    assert.deepEqual([after.phase, after.stateIdx, after.round], ["explore", s.stateIdx, s.round]);
    if (idx < OPTIMIZATIONS.length - 1) assert.equal(lastWon(fix(s)), null); // choosing: only the new problems
  }
});

test("the round on the board stays the same until the student moves on", () => {
  let s = begin();
  assert.equal(roundIdx(s), 0);
  s = passRound(s);
  assert.equal(s.phase, "success");
  assert.equal(roundIdx(s), 0); // the new duck is here, its round's modules too
  assert.equal(s.spotted.length, 3);
  s = reduce(s, { type: "CONTINUE" });
  assert.equal(roundIdx(s), 1);
});

test("the guide answers the sim: a fall, a key press, in every round", () => {
  for (let idx = 0; idx < OPTIMIZATIONS.length; idx++) {
    const s = begin(initialState(), idx);
    const before = guideFor(s, {});
    assert.equal(before.title, STATES[idx].title);
    assert.equal(before.at, "sim"); // first of all: try the duck
    const down = guideFor(s, { fallen: true });
    if (STATES[idx].firstFall) {
      // The first duck cannot stand. That is what there is to see, not an
      // accident to repair: no "press reset".
      assert.equal(down.title, STATES[idx].firstFall.title);
      assert.equal(down.reset, false);
      assert.equal(fallMatters(s), false);
      assert.equal(guideFor(s, { driven: true, fallen: true }).title, SAY.find.title);
    } else {
      assert.equal(down.title, SAY.fell.title);
      assert.equal(down.reset, true);
      assert.equal(guideFor(s, { driven: true, fallen: true }).reset, true);
      // All problems named: the duck is no longer what the page is about.
      assert.equal(guideFor(spotAll(s), { driven: true, fallen: true }).reset, false);
    }
    const driven = guideFor(s, { driven: true });
    assert.equal(driven.title, idx === 0 ? SAY.find.title : SAY.findNew.title); // after a won round: the NEW problems
    assert.equal(driven.at, "lesson");
  }
});

test("the guide says one thing in every phase, and never gives the verdict early", () => {
  const opt = OPTIMIZATIONS[0];
  const right = correctPicks(opt);
  const wrong = Object.fromEntries(opt.questions.map((q) => [q.id, KEYS.find((k) => k !== correctKey(q))]));
  const trained = (picks) => run(pickAll(toChoose(0), picks), { type: "TRAIN" }, { type: "TRAIN_DONE" });
  // Same words for a good and a bad duck until the student asks for the result.
  for (const sim of [{}, { driven: true }, { fallen: true }]) {
    assert.deepEqual(guideFor(trained(right), sim), guideFor(trained(wrong), sim));
  }
  // ...and the choice of a rule is never commented on.
  assert.deepEqual(guideFor(pickAll(toChoose(0), right), {}), guideFor(pickAll(toChoose(0), wrong), {}));

  const reveal = reduce(trained(wrong), { type: "SEE_RESULT" });
  const g = guideFor(reveal, {});
  assert.equal(g.title, SAY.broken(DUCKS[reveal.result.duck].name));
  assert.equal(g.face.duck, reveal.result.duck);
  const culprit = opt.questions.find((q) => q.id === reveal.result.questionId);
  assert.ok(!g.text.includes(DUCKS[reveal.result.duck].why) && !g.text.includes(culprit.fixes)); // the student finds it
  assert.equal(guideFor(reduce(reveal, { type: "FOUND", questionId: culprit.id }), {}).title, SAY.foundRule.title);
  assert.equal(guideFor(reduce(reveal, { type: "UNDO" }), {}).title, SAY.retry.title);

  // Another card's duck on the stage: the guide talks about the duck you see.
  const success = reduce(trained(right), { type: "SEE_RESULT" });
  const alt = BAD_DUCKS[0].duck;
  assert.equal(guideFor(success, {}).title, SAY.solved.title);
  assert.equal(guideFor(success, {}).at, "sim"); // the way on is to drive the new duck
  assert.equal(guideFor(success, { alt }).title, SAY.onStage(DUCKS[alt].name));
  assert.equal(guideFor(success, { alt }).text, DUCKS[alt].why);
  assert.equal(guideFor(success, { alt }).at, "sim");
  assert.equal(guideFor(success, { alt: "s0" }).text, SAY.onStageOld);
});

test("the guide's answer to a tap comes first", () => {
  const s = begin();
  const reply = { ok: false, title: "t", text: "x" };
  const g = guideFor(s, { driven: true, reply });
  assert.deepEqual([g.title, g.text, g.tone, g.at], ["t", "x", "no", "lesson"]);
});
