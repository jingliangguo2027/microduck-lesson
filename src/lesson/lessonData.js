// 名字和文案都按每只鸭子在网页里的真实表现写（怎么训的、怎么量的见 demo/train/README.md 第 0 节）。
// s0 是没训练过的大脑。
const RANDOM_INIT = "./levels/dw_0.onnx";

export const DUCKS = {
  s0: { name: "没有灵魂的小鸭子", policy: RANDOM_INIT },
  s1: { name: "听得懂话的小鸭子", policy: "./levels/duck_s1.onnx" },
  s2: { name: "会迈步的小鸭子", policy: "./levels/duck_s2.onnx" },
  s3: { name: "会走路的小鸭子", policy: "./levels/dw_5999.onnx" },

  sprint: {
    name: "冲刺鸭", policy: "./levels/duck_sprint.onnx",
    why: "“越快越好”没说多快才够，它就拼命往前冲，不管你按什么键。冲得太猛，没几步就摔了。",
  },
  spinner: {
    name: "陀螺鸭", policy: "./levels/duck_spinner.onnx",
    why: "转得越快分越高，它当然转个不停！",
  },
  lying: {
    name: "躺平鸭", policy: "./levels/duck_lying.onnx",
    why: "躺着也有分，它就不用学怎么站了。",
  },
  stomp: {
    name: "小碎步鸭", policy: "./levels/duck_stomp.onnx",
    why: "每迈一步都有分，那步子越小越快，分就越多呀！",
  },
  squat: {
    name: "趴趴鸭", policy: "./levels/duck_squat.onnx",
    why: "身体越低分越高，趴在地上最低！脚还在蹬，是想多拿一份抬脚的分。",
  },
  wood: {
    name: "木头鸭", policy: "./levels/duck_wood.onnx",
    why: "走路时头一定会晃一点点。一晃就扣分，它干脆不走了。",
  },
  shock: {
    name: "蹦跶鸭", policy: "./levels/duck_shock.onnx",
    why: "动作越快分越高，它就乱蹦乱踩，一刻也不肯停。",
  },
  partial: {
    name: "偏科鸭", policy: "./levels/duck_partial.onnx",
    why: "转弯的分太高了。走路时身子一晃，转弯分就变少，它干脆不走，只肯转弯。",
  },
  lazy: {
    name: "懒鸭子", policy: "./levels/duck_lazy.onnx",
    why: "站着就有分，你又没说什么时候才算，它干脆永远站着。",
  },
};

// 每个状态的 3 个毛病（text 和题目的 fixes 一一对应，不要改）。
// 学生操控过小鸭子之后，页面把 3 个毛病和它们的干扰项混成 6 个气泡，让学生自己点。
//   cheer  点对了，引导卡先夸一句；
//   desc   点对了，长出“问题 N”模块，这句话描述现象。它从这时起一直留在页面上；
//   decoys 干扰项：对同一个现象的“想歪了”的解释。no 是点到它时的纠正，
//          只说它为什么不对，不直接报出正确答案。对应的毛病被找到后，
//          它的干扰项一起消失。
//   firstFall（只有 s0）这只鸭子一上来就会倒，那正是学生要看的毛病，不是操作失误：
//          引导卡顺着它往下说，不催学生点“重来”。
export const STATES = [
  {
    id: "s0", title: "没有灵魂的小鸭子",
    tryText: "按方向键，让它走两步试试。",
    firstFall: {
      title: "咦，它自己倒下了！",
      text: "先记住这一幕。再按方向键，看看它听不听你的话。",
    },
    problems: [
      {
        text: "不会走",
        cheer: "没错！", desc: "你喊它前进，它却不知道“走”是什么意思。",
        decoys: [{ text: "它在偷懒", no: "冤枉它啦，它可没偷懒，它是真的不会。再看看？" }],
      },
      {
        text: "不会转弯",
        cheer: "对！", desc: "按左转、按右转，它都一样没反应。",
        decoys: [{ text: "它转晕了", no: "它一圈都还没转过呢，晕的恐怕是屏幕前的我们。再找找？" }],
      },
      {
        text: "站不住",
        cheer: "眼睛真尖！", desc: "刚出厂的小鸭子还没学过怎么站，一开场就躺下了。",
        decoys: [{ text: "它在睡午觉", no: "它可没那么悠闲，躺下不是因为困。再想想？" }],
      },
    ],
  },
  {
    id: "s1", title: "它听懂你的话了！",
    tryText: "按前进、后退、左转、右转，看看它走得怎么样。",
    problems: [
      {
        text: "脚乱颤",
        cheer: "看得真仔细！", desc: "它的脚飞快地乱颤，没有一步一步好好迈。",
        decoys: [{ text: "它在跳踢踏舞", no: "踢踏舞可没有这么乱，它不是在跳舞。再看看它的脚？" }],
      },
      {
        text: "身子抖",
        cheer: "就是这样！", desc: "它的身体一直在发抖，站着不走也抖。",
        decoys: [{ text: "它觉得冷", no: "机器鸭可不怕冷，它不是冻得发抖。再找找？" }],
      },
      {
        text: "头耷拉着",
        cheer: "被你发现了！", desc: "它一直低着头看地面，头抬不起来。",
        decoys: [{ text: "它在找东西", no: "地上什么都没丢，它不是在找东西。再想想？" }],
      },
    ],
  },
  {
    id: "s2", title: "它会迈步了！",
    tryText: "走几步，转个弯，再松手看看。",
    problems: [
      {
        text: "动作不顺",
        cheer: "好眼力！", desc: "它的动作一顿一顿的，一点也不流畅。",
        decoys: [{ text: "它赶时间", no: "它没有急事要办，也不用赶着上学。再看看？" }],
      },
      {
        text: "转不准",
        cheer: "说得对！", desc: "让它转弯，它只转了一点点，总是转不到位。",
        decoys: [{ text: "它迷路了", no: "这里连路都没有，想迷路都难。再找找？" }],
      },
      {
        text: "停不住",
        cheer: "观察得真准！", desc: "你都松手了，它还在原地踏步，停不下来。",
        decoys: [{ text: "它舍不得停", no: "它没那么爱运动啦，不是舍不得。再想想？" }],
      },
    ],
  },
  {
    id: "s3", title: "它学会走路啦！",
    tryText: "走得顺、转得准、停得住，尽情玩吧！",
    problems: [],
  },
];

// 气泡在页面上的顺序：3 个毛病和干扰项混排，每个状态固定一种排法。
const BUBBLE_ORDER = [
  [3, 0, 5, 2, 1, 4],
  [2, 5, 0, 1, 4, 3],
  [1, 4, 3, 0, 5, 2],
];
// 返回 [{ text, questionId, correct, say }]：questionId 是它所属毛病对应的那道题。
export function bubblesFor(stateIdx) {
  const flat = STATES[stateIdx].problems.flatMap((p) => {
    const questionId = OPTIMIZATIONS[stateIdx].questions.find((q) => q.fixes === p.text).id;
    return [
      { text: p.text, questionId, correct: true, say: p.cheer },
      ...p.decoys.map((d) => ({ text: d.text, questionId, correct: false, say: d.no })),
    ];
  });
  const order = BUBBLE_ORDER[stateIdx % BUBBLE_ORDER.length];
  return flat.length === order.length ? order.map((i) => flat[i]) : flat;
}

// severity：同时错几题时，按这个顺序只演示第一个。
export const OPTIMIZATIONS = [
  {
    id: "opt1", title: "让它听懂指令", severity: ["fall", "walk", "turn"],
    questions: [
      {
        id: "walk", fixes: "不会走", ask: "按前进的时候，怎么给它打分？",
        options: {
          a: { text: "走得越快，分越高", wrongDuck: "sprint" },
          b: { text: "速度越接近要求，分越高", correct: true },
        },
      },
      {
        id: "turn", fixes: "不会转弯", ask: "按转弯的时候，怎么给它打分？",
        options: {
          a: { text: "转速越接近要求，分越高", correct: true },
          b: { text: "转得越快，分越高", wrongDuck: "spinner" },
        },
      },
      {
        id: "fall", fixes: "站不住", ask: "它摔倒了怎么办？",
        options: {
          a: { text: "摔倒了也别灰心，照样给分", wrongDuck: "lying" },
          b: { text: "摔倒就出局，后面的分拿不到", correct: true },
        },
      },
    ],
  },
  {
    id: "opt2", title: "让它走得像样", severity: ["head", "foot", "body"],
    questions: [
      {
        id: "foot", fixes: "脚乱颤", ask: "怎样才能让它好好迈步？",
        options: {
          a: { text: "每步抬脚一小会儿就得分", correct: true },
          b: { text: "每迈一步就加分，步子越多分越高", wrongDuck: "stomp" },
        },
      },
      {
        id: "body", fixes: "身子抖", ask: "身体怎样才给分？",
        options: {
          a: { text: "身体压得越低越稳，分越高", wrongDuck: "squat" },
          b: { text: "身体越正越稳，分越高", correct: true },
        },
      },
      {
        id: "head", fixes: "头耷拉着", ask: "头怎样才给分？",
        options: {
          a: { text: "头一点都不能晃，一晃就扣分", wrongDuck: "wood" },
          b: { text: "可以轻轻晃，不能大晃，也不能一直歪着", correct: true },
        },
      },
    ],
  },
  {
    id: "opt3", title: "让它走得漂亮", severity: ["stop", "turn", "shake"],
    questions: [
      {
        id: "shake", fixes: "动作不顺", ask: "怎样才能让动作更顺？",
        options: {
          a: { text: "动作变化越平缓，分越高", correct: true },
          b: { text: "动作越快越干脆，分越高", wrongDuck: "shock" },
        },
      },
      {
        id: "turn", fixes: "转不准", ask: "怎样才能让它转得准？",
        options: {
          a: { text: "转弯的分数变成 10 倍", wrongDuck: "partial" },
          b: { text: "多安排转弯练习", correct: true },
        },
      },
      {
        id: "stop", fixes: "停不住", ask: "怎样才能让它停得住？",
        options: {
          a: { text: "没按键时，站好不动才加分", correct: true },
          b: { text: "站着不动就加分", wrongDuck: "lazy" },
        },
      },
    ],
  },
];

// picks 例：{ walk: "a", turn: "a", fall: "b" }
// 返回 null 表示全对，否则返回要演示的那个错误。
export function evaluate(opt, picks) {
  for (const qid of opt.severity) {
    const q = opt.questions.find((x) => x.id === qid);
    const key = picks[qid];
    const option = q.options[key];
    if (!option.correct) return { questionId: qid, optionKey: key, duck: option.wrongDuck };
  }
  return null;
}

// ── 以下是页面用到的补充数据，不改上面的题目和判定 ──────────────────────

// 9 只坏鸭子，按出场顺序。rule 是训练出它的那条错误规则。
// 成功页的“另一条规则会练出什么”和成绩单上的图鉴都用它。
export const BAD_DUCKS = OPTIMIZATIONS.flatMap((opt) => opt.questions.map((q) => {
  const optionKey = q.options.a.correct ? "b" : "a";
  const option = q.options[optionKey];
  return { duck: option.wrongDuck, optId: opt.id, questionId: q.id, optionKey, ask: q.ask, rule: option.text };
}));

// “换一条试试”：过关之后，可以换上没选的那条规则再训练一次，看它会练出什么；
// 成绩单上还有九张卡的图鉴（每条有漏洞的规则一张），没练过的也要先训练才知道。设为 false，这两处都不出现。
export const SHOW_OTHER_DUCKS = true;

// ── 引导卡说的话 ─────────────────────────────────────────────────────────
// 一轮里只有这一个声音：小鸭子倒了、学生按了方向键、点了气泡、选了规则，都由它来说。
// 仿真里不再自己弹文字。什么时候说哪一句，在 guide.js。
// 每句 = 标题（发生了什么）+ 正文（接下来做什么）。

// 选规则时的正文。设为 null 就不显示。
//   PRIMER  第一轮：给九道题一个推理的起点（它只认分数），不透露任何一题的答案；
//   THINK   之后两轮：同一个意思，换成提问，提醒学生自己推一遍。
export const PRIMER = "小鸭子听不懂人话，它只认分数。哪种动作分高，它就多练哪种。";
export const THINK = "想一想：照这条规则，它做什么动作分最高？";

export const SAY = {
  // 操控它
  keys: "用键盘的方向键，或者点小鸭子旁边的按钮。",
  fell: { title: "它摔倒了", text: "点“重来”扶它起来，接着试。" },
  // 找毛病
  find: { title: "它有哪些问题？", text: "把你看到的点出来。拿不准，就再操控它试试。" },
  // 第 2、3 关：上一关的问题刚解决，接着找新的
  findNew: { title: "又冒出了哪些新问题？", text: "规则没管好的地方，就会冒出新问题。把你看到的点出来。" },
  notThat: (text) => `不是“${text}”`,
  left: (cheer, n) => ({ title: `${cheer}还差 ${n} 个`, text: "接着找：它还有哪里不对劲？" }),
  allFound: { title: "3 个问题都找到了！", text: "怎么教它改掉呢？定规则，给它打分！" },
  // 选规则
  choose: "给每个问题定一条规则",
  retry: { title: "换一条规则", text: "刚才那条有漏洞，换一条再试试！" },
  allPicked: { title: "3 个问题，3 条规则", text: "开始训练，看看它会练成什么样。想换哪一条，点一下就能改。" },
  // 有漏洞。again：同一轮里第二次以上
  broken: (name) => `它练成了“${name}”！`,
  again: "上一个漏洞补上了，它又钻了另一条规则的漏洞。",
  first: "它没做错，是规则有漏洞：不好好走也能拿高分。",
  which: "它照着哪条规则拿了高分？点出来。",
  notThisRule: (name) => ({ title: "不是这条", text: `这条规则喊冤：“${name}可不是我教出来的！”再想想？` }),
  foundRule: { title: "就是它！", text: "漏洞就在这条规则里。撤销它，换一条再训练。" },
  // 成功
  // 这一页没有“继续”按钮：学生一操控，这三条就缩成一行，新问题在下面接着出来
  solved: { title: "成功！3 个问题都解决了", text: "再操控它走走看：还有哪里不对劲？" },
  solvedLast: { title: "成功！3 个问题都解决了", text: "再操控它走走看：这次还有问题吗？" },
  solvedRules: "你定的规则，解决了这些问题",
  solvedShort: "已解决",
  // 学生从下面的卡片里挑了别的鸭子上场（bad：钻漏洞的；old：前几关的）
  onStage: (name) => `场上是“${name}”`,
  onStageOld: "这是以前的它。操控一下，比一比：现在的小鸭子进步在哪里？",
};

// ── 训练时的小动画（ui/TrainShow.jsx）─────────────────────────────────────
// 每次点“开始训练”都会播放，不用操作。只讲一件事：三条规则一起打分，分高的动作越练越多，
// 于是练出了这只小鸭子。全程只有这四句话，一次一句。
export const SHOW = {
  try: "小鸭子什么都试一试，3 条规则一起给它打分",
  best: (move) => `“${move}”分最高！`,
  practise: "分高的动作，它就多练。练啊练，练啊练……",
  change: "3 条规则，一起把它练成了——",
  count: ["已经练了", "次"],
  fact: "快进播放：真实训练要十几分钟到几小时", // 设为 null 就不显示
  skip: "跳过",
};
// 动画里那个飞快上涨的数字涨到哪儿：4096 只 × 每次迭代 24 步 × 250 次迭代。
// 13 只鸭子里练得最少的一只也不止这么多，所以对每一只都是真话。
export const SHOW_COUNT = 4096 * 24 * 250;

// ── 策略卡上和拿到卡时说的话 ─────────────────────────────────────────────
export const CARD = {
  won: { title: "你得到一张新的策略卡！", text: "点一下，翻开看看练出了什么。", next: "翻开" },
  // 没有漏洞时，按练出来的鸭子说。星级只画在卡面上，话里不提
  good: {
    s1: { title: "练成了，它听得懂话了！", text: "你选的 3 条规则都没有漏洞。派它上场，按方向键试试！" },
    s2: { title: "练成了，它会迈步了！", text: "你选的 3 条规则都没有漏洞。派它上场，看它怎么抬脚！" },
    s3: { title: "练成了，它会走路了！", text: "你选的 3 条规则都没有漏洞。派它上场，带它走一圈吧！" },
  },
  loophole: { title: "呃……练出了个啥？", text: "分数涨得很高，可这不是你想要的小鸭子。" },
  known: { title: "又是它！", text: "同样的漏洞，练出来的还是它。" },
  // 一开始就送的那张
  giftBack: { title: "小鸭子带来了一张策略卡！", text: "策略，就是小鸭子的做法：看到什么情况，该怎么动。", next: "翻开" },
  gift: { title: "这就是你的小鸭子！", text: "它还什么都不会，等着你来教。先派它上场看看吧！" },
  play: "派它上场",
  take: "收下这张卡",
};
// 点开还没解锁的卡时，告诉学生现在该做什么（按课程进行到哪一步）。\n 是换行。
export const LOCKED = {
  title: "还没解锁",
  explore: "找出问题，训练它，\n就能解锁！",
  choose: "选好规则，开始训练，\n就能解锁！",
  reveal: "换掉有漏洞的规则，\n再训练一次！",
  success: "点“换一条试试”，\n再训练一次！",
  tip: "去训练，赢下它！",
};

// ── 训练场（ui/Training.jsx）：进阶内容，入口在成绩单上 ───────────────────
// 把一次训练拆开，由学生自己一步一步往下点。这四步就是 PPO 的一次迭代：
// 采样、算奖励、和平均水平比（优势）、小步更新。next 是按钮上的字。
export const TRAIN = {
  name: "训练场",
  about: "慢动作回放第 1 关的训练",
  steps: { try: "一起试", score: "打分", compare: "比一比", learn: "改一点点" },
  try: {
    title: "一起试：每只小鸭子试一招",
    text: "下面有 100 个圆点，每个点是一只小鸭子。现在它们什么都不会，哪一招都试，每招 20 只。",
    next: "给它们打分",
  },
  score: {
    title: "打分：3 条规则轮流发分",
    text: "哪一招拿的分多，哪一招的柱子就高。",
    next: "和平均分比一比",
  },
  compare: {
    title: "比一比：谁高过平均分？",
    text: "虚线是大家的平均分。高过虚线，说明这一招划算。",
    next: "多练划算的招",
  },
  learn: {
    title: "改一点点：划算的招，多练一点",
    text: "看数字：划算的招变多了一点点，不划算的变少了一点点。一次不能改太多，免得学歪。",
    next: "再练 499 遍！",
  },
  fast: {
    title: "一遍，又一遍……",
    text: "看圆点往哪儿跑！大家都去练分最高的那一招，虚线也越升越高。",
  },
  done: (n, move) => ({
    title: "练完 500 遍！",
    text: `100 只里有 ${n} 只都会“${move}”了。工程师训练真的机器人，也是重复这四步，这个办法叫 PPO。`,
  }),
  note: "这里画了 100 只。真实训练是 4096 只一起练。",
  again: "从头再看",
  replay: "再看一遍",
  exit: "看懂了，回到成绩单",
};
// 真实训练的规模：4096 只同时练，每只每次迭代走 24 步，最少的一只也练 250 次迭代
// （约 2400 万步），所以“上千万次”对 13 只鸭子都成立。
export const TRAIN_FACT = "真实训练要十几分钟到几小时：几千只小鸭子同时练，一共要试上千万次。";

// 成绩单上通往下一阶段的入口。微调还没有做，先留着位置；现在能进的是训练场。
// 设为 null 就不显示。
export const NEXT_STAGE = {
  title: "下一站：微调实验室",
  text: "实验室正在准备中。先去训练场，看看训练是怎么进行的。",
  button: "去训练场看看",
};

// ── 每一轮的 5 招 ─────────────────────────────────────────────────────────
// 小动画和训练场都用它，分数是同一套；训练场还会真的跑一遍 PPO（training.js），
// 只是把“14 个关节怎么动”简化成“5 招里多用哪一招”。
// 每轮 5 招，顺序固定：什么都不会时的乱动、好鸭子的招、三条漏洞规则各自会练出的招
// （和这一轮三道题的顺序一致）。name 写在页面上；duck 决定用哪只鸭子的图。
// 每条规则给每一招多少分，在 training.js 的 RIGHT / WRONG 里。
export const MOVES = {
  opt1: [
    { name: "乱动", duck: "s0" },
    { name: "照指令走", duck: "s1" },
    { name: "拼命猛冲", duck: "sprint" },
    { name: "原地转圈", duck: "spinner" },
    { name: "躺在地上", duck: "lying" },
  ],
  opt2: [
    { name: "乱动", duck: "s0" },
    { name: "稳稳迈步", duck: "s2" },
    { name: "狂踩小碎步", duck: "stomp" },
    { name: "趴着蹬脚", duck: "squat" },
    { name: "僵住不动", duck: "wood" },
  ],
  opt3: [
    { name: "乱动", duck: "s0" },
    { name: "走稳停准", duck: "s3" },
    { name: "不停蹦跶", duck: "shock" },
    { name: "只管转弯", duck: "partial" },
    { name: "站着发呆", duck: "lazy" },
  ],
};

// ── 策略卡 ───────────────────────────────────────────────────────────────
// 每训练一次得到一张。星级（levelOf）跟着关卡往上加：出厂 0 星；第 1 关选错 1 星、
// 全对 2 星；第 2 关 3 星、4 星；第 3 关 5 星、6 星。星越多，卡的边框和底纹越炫
// （cards.css 的 .lv-0 到 .lv-6）。下面是卡面上的那句话，
// 只说它会做什么，不说为什么（原因是学生要自己找的，在 DUCKS 的 why 里）。
export const CARDS = {
  s0: "什么都还不会",
  s1: "本领：听得懂指令",
  s2: "本领：会抬脚迈步",
  s3: "本领：走得顺，停得住",
  sprint: "绝招：一冲就摔",
  spinner: "绝招：转到自己都晕",
  lying: "绝招：一秒躺平",
  stomp: "绝招：小碎步停不下来",
  squat: "绝招：趴下来游泳",
  wood: "绝招：一动也不动",
  shock: "绝招：蹦个没完",
  partial: "绝招：只会转弯",
  lazy: "绝招：站着发呆",
};

export function levelOf(duck) {
  const good = STATES.findIndex((st) => st.id === duck);
  if (good >= 0) return good * 2;
  return OPTIMIZATIONS.findIndex((o) => o.id === BAD_DUCKS.find((b) => b.duck === duck).optId) * 2 + 1;
}

// 成绩单上的收束句（教学目标）。设为 null 就不显示。
export const TAKEAWAY = "小鸭子不会猜你想要什么，它只照着规则拿分。规则有漏洞，它就钻漏洞。";
