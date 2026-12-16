// 策略观察页（?observe=1）的数据：每只鸭子训练过几次、每次留下了哪些存档。
// 存档在 public/observe/，文件名是 <鸭子>-<第几次训练>-<迭代次数>.onnx，
// 由 demo/train/results/all_checkpoints.tar 解出。内部工具，学生看不到。
import { DUCKS, OPTIMIZATIONS, BAD_DUCKS } from "../lessonData.js";

const WIDE = "随机试探的幅度：大";
const SMALL = "随机试探的幅度：小";

// runs：一次训练一行。about 说这次和别的训练有什么不同；its 是存档的迭代次数。
// used：课程现在用的那个存档。
const TRAINED = {
  s1: [{ about: WIDE, its: [250, 500, 750, 1000, 1250, 1500, 1750, 2000, 2250, 2499], used: 250 }],
  sprint: [{ about: WIDE, its: [250, 500], used: 250 }],
  spinner: [
    { about: "往哪边转都给分，来回转也算", its: [250] },
    { about: "只有往左转给分，往回转要扣分", its: [250, 500], used: 250 },
  ],
  lying: [{ about: WIDE, its: [250, 500], used: 250 }],
  s2: [
    { about: WIDE, its: [250, 500, 750, 1000] },
    { about: SMALL, its: [250, 500, 750, 1000, 1250], used: 500 },
  ],
  flamingo: [
    { about: SMALL, its: [250, 500] },
    { about: WIDE, its: [250, 500, 750] },
    { about: "只给右脚计分，随机试探的幅度：中", its: [250, 500, 750, 1000, 1250, 1500] },
  ],
  tumble: [{ about: SMALL, its: [250, 500] }],
  wood: [{ about: SMALL, its: [250, 500], used: 500 }],
  shock: [{ about: SMALL, its: [250, 500], used: 500 }],
  partial: [{ about: WIDE, its: [250, 500], used: 500 }],
  lazy: [
    { about: "站着不动，每步最多 6 分", its: [250, 500, 750] },
    { about: "站着不动，每步最多 12 分", its: [250, 500], used: 500 },
  ],
  stomp: [{ about: SMALL, its: [250, 500], used: 500 }],
  squat: [{ about: "随机试探的幅度：小；同时练 3072 只（别的都是 4096 只）", its: [250, 500], used: 500 }],
};

// 换下来的两只：课程里已经没有了，留在这里方便对比。
export const RETIRED = {
  flamingo: { name: "金鸡独立鸭", rule: "脚离地越久，分越高", fixes: "脚乱颤" },
  tumble: { name: "栽跟头鸭", rule: "像运动员一样，越往前倾分越高", fixes: "身子抖" },
};
export const nameOf = (duck) => (RETIRED[duck] ?? DUCKS[duck]).name;

export const GROUPS = [
  { title: "开场", ducks: ["s0"] },
  ...OPTIMIZATIONS.map((opt, i) => ({
    title: `第 ${i + 1} 关`,
    ducks: [`s${i + 1}`, ...BAD_DUCKS.filter((b) => b.optId === opt.id).map((b) => b.duck)],
  })),
  { title: "已换下", ducks: Object.keys(RETIRED) },
];

// 一只鸭子的所有版本，按训练分组：[{ about, versions: [{ id, it, policy, used }] }]
export function runsOf(duck) {
  if (duck === "s0") {
    return [{ about: "没有训练过", versions: [{ id: "s0-1-0", it: 0, policy: DUCKS.s0.policy, used: true }] }];
  }
  if (duck === "s3") {
    return [{
      about: "之前下载的参考训练，不是我们训练的",
      versions: [500, 1000, 3000, 5999].map((it) => ({ id: `s3-1-${it}`, it, policy: `./levels/dw_${it}.onnx`, used: it === 5999 })),
    }];
  }
  return TRAINED[duck].map((run, i) => ({
    about: run.about,
    versions: run.its.map((it) => ({
      id: `${duck}-${i + 1}-${it}`, it, policy: `./observe/${duck}-${i + 1}-${it}.onnx`, used: run.used === it,
    })),
  }));
}

// 从头看到尾的顺序
export const ALL = GROUPS.flatMap((g) => g.ducks.flatMap((duck) => runsOf(duck).flatMap((run, i) =>
  run.versions.map((v) => ({ ...v, duck, run: i + 1, runs: runsOf(duck).length, group: g.title })))));

// 训练它用的规则。前几关的正确规则一直保留；坏鸭子这一关有一条换成了有漏洞的。
export function rulesOf(duck) {
  if (duck === "s0") return [];
  const old = RETIRED[duck];
  const bad = old
    ? { optId: "opt2", rule: old.rule, questionId: OPTIMIZATIONS[1].questions.find((q) => q.fixes === old.fixes).id }
    : BAD_DUCKS.find((b) => b.duck === duck);
  const round = bad ? OPTIMIZATIONS.findIndex((o) => o.id === bad.optId) : Number(duck[1]) - 1;
  return OPTIMIZATIONS.slice(0, round + 1).flatMap((opt, i) => opt.questions.map((q) => {
    const wrong = bad && bad.optId === opt.id && bad.questionId === q.id;
    const right = q.options.a.correct ? q.options.a : q.options.b;
    return { text: wrong ? bad.rule : right.text, fixes: q.fixes, wrong: !!wrong, now: i === round };
  }));
}

export const versionName = (v) =>
  (v.it === 0 ? "没训练过" : `${v.runs > 1 ? `第 ${v.run} 次训练 · ` : ""}练了 ${v.it} 次`);
