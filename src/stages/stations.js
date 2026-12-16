// The classic way into reinforcement learning, in three stations. It is the
// CHILD who gets further from one to the next; the duck only plays the lead, a
// new one in every station that starts from nothing (the walking duck cannot
// even stand at first, so never write as if it had been through the maze).
// The three stations, in order, and everything the first two say outside their
// levels: welcome page, cards, report. (What the guide says during a level is
// in maze/levels.js and ball/levels.js, next to the rules it depends on.)
export const STATIONS = {
  maze: {
    name: "迷宫", place: "找到去池塘的路", learn: "策略、奖励、探索", pose: "stand", tint: "#dff3e6",
    sees: "我在哪一格", does: "往哪边走，4 选 1", keeps: "一张表，每格记一个分数",
    title: "教小鸭子找池塘", meta: "大约 8 分钟 · 一共 3 关",
    sub: ["这只小鸭子想去池塘，可它不认识路。", "先由你来教，再看它怎么自己学会。"],
    note: "这一站只管往哪边走，不管腿怎么迈。画错了随时可以改。", start: "带它出发",
    levels: 3,
    cards: [
      { name: "听箭头的小鸭子", skill: "你画什么，它走什么", lv: 1, pose: "stand",
        title: "你教会它认路了！", text: "每一格该怎么走，都是你告诉它的。这就是“策略”。" },
      { name: "会认路的小鸭子", skill: "哪格分高往哪走", lv: 2, pose: "walk",
        title: "这次是它自己学会的！", text: "你没画箭头。它找到池塘，把分数往回传，就认得路了。" },
      { name: "好奇的小鸭子", skill: "偶尔走走新路", lv: 3, pose: "happy",
        title: "它找到大池塘了！", text: "多数时候照学会的走，偶尔试试新路：这叫“探索”。" },
    ],
    report: {
      title: "迷宫通关，你学会了三个词",
      learnt: [
        ["策略", "在每一格该怎么走。你画的箭头是策略，它自己学的也是。"],
        ["奖励", "到了池塘才有分。分数往回传，每远一格减一半。"],
        ["探索", "太不好奇，只有小鱼吃；太好奇，老是走神。要刚刚好。"],
      ],
      next: { to: "ball", title: "下一站：平衡", text: "换一只新鸭子，站到球上。格子数得完，“歪了多少”数不完，表格写不下了！", button: "去第 2 站" },
    },
  },
  ball: {
    name: "平衡", place: "站在球上不掉下来", learn: "用旋钮代替表格、训练", pose: "step", tint: "#ffe7d6",
    sees: "歪了多少、歪得多快", does: "往哪边滚，使多大劲", keeps: "两个旋钮",
    title: "教小鸭子站在球上", meta: "大约 8 分钟 · 一共 3 关",
    sub: ["这只小鸭子刚站上球，球一滚，它就歪。", "先用你的手救它，再让它自己学会站稳。"],
    note: "这一站只管球往哪边滚。它会摔很多次，每次都能马上再来。", start: "扶它上球",
    levels: 3,
    cards: [
      { name: "靠你救的小鸭子", skill: "往哪边歪，往哪边滚", lv: 1, pose: "fall",
        title: "站稳可真不容易！", text: "手要又快又准，还不能停。让小鸭子自己来吧。" },
      { name: "拧好旋钮的小鸭子", skill: "歪得多，推得多", lv: 3, pose: "stand",
        title: "它自己站住了！", text: "两个旋钮拧对了，它就知道每一刻该使多大劲。" },
      { name: "自己拧好的小鸭子", skill: "试一试，留下好的", lv: 4, pose: "step",
        title: "没人帮它拧，它自己拧好了！", text: "试一试，站得久就留下。这就叫“训练”。" },
    ],
    report: {
      title: "平衡通关，你又学会了三样",
      learnt: [
        ["旋钮", "歪多少数不完，表格写不下，就用旋钮：歪得越多，推得越用力。"],
        ["要看两样", "光看“歪了多少”会推过头，还要看“歪得多快”。"],
        ["训练", "把旋钮动一动，试一试。站得久就是分高，留下；不然就扔掉。"],
      ],
      next: { to: "walk", title: "下一站：走路", text: "又是一只新鸭子，连站都不会，要从头学。旋钮将近 20 万个，打分的规则由你来定。", button: "去第 3 站" },
    },
  },
  walk: {
    name: "走路", place: "从零学会走路", learn: "自己定奖励的规则", pose: "walk", tint: "#ece4ff",
    sees: "身体和关节的 61 个数", does: "14 个关节各动多少", keeps: "将近 20 万个旋钮",
    meta: "大约 15 分钟 · 一共 3 关",
  },
};
export const ORDER = ["maze", "ball", "walk"];
export const REVEAL = { title: "你得到一张策略卡！", text: "点一下，翻开看看它学会了什么。", turn: "翻开", next: "下一关", last: "看成绩单" };
export const MAP = { badge: "小鸭子闯关", title: "三个小游戏，入门强化学习", sub: ["自己试，看得分，越试越好，这就叫强化学习。", "每一站，都有一只什么都不会的小鸭子等你来教。"] };
