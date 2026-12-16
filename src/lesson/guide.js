// The one voice of a round. Everything that happens - in the sim (the duck
// fell, a direction was pressed) or in the lesson (a bubble, a rule) - is
// answered HERE, by the same card, so the two can never talk past each other.
// The stage itself has no text of its own: it only lights up what the guide is
// talking about. (The training show covers both and speaks for itself:
// SHOW in lessonData.js.)
//
// guideFor(lesson state, what just happened) -> {
//   face    the picture next to the words: { mascot } or { duck } (any duck)
//   tone    "ask" | "ok" | "no" | "warn"
//   title   what happened / where we are
//   text    what to do next
//   at      "sim" | "lesson": where the student's next move is
//   reset   the next move is the reset button: let it glow
// }
// Pure: it never asks whether the duck did WELL, only what the student did and
// whether it is lying on the floor.
import { STATES, DUCKS, SAY, PRIMER, THINK } from "./lessonData.js";
import { LAST_STATE, allPicked, allSpotted } from "./lessonMachine.js";

// A fall interrupts only while the student's task is to drive the duck. The
// first duck cannot stand at all: its falls are what there is to see.
export function fallMatters(s) {
  return s.phase === "explore" && !STATES[s.stateIdx].firstFall && !allSpotted(s);
}

// `driven`: a direction was pressed since this duck appeared. `fallen`: it is
// on the floor. `reply`: { ok, title, text }, the answer to the student's last
// tap (null once something newer happened). `alt`: the duck of another card,
// sent on stage by the student (its id).
export function guideFor(s, { driven = false, fallen = false, reply = null, alt = null } = {}) {
  const st = STATES[s.stateIdx];
  if (reply) {
    const bad = s.phase === "reveal" ? { duck: s.result.duck } : null;
    return {
      face: bad ?? { mascot: reply.ok ? "aha" : "huh" },
      tone: reply.ok ? "ok" : "no", title: reply.title, text: reply.text, at: "lesson", reset: false,
    };
  }
  // Another card's duck is what the student is looking at: talk about that one.
  if (alt) {
    return {
      face: { duck: alt }, tone: DUCKS[alt].why ? "warn" : "ask", title: SAY.onStage(DUCKS[alt].name),
      text: DUCKS[alt].why ?? SAY.onStageOld, at: "sim", reset: false,
    };
  }
  const say = (mascot, tone, at, { title, text }, reset = false) =>
    ({ face: { mascot }, tone, title, text, at, reset });

  switch (s.phase) {
    case "explore": {
      if (fallen && fallMatters(s)) return say("fall", "warn", "sim", SAY.fell, true);
      if (s.stateIdx === LAST_STATE) return say("success", "ok", "sim", { title: st.title, text: st.tryText });
      if (!driven) {
        if (fallen && st.firstFall) return say("fall", "ask", "sim", st.firstFall);
        return say("try", "ask", "sim", { title: st.title, text: s.stateIdx === 0 ? `${st.tryText}${SAY.keys}` : st.tryText });
      }
      if (allSpotted(s)) return say("aha", "ok", "lesson", SAY.allFound);
      return say("huh", "ask", "lesson", s.stateIdx === 0 ? SAY.find : SAY.findNew);
    }
    case "choose":
    case "training": // under the show: as it was when the button was pressed
    case "trained": {
      if (allPicked(s)) return say("hello", "ok", "lesson", SAY.allPicked);
      const retrying = Object.keys(s.disabled).some((id) => !s.picks[id]);
      if (retrying) return say("retry", "warn", "lesson", SAY.retry);
      return say("think", "ask", "lesson", { title: SAY.choose, text: s.stateIdx === 0 ? PRIMER : THINK });
    }
    case "reveal": {
      const { title, text } = s.found ? SAY.foundRule
        : { title: SAY.broken(DUCKS[s.result.duck].name), text: `${s.wrongCount > 1 ? SAY.again : SAY.first}${SAY.which}` };
      return { face: { duck: s.result.duck }, tone: s.found ? "ok" : "warn", title, text, at: "lesson", reset: false };
    }
    case "success":
      // The turn of the story: what is solved, and at once back to the duck.
      return say("success", "ok", "sim", s.stateIdx === LAST_STATE ? SAY.solvedLast : SAY.solved);
    default:
      return null;
  }
}
