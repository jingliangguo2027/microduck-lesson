// The three levels of the maze station, as pure state machines, and what the
// guide says in every state of them. No DOM, no timers (test/stages.test.js).
import { MAPS, ARROW_STARTS, followArrows, learnByCuriosity, lessonWalks, walkBy, ENOUGH, CURIOUS_WALKS } from "./maze.js";

export const no = (map, i) => map.walk.indexOf(i) + 1; // squares are numbered from 1
const say = (tone, at, title, text) => ({ tone, at, title, text });

// ── level 1: the student draws an arrow on every square ──────────────────
export const arrowsStart = () => ({ phase: "draw", arrows: {}, turn: 0, walk: null, n: 0 });

export function arrowsReduce(s, a) {
  const map = MAPS.arrows;
  switch (a.type) {
    case "TURN": { // the next direction, clockwise
      if (s.phase === "walk" || s.phase === "won" || !map.walk.includes(a.at)) return s;
      const was = s.arrows[a.at];
      const d = a.dir ?? (was === undefined ? 0 : (was + 1) % 4);
      return { ...s, phase: s.phase === "half" ? "half" : "draw", arrows: { ...s.arrows, [a.at]: d } };
    }
    case "GO":
      if (s.phase === "walk" || s.phase === "won" || !Object.keys(s.arrows).length) return s;
      return { ...s, phase: "walk", walk: followArrows(map, s.arrows, ARROW_STARTS[s.turn]), n: s.n + 1 };
    case "ARRIVED":
      if (s.phase !== "walk") return s;
      if (s.walk.end !== "pond") return { ...s, phase: "bad" };
      return s.turn === ARROW_STARTS.length - 1 ? { ...s, phase: "won" } : { ...s, phase: "half", turn: s.turn + 1 };
    default: return s;
  }
}

export function arrowsGuide(s) {
  const map = MAPS.arrows;
  const n = s.walk && no(map, s.walk.at);
  if (s.phase === "draw") {
    return Object.keys(s.arrows).length
      ? say("ask", "sim", "画几个箭头，就让它走走看", "不用一次画对。走错了，再回来改。")
      : say("ask", "sim", "给它画箭头，带它去池塘", "走到哪一格，它就照那一格的箭头走。点一下格子，箭头就换方向。");
  }
  if (s.phase === "walk") return say("ask", "sim", "它照着箭头走", "每到一格，就看一眼脚下的箭头。");
  if (s.phase === "bad") {
    return s.walk.end === "blank" ? say("warn", "sim", `第 ${n} 格没有箭头`, "它不知道该往哪走，只好停下。给这一格画上箭头。")
      : s.walk.end === "bump" ? say("warn", "sim", "走不过去了", `第 ${n} 格的箭头前面没有路。换个方向试试。`)
      : say("warn", "sim", "它在绕圈子", `它又回到了第 ${n} 格。照这些箭头走，永远到不了池塘。`);
  }
  if (s.phase === "half") return say("ok", "sim", "到池塘了！", `如果它一开始站在第 ${no(map, ARROW_STARTS[1])} 格呢？看看那一格的箭头对不对，再让它走。`);
  return say("ok", "lesson", "从哪里出发都能到！", "每一格该怎么走，这张表里都写着。这张表，就是小鸭子的“策略”。");
}

// ── level 2: it learns by itself ─────────────────────────────────────────
// The walks are fixed (lessonWalks), so is what happens in each of them.
export const LESSON = lessonWalks();
export const ASK = [
  { whole: 32, half: 16, options: [30, 16, 64],
    no: { 30: "30 只比 32 少了 2。一半，是分成一样多的两份。", 64: "64 变多了。一半应该变少。" } },
  { whole: 16, half: 8, options: [14, 4, 8],
    no: { 14: "14 只比 16 少了 2。一半，是分成一样多的两份。", 4: "4 太少了：这是一半的一半。" } },
];
export const DROPS = 2; // put down on so many squares, then it has shown what it can
export const learnStart = () => ({ phase: "meet", round: 0, wrong: [], drops: [], drop: null, n: 0 });

export function learnReduce(s, a) {
  const map = MAPS.learn;
  switch (a.type) {
    case "GO":
      if (s.phase === "meet") return { ...s, phase: "walk", n: s.n + 1 };
      if (s.phase === "seen") return s.round === 0 ? { ...s, phase: "walk", round: 1, wrong: [], n: s.n + 1 } : { ...s, phase: "auto", n: s.n + 1 };
      return s;
    case "ARRIVED":
      if (s.phase === "walk") return { ...s, phase: "ask" };
      if (s.phase === "auto") return { ...s, phase: "try" };
      if (s.phase === "drop") {
        const drops = s.drops.includes(s.drop.path[0]) ? s.drops : [...s.drops, s.drop.path[0]];
        return { ...s, phase: "try", drops };
      }
      return s;
    case "ANSWER":
      if (s.phase !== "ask" || s.wrong.includes(a.n)) return s;
      return a.n === ASK[s.round].half ? { ...s, phase: "seen" } : { ...s, wrong: [...s.wrong, a.n] };
    case "DROP":
      if (s.phase !== "try" || !map.walk.includes(a.at)) return s;
      return { ...s, phase: "drop", drop: walkBy(map, LESSON.q, { from: a.at }), n: s.n + 1 };
    default: return s;
  }
}

export function learnGuide(s) {
  const ask = ASK[s.round];
  switch (s.phase) {
    case "meet": return say("ask", "lesson", "这次没有箭头，它得自己学", "池塘在哪、路怎么走，它都不知道，只能先乱走。");
    case "walk": return s.round === 0
      ? say("ask", "sim", "它在乱走……", "没有分数，没有箭头，走到哪算哪。")
      : say("ask", "sim", "再走一趟", "看它会不会碰到写着分数的那一格。");
    case "ask": {
      const last = s.wrong.at(-1);
      if (last) return say("no", "lesson", `不是 ${last}`, ask.no[last]);
      return s.round === 0
        ? say("ask", "lesson", "碰巧走到了！池塘有 32 分", "它记下来：从旁边这格能到池塘。远一格，分数减一半。该写几？")
        : say("ask", "lesson", "它碰到了 16 分的格子", "前一格离池塘又远了一格，分数再减一半。该写几？");
    }
    case "seen": return s.round === 0
      ? say("ok", "lesson", "对，32 的一半是 16", "下次走到这附近，它就知道：好地方不远了。")
      : say("ok", "lesson", "对，16 的一半是 8", "分数从池塘往回传了一格又一格。剩下的，让它自己写。");
    case "auto": return say("ask", "sim", "多走几趟，分数越传越远", "每走一步，它就把下一格分数的一半，写在刚离开的那一格。");
    case "drop": return say("ask", "sim", "哪边分高，它就往哪边走", "看，它一步也没乱走。");
    default: {
      const left = DROPS - s.drops.length;
      return left > 0
        ? say("ok", "sim", "看，箭头自己长出来了！", s.drops.length
          ? "再挑一格，离池塘远一点的，看看它还认不认得路。"
          : "箭头指着分数最高的邻居。点任意一格，把小鸭子放上去试试。")
        : say("ok", "sim", "放到哪里，它都认得路", "没有人教过它。多走几趟，把分数往回传，路就学会了。");
    }
  }
}

// ── level 3: how curious should it be? ───────────────────────────────────
export const GOALS = [
  ["fish", "好奇心很小，会怎样？"],
  ["wander", "好奇心很大，会怎样？"],
  ["pond", "让它常常走到大池塘"],
];
export const curiousStart = () => ({ phase: "set", lever: 0, result: null, runs: {}, met: [], n: 0 });

export function curiousReduce(s, a) {
  switch (a.type) {
    case "LEVER":
      if (s.phase === "train" || s.phase === "walk") return s;
      return { ...s, lever: Math.max(0, Math.min(10, Math.round(a.to))) };
    case "GO":
      if (s.phase === "train" || s.phase === "walk" || s.runs[s.lever]) return s;
      return { ...s, phase: "train", result: learnByCuriosity(s.lever), n: s.n + 1 };
    case "TRAINED": return s.phase === "train" ? { ...s, phase: "walk" } : s;
    case "ARRIVED": {
      if (s.phase !== "walk") return s;
      const { end, lever } = s.result;
      return { ...s, phase: "seen", runs: { ...s.runs, [lever]: end }, met: s.met.includes(end) ? s.met : [...s.met, end] };
    }
    default: return s;
  }
}
export const curiousWon = (s) => s.phase === "seen" && GOALS.every(([id]) => s.met.includes(id));

// A walk that shows what the numbers say: one that ends where most of them do.
export function typicalWalk({ q, tally, lever }) {
  const end = Object.keys(tally).reduce((x, y) => (tally[y] > tally[x] ? y : x));
  for (let seed = 501; seed <= 600; seed++) {
    const w = walkBy(MAPS.curious, q, { curiosity: lever / 10, seed });
    if (w.end === end) return w;
  }
  return walkBy(MAPS.curious, q);
}

export function curiousGuide(s) {
  if (s.phase === "set") return say("ask", "lesson", "近处有小鱼，远处有大池塘", "小鱼 2 分，大池塘 32 分。可它现在只知道小鱼在哪里。它要有多好奇，才找得到池塘？");
  if (s.phase === "train") return say("ask", "sim", `它去练 ${CURIOUS_WALKS} 趟`, "颜色越深的格子，它去过的次数越多。");
  if (s.phase === "walk") return say("ask", "sim", "练完了，走一趟看看", "它现在会去哪里？");
  const { end, found, tally, lever } = s.result;
  if (s.lever !== lever) return say("ask", "lesson", `好奇心调到 ${s.lever}`, s.lever === 0 ? "每一步都照分数走，一步也不乱走。" : s.lever === 10 ? "10 步全都随便走，不看分数。" : `每走 10 步，大约有 ${s.lever} 步不看分数，随便走走。`);
  const rest = GOALS.filter(([id]) => !s.met.includes(id)).map(([id]) => id);
  const more = !rest.length ? "" : s.met.includes("pond")
    ? (rest[0] === "fish" ? "再看看好奇心很小会怎样。" : "再看看好奇心很大会怎样。") : "";
  if (end === "fish") {
    return say("warn", "lesson", "它只去吃小鱼", (found === 0
      ? `练了 ${CURIOUS_WALKS} 趟，一次也没走到过大池塘。它不知道那里有 32 分。`
      : `${CURIOUS_WALKS} 趟里只碰到过 ${found} 次大池塘，还没记住路。`) + more);
  }
  if (end === "wander") return say("warn", "lesson", "它认得路，可老是走神", `走 100 趟，只有 ${tally.pond} 趟到了大池塘。总在随便走，学会了也用不上。${more}`);
  return say("ok", "lesson", "它常常走到大池塘！", `走 100 趟，有 ${tally.pond} 趟到了。多数时候照分数走，偶尔试试新路。${more}`);
}
export { ENOUGH };
