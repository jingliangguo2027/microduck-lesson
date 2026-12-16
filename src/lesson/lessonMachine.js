// Pure lesson state machine: no DOM, no game. LessonApp renders the state
// and runs the side effects (duck swaps, training timer) off phase changes.
//
// A round (explore .. success) is ONE screen: the three problem modules the
// student builds while exploring (`spotted`) stay to the end of it, and every
// later phase only adds to them.
//
// Winning a round and meeting the next one is ONE step for the student: on
// "success" the new duck is already on stage; as soon as it has been driven the
// page sends CONTINUE by itself. Same duck, same `round`: nothing starts over,
// the solved problems shrink to a line and the new ones are asked for below it.
//
// Flow: welcome -> [gift] explore(s0) -> choose -> training -> trained -> success -> explore(s1)
//                                   ^                      |
//                                   |                      v
//                                   +------- UNDO ------ reveal
// ... -> explore(s3) -> finished -> welcome
//
// "trained" = the training is over and its policy card lies there, face down;
// SEE_RESULT = the student has turned it over and sends that duck on stage.
// Nothing here ever looks at what the duck did in the sim: every transition
// depends on the student's picks alone.
//
// The lesson opens with a present: the card of the duck the student starts with
// (`gift`), turned over like any other before the round begins.
//
// One rule has no exception: what a rule breeds is only ever known by
// TRAINING with it. Once a round is won, and while the next duck is looked at,
// the student may go back on one of its rules (LAB) and train again, to see; that runs beside the flow, in
// `lab`, and leaves the round as it is.
//
// The state also keeps the record for the report page: how many trainings the
// student needed, and which loophole ducks they have bred (their cards).
import { STATES, OPTIMIZATIONS, BAD_DUCKS, SHOW_OTHER_DUCKS, evaluate } from "./lessonData.js";

export const LAST_STATE = STATES.length - 1;

export function initialState() {
  return {
    phase: "welcome",
    gift: null, // the card the duck brings along (its id), until it is taken
    stateIdx: 0, // which duck state we are at / optimizing from
    spotted: [], // question ids of the problems found so far, in the order found
    picks: {}, // questionId -> "a" | "b" for the current optimization
    disabled: {}, // questionId -> { a?: true, b?: true } (demonstrated wrong options)
    result: null, // null = all correct, else { questionId, optionKey, duck }
    wrongCount: 0, // failed results seen in the current optimization
    found: false, // reveal: the student has pointed at the rule that bred the bad duck
    round: 0, // bumps on every step that needs a fresh timer / duck
    history: [], // per finished optimization: { optId, picks, spotted }
    trains: 0, // trainings started in this playthrough (without the lab's)
    lab: null, // { duck, optId, questionId, optionKey, step: "training" | "trained" }
    labs: 0, // trainings started in the lab
    seen: [], // bad ducks bred so far (ids, in the order met); survives RESTART
  };
}

const withSeen = (seen, duck) => (seen.includes(duck) ? seen : [...seen, duck]);

// The rules the student may go back on right now, "just to see": after winning a
// round, the other rule of its three questions (every answer of that round is
// known by then); on the report page, all nine. Never earlier: offering the
// other rule before its question is passed would give the answer away.
export function labOptions(s) {
  if (s.phase === "finished") return BAD_DUCKS;
  const won = lastWon(s);
  return won ? BAD_DUCKS.filter((b) => b.optId === won.optId) : [];
}

// The round that was just won, as long as it is on the page: big on "success",
// a line above the new problems on "explore". Null in the very first round.
export const lastWon = (s) =>
  (s.phase === "success" || s.phase === "explore" ? s.history[s.history.length - 1] ?? null : null);

// Which round is on the board. On "success" stateIdx already points at the new
// duck, while the page still shows the round that made it.
export const roundIdx = (s) => (s.phase === "success" ? s.stateIdx - 1 : s.stateIdx);

export const currentOpt = (s) => OPTIMIZATIONS[Math.min(s.stateIdx, OPTIMIZATIONS.length - 1)];

export const allPicked = (s) =>
  currentOpt(s).questions.every((q) => s.picks[q.id] === "a" || s.picks[q.id] === "b");

// The first question still open, in the order the student found the problems.
export const nextOpen = (s) => s.spotted.find((id) => !s.picks[id]) ?? null;

export const allSpotted = (s) => s.spotted.length === currentOpt(s).questions.length;

// Which DUCKS key the sim shows for this state (null = leave as is).
export function duckKeyFor(s) {
  switch (s.phase) {
    case "training":
    case "trained": return null; // the training ground covers the stage
    case "reveal": return s.result.duck;
    default: return STATES[s.stateIdx].id;
  }
}

const rightKey = (q) => (q.options.a.correct ? "a" : "b");

// What is being trained right now, or has just been (null = nothing):
//   optId, picks   the round and the three rules in force
//   duck           the duck that comes out of it
//   bad            it found a loophole
//   card           the training is over, the card is on the table
//   first          the very first one: the show takes its time
//   gift           no training at all: the card the duck brought along
export function jobFor(s) {
  if (s.gift) return { key: `gift-${s.round}`, duck: s.gift, bad: false, card: true, gift: true };
  const key = `${s.round}-${s.trains}-${s.labs}`;
  const first = s.trains + s.labs === 1;
  if (s.lab) {
    const { duck, optId, questionId, optionKey, step } = s.lab;
    const opt = OPTIMIZATIONS.find((o) => o.id === optId);
    const picks = Object.fromEntries(opt.questions.map((q) => [q.id, q.id === questionId ? optionKey : rightKey(q)]));
    return { key, optId, picks, duck, bad: true, card: step === "trained", first, again: s.seen.includes(duck) };
  }
  if (s.phase !== "training" && s.phase !== "trained") return null;
  const duck = s.result ? s.result.duck : STATES[s.stateIdx + 1].id;
  return {
    // TRAIN_DONE bumps `round`: the same training, card on the table
    key: `${s.phase === "trained" ? s.round - 1 : s.round}-${s.trains}-${s.labs}`,
    optId: currentOpt(s).id, picks: s.picks, duck, bad: !!s.result,
    card: s.phase === "trained", first, again: s.seen.includes(duck),
  };
}

// The policy cards under the sim, in the order of the lesson: the ones the
// student has (`duck`), then this round's that are still to be won (`duck`:
// null - which ones they are is for the training to tell). `level`: its stars
// (levelOf); of a card to be won it only says "a loophole" or "the good one",
// and every round has three of the first and one of the second.
export function deckFor(s) {
  const idx = roundIdx(s);
  const cards = [];
  const locked = [];
  for (let i = 0; i <= LAST_STATE; i++) {
    if (i <= s.stateIdx) cards.push({ duck: STATES[i].id, level: i * 2 });
    else if (i === idx + 1) locked.push({ duck: null, level: i * 2 });
    if (i > idx || i === LAST_STATE) continue;
    for (const b of BAD_DUCKS.filter((x) => x.optId === OPTIMIZATIONS[i].id)) {
      if (s.seen.includes(b.duck)) cards.push({ duck: b.duck, level: i * 2 + 1 });
      else if (i === idx && (s.phase !== "success" || SHOW_OTHER_DUCKS)) locked.push({ duck: null, level: i * 2 + 1 });
    }
  }
  return [...cards, ...locked.sort((a, b) => a.level - b.level)];
}

export function reduce(s, action) {
  // The present is opened first.
  if (s.gift) return action.type === "SEE_RESULT" ? { ...s, gift: null, round: s.round + 1 } : s;
  // While a lab training runs, nothing else does.
  if (s.lab) {
    if (action.type === "TRAIN_DONE" && s.lab.step === "training") return { ...s, lab: { ...s.lab, step: "trained" } };
    if (action.type === "SEE_RESULT" && s.lab.step === "trained") return { ...s, lab: null, seen: withSeen(s.seen, s.lab.duck) };
    return s;
  }
  switch (action.type) {
    case "START": {
      if (s.phase !== "welcome") return s;
      const idx = Math.min(LAST_STATE, Math.max(0, action.stateIdx | 0));
      return { ...initialState(), seen: s.seen, phase: "explore", stateIdx: idx, gift: STATES[idx].id, round: s.round + 1 };
    }
    // The student named one of this duck's problems.
    case "SPOT": {
      if (s.phase !== "explore" || s.stateIdx >= LAST_STATE) return s;
      const { questionId } = action;
      if (s.spotted.includes(questionId)) return s;
      if (!currentOpt(s).questions.some((q) => q.id === questionId)) return s;
      return { ...s, spotted: [...s.spotted, questionId] };
    }
    case "FIX": {
      if (s.phase !== "explore" || s.stateIdx >= LAST_STATE || !allSpotted(s)) return s;
      return { ...s, phase: "choose", picks: {}, disabled: {}, result: null, wrongCount: 0, found: false };
    }
    case "FINISH": {
      if (s.phase !== "explore" || s.stateIdx !== LAST_STATE) return s;
      return { ...s, phase: "finished" };
    }
    case "PICK": {
      if (s.phase !== "choose") return s;
      const { questionId, optionKey } = action;
      const q = currentOpt(s).questions.find((x) => x.id === questionId);
      if (!q || !q.options[optionKey]) return s;
      if (s.disabled[questionId]?.[optionKey]) return s;
      if (s.picks[questionId] === optionKey) return s;
      return { ...s, picks: { ...s.picks, [questionId]: optionKey } };
    }
    case "TRAIN": {
      if (s.phase !== "choose" || !allPicked(s)) return s;
      return {
        ...s,
        phase: "training",
        result: evaluate(currentOpt(s), s.picks),
        found: false,
        trains: s.trains + 1,
        round: s.round + 1,
      };
    }
    case "TRAIN_DONE": {
      if (s.phase !== "training") return s;
      return { ...s, phase: "trained", round: s.round + 1 };
    }
    case "SEE_RESULT": {
      if (s.phase !== "trained") return s;
      if (s.result) {
        return {
          ...s,
          phase: "reveal",
          wrongCount: s.wrongCount + 1,
          seen: withSeen(s.seen, s.result.duck),
          round: s.round + 1,
        };
      }
      return {
        ...s,
        phase: "success",
        stateIdx: s.stateIdx + 1,
        history: [...s.history, { optId: currentOpt(s).id, picks: s.picks, spotted: s.spotted }],
        round: s.round + 1,
      };
    }
    // The student points at one of their three rules: "this one did it".
    // Only the right one counts (a wrong guess is the page's business); until
    // then nothing in the lesson may say WHY the duck turned out this way.
    case "FOUND": {
      if (s.phase !== "reveal" || s.found || action.questionId !== s.result.questionId) return s;
      return { ...s, found: true };
    }
    case "UNDO": {
      if (s.phase !== "reveal") return s;
      const { questionId, optionKey } = s.result;
      const picks = { ...s.picks };
      delete picks[questionId]; // only this question is cleared
      return {
        ...s,
        phase: "choose",
        picks,
        found: false,
        disabled: {
          ...s.disabled,
          [questionId]: { ...s.disabled[questionId], [optionKey]: true },
        },
        round: s.round + 1,
      };
    }
    // `round` stays: it is the same duck, and it keeps walking.
    case "CONTINUE": {
      if (s.phase !== "success") return s;
      return { ...s, phase: "explore", spotted: [], picks: {}, disabled: {}, result: null };
    }
    // Back on one rule of a round that is won: train with the other one.
    case "LAB": {
      const b = labOptions(s).find((x) => x.duck === action.duck);
      if (!b) return s;
      const { duck, optId, questionId, optionKey } = b;
      return { ...s, lab: { duck, optId, questionId, optionKey, step: "training" }, labs: s.labs + 1 };
    }
    case "RESTART": {
      if (s.phase !== "finished") return s;
      return { ...initialState(), seen: s.seen, round: s.round + 1 };
    }
    default:
      return s;
  }
}
