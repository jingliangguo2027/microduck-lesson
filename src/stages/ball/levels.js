// The three levels of the ball station: pure state machines and the guide.
import { SECS, GOES, TUNE, selfTune, many, advice } from "./ball.js";

const say = (tone, at, title, text) => ({ tone, at, title, text });
export const sec = (t) => `${t.toFixed(1)} 秒`;

// ── level 1: by hand ─────────────────────────────────────────────────────
export const HAND_GOAL = 5; // seconds
export const HAND_TRIES = 5; // ...or so many honest tries: nobody gets stuck here
export const handStart = () => ({ phase: "ready", tries: [], best: 0, why: null, held: false, n: 0 });
export function handReduce(s, a) {
  switch (a.type) {
    case "GO": return s.phase === "run" ? s : { ...s, phase: "run", n: s.n + 1 };
    case "HELD": return s.phase === "run" ? { ...s, held: true, best: Math.max(s.best, HAND_GOAL) } : s; // while it still stands
    case "FELL":
      if (s.phase !== "run") return s;
      return { ...s, phase: "down", tries: [...s.tries, a.t], best: Math.max(s.best, a.t), why: a.why, side: a.side };
    default: return s;
  }
}
export const handWon = (s) => s.held || s.tries.length >= HAND_TRIES;

// Why it fell: `seen` = the last moments, { lean, push }.
export function whyItFell(seen) {
  const last = seen.slice(-70); // a good second
  const side = Math.sign(last.at(-1).lean);
  const pushed = last.filter((p) => Math.abs(p.push) > 0.5);
  if (pushed.length < 8) return "late";
  const against = pushed.filter((p) => Math.sign(p.push) === -side);
  if (against.length < pushed.length / 2) return "late"; // the right way, but not enough of it
  // Pushed the other way: right at the time (it leant there), or wrong all along?
  return against.filter((p) => Math.sign(p.lean) === -side).length > against.length * 0.4 ? "over" : "wrong";
}

export function handGuide(s) {
  if (s.phase === "ready") return say("ask", "sim", "它站在球上，快来帮忙", "往哪边歪，就让球往哪边滚，滚到它脚下。按 ← → 键，或点按钮。");
  if (s.phase === "run") return s.held ? say("ok", "sim", `超过 ${HAND_GOAL} 秒了！`, "还能站多久？") : say("ask", "sim", "往哪边歪，就往哪边滚", `坚持 ${HAND_GOAL} 秒！`);
  if (s.held) return say("ok", "lesson", `最长站了 ${sec(s.best)}，真厉害`, "可你得一直盯着、一直按。能不能让它自己来？");
  if (handWon(s)) return say("ok", "lesson", "人的手，很难一直这么快", `你救了它 ${s.tries.length} 次，最长 ${sec(s.best)}。该让它自己来了。`);
  const way = s.side > 0 ? "右" : "左";
  const why = { late: ["救晚了", `它往${way}歪的时候，球要早一点往${way}滚。`], over: ["推过头了", `救回来以后没有停手，它又往${way}边倒了。要一下一下地按。`], wrong: ["方向反了", `它往${way}歪，球也要往${way}滚，才能滚到它脚下。`] }[s.why];
  return say("warn", "sim", `${why[0]}，站了 ${sec(s.tries.at(-1))}`, why[1]);
}

// ── level 2: two knobs ───────────────────────────────────────────────────
export const FIRST_GOES = 2; // with one knob only, before the second one comes
export const knobStart = () => ({ phase: "set", a: 0, b: 0, knobs: 1, log: [], test: null, n: 0 });
export function knobReduce(s, a) {
  switch (a.type) {
    case "TURN": { // works while it stands there, too
      if (s.phase === "won" || (a.knob === "b" && s.knobs < 2)) return s;
      const to = Math.max(0, Math.min(10, Math.round(a.to)));
      return s[a.knob] === to ? s : { ...s, [a.knob]: to, phase: s.phase === "run" ? "run" : "set" };
    }
    case "GO": return s.phase === "run" || s.phase === "won" ? s : { ...s, phase: "run", n: s.n + 1 };
    case "FELL": {
      if (s.phase !== "run") return s;
      const log = [...s.log, { a: s.a, b: s.b, t: a.t }];
      const real = log.filter((x) => x.a >= 2).length;
      return { ...s, phase: "down", log, knobs: s.knobs === 2 || real >= FIRST_GOES ? 2 : 1, fresh: s.knobs === 1 && real >= FIRST_GOES, test: null, hint: advice(s.a, s.b) };
    }
    case "HELD": { // stood its time with these two: once could be luck, so 8 times
      if (s.phase !== "run") return s;
      const test = many(s.a, s.b);
      const log = [...s.log, { a: s.a, b: s.b, t: SECS }];
      if (test.held === GOES) return { ...s, phase: "won", log, test };
      return { ...s, phase: "luck", log, test, knobs: 2, fresh: s.knobs === 1, hint: advice(s.a, s.b) };
    }
    default: return s;
  }
}
// Worked out, not guessed: advice() tries the turns and tells which one helps.
const HINT = {
  a2: "歪了，却推得太轻，来不及救。“歪了多少”拧大一点。",
  "a-2": "推得太猛，一下就推过头。“歪了多少”拧小一点。",
  b2: "晃来晃去停不下来。“歪得多快”拧大一点，让它早点收手。",
  "b-2": "稍微一动它就使大劲，反而抖倒了。“歪得多快”拧小一点。",
};
export function knobGuide(s) {
  const one = s.knobs === 1;
  if (s.phase === "run") return one ? say("ask", "sim", "它在自己使劲", "歪得越多，推得越用力。站着的时候，也可以接着拧。")
    : say("ask", "sim", "它在自己使劲", `站满 ${SECS} 秒就算数。站着的时候，也可以接着拧。`);
  if (s.phase === "won") return say("ok", "lesson", `${GOES} 次全都站住了！`, "歪多少、歪多快，都数不完，表格写不下。两个旋钮就够了。");
  if (s.fresh && s.phase !== "set") return say("warn", "lesson", "晃来晃去，越晃越大", "它只看“歪了多少”，身子已经往回倒了还在推，就推过头了。再给它一个旋钮！");
  const hint = HINT[s.hint?.join("")] ?? "";
  if (s.phase === "luck") return say("warn", "lesson", `这次站住了，可 ${GOES} 次里只站住 ${s.test.held} 次`, hint || "风一变它就摔。两个旋钮再拧一拧。");
  if (s.phase === "down") {
    const x = s.log.at(-1);
    if (one) return say("warn", "lesson", `站了 ${sec(x.t)}`, x.a < 2 ? "推得太轻，救不回来。把旋钮拧大一点。" : "换一个大小，再试一次。");
    return say("warn", "lesson", `站了 ${sec(x.t)}`, hint || "差一点点。再放它上球试一次。");
  }
  return one ? say("ask", "lesson", "别用手了，给它装个旋钮", "旋钮管它使多大劲。歪一点，推一点；歪得多，推得多。拧一拧，再放它上球。")
    : say("ask", "lesson", "两个旋钮一起用", "一个看“歪了多少”，一个看“歪得多快”。拧好了，放它上球。");
}

// ── level 3: it turns them itself ────────────────────────────────────────
export const TUNED = selfTune();
export const JUDGED = 3; // the student decides on the first few
export const POKES = 3;
export const PARAMS = 197774; // of the walking duck: 61-512-256-128-14
export const tuneStart = () => ({ phase: "meet", i: 0, no: false, pokes: 0, n: 0 });
export function tuneReduce(s, a) {
  switch (a.type) {
    case "GO":
      if (s.phase === "meet") return { ...s, phase: "ask", i: 1 };
      if (s.phase === "kept" ) return s.i < JUDGED ? { ...s, phase: "ask", i: s.i + 1, no: false } : { ...s, phase: "auto" };
      return s;
    case "JUDGE":
      if (s.phase !== "ask") return s;
      return a.keep === TUNED.log[s.i].kept ? { ...s, phase: "kept", no: false } : { ...s, no: true, n: s.n + 1 };
    case "AT": return s.phase === "auto" ? { ...s, i: Math.max(s.i, a.i) } : s;
    case "TUNED": return s.phase === "auto" ? { ...s, phase: "stand", i: TUNED.log.length - 1 } : s;
    case "POKE": return s.phase === "stand" ? { ...s, pokes: s.pokes + 1 } : s;
    default: return s;
  }
}
export function tuneGuide(s) {
  const now = TUNED.log[s.i];
  switch (s.phase) {
    case "meet": return say("ask", "lesson", "换个大球，这次让它自己拧", "它不知道该拧多少，只会一件事：动一动旋钮，上球试试。先由你来当裁判。");
    case "ask": return s.no ? say("no", "lesson", "再比一比时间", "哪一次站得更久？站得久的才留下。")
      : say("ask", "lesson", `它把旋钮动了动，站了 ${sec(now.stood)}`, `原来能站 ${sec(now.before.stood)}。新的拧法，留下还是扔掉？`);
    case "kept": return now.kept ? say("ok", "lesson", "留下！", s.i < JUDGED ? "以后就从这里接着试。" : "你已经会当裁判了。剩下的，让它自己试、自己比。")
      : say("ok", "lesson", "扔掉！", "旋钮拧回原来的样子，再往别处试。");
    case "auto": return say("ask", "lesson", "它自己试，自己比", "站得久就留下，不然就拧回去。一次一小步。");
    default: return s.pokes === 0 ? say("ok", "sim", "它把旋钮拧好了！", "没有人告诉它该拧多少。推它一下，看看站得稳不稳。")
      : s.pokes < POKES ? say("ok", "sim", "还站着！", `再推 ${POKES - s.pokes} 下试试。`)
      : say("ok", "lesson", "怎么推都不倒！", "试一试，留下更好的，这就是“训练”。下一站学走路的那只，也是边试边拧，只是旋钮有将近 20 万个。");
  }
}
