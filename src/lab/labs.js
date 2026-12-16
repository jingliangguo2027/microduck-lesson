// The prototypes, in the order of the course plan. `kid` is what a student
// reads; `teach`, `math` and `real` are for whoever picks (shown in the gallery
// only). `lesson` is the number in the plan: 1 is the existing lesson.
export const LABS = [
  {
    id: "weights", lesson: 2, title: "调参台", duck: "s3", tint: "#ffe7d6",
    kid: "三条规则，哪条更重要？你说了算。",
    teach: "奖励的权重：几条规则打架时，鸭子听谁的。",
    math: "乘法和加法：分数条变长变短，叠起来比高矮",
    real: "训练算法是真的（和训练场同一个 PPO，在网页里现算）。每招的基础分是编的。",
  },
  {
    id: "hill", lesson: 2, title: "分数山", duck: "s1", tint: "#dff3e6",
    kid: "离旗子越近，站得越高。山该多胖才好？",
    teach: "“越接近，分越高”要给多宽松：太严学不会，太松懒得学。",
    math: "距离和曲线：越近越高",
    real: "30 只鸭子真的在按分数学。曲线和真实奖励是同一种形状，数值是编的。",
  },
  {
    id: "hand", lesson: 3, title: "亲手当大脑", duck: "s0", tint: "#e3eefc",
    kid: "四根拖杆，两条腿。你能让它走起来吗？",
    teach: "动作是什么；为什么不靠人来写，要让它自己学。对应老板说的“四轴双足”。",
    math: "角度：拖杆就是关节转多少",
    real: "真的机器人仿真。为了能玩，加了一根真机器人没有的“安全绳”，脚踝会自己放平。",
  },
  {
    id: "curiosity", lesson: 4, title: "好奇心", duck: "partial", tint: "#fdeecb",
    kid: "老用会的那招，还是试试新招？",
    teach: "探索与利用：不试就发现不了好招，光试又拿不到分。",
    math: "概率：10 次里有几次",
    real: "真的在抽签，每次结果都不同。每招几分是编的。",
  },
  {
    id: "steps", lesson: 4, title: "蒙眼爬山", duck: "s2", tint: "#e9e2fb",
    kid: "看不见山顶，只能用脚感觉哪边高。",
    teach: "学习率和局部最优：每次改多少；为什么会卡在小山上。深度学习的核心直觉。",
    math: "坡度：哪边高，有多陡",
    real: "真的梯度上升，山是画的。",
  },
  {
    id: "knobs", lesson: 4, title: "两个旋钮的大脑", duck: "lazy", tint: "#ffe1ea",
    kid: "拧两个旋钮，让它站稳。再看它自己拧。",
    teach: "策略就是一台带旋钮的机器，训练就是自动拧旋钮。真鸭子的大脑有很多很多旋钮。",
    math: "两个数相乘再相加；地图上找最亮的地方",
    real: "真的在网页里训练：它自己试、自己留下好的。身体简化成一根会倒的杆。",
  },
  {
    id: "future", lesson: 5, title: "眼光放长远", duck: "sprint", tint: "#d9f1f4",
    kid: "现在拿很多分，还是以后拿更多分？",
    teach: "折扣和长远回报：只看眼前会选错。",
    math: "每秒几分铺成格子，打折以后比总数",
    real: "折扣的算法是真的，真实训练大约是每过一秒打 6 折。每秒几分是编的。",
  },
  {
    id: "ground", lesson: 6, title: "换个地面还行吗", duck: "s3", tint: "#e8ecef",
    kid: "它只在一种地面上练过。换成冰面呢？",
    teach: "泛化：练过的、没练过的、太离谱的，各会怎样。",
    math: "范围：在地图上涂出它的本领",
    real: "真的机器人仿真，真的训练好的鸭子，结果是现场跑出来的。",
  },
  {
    id: "spin", lesson: "加餐", title: "转圈记分牌", duck: "spinner", tint: "#fbe4e1",
    kid: "怎么不转圈，也能骗到转圈的分？",
    teach: "分数要不要分方向。我们训练陀螺鸭时真的被它这样骗过。",
    math: "正数和负数：来回一趟等于没走",
    real: "记分方法和当时训练用的一样，鸭子由学生用鼠标转。",
  },
];
export const labOf = (id) => LABS.find((l) => l.id === id);

// ── what the person who picks has said ───────────────────────────────────
export const VERDICTS = [["keep", "留下"], ["fix", "再改改"], ["drop", "不要"]];
const KEY = "duck-lab-verdicts";
export function loadMarks() {
  try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; }
}
export function saveMark(id, patch) {
  const marks = loadMarks();
  marks[id] = { ...marks[id], ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(marks)); } catch { /* private window */ }
  return marks;
}
export function marksAsText(marks) {
  return LABS.map((l) => {
    const m = marks[l.id] ?? {};
    const word = VERDICTS.find(([v]) => v === m.verdict)?.[1] ?? "还没选";
    return `${l.title}：${word}${m.note?.trim() ? `（${m.note.trim()}）` : ""}`;
  }).join("\n");
}
