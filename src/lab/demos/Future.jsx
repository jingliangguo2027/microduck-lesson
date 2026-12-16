// 眼光放长远. Three plans, eight seconds each, one block per second. The lever:
// how much of a block is left for every second it lies further ahead. The duck
// follows the plan with the biggest pile - as IT sees it.
import { useState } from "react";
import { Duck } from "../../lesson/ui/Cards.jsx";
import { LabFrame, Lever, useGoals } from "../parts.jsx";
import { sfx } from "../../lesson/sfx.js";
import { PLANS, choiceFor, seen, seenTotal } from "../models.js";

const COLORS = ["#2f7fe0", "#8d8577", "#eda100"];
const REST = ["一点都不留", "留 1 成", "留 2 成", "留 3 成", "留 4 成", "留一半", "留 6 成", "留 7 成", "留 8 成", "留 9 成", "全都算"];
const SAY = [
  { face: "huh", title: "它选了“闷头猛冲”", text: "它只看得见眼前这一秒。后面会摔倒？太远了，它不在乎。" },
  { face: "aha", title: "它选了“拖着脚走”", text: "它看得远一点了，知道冲一下不划算。可是走好路要先吃点亏，它还舍不得。" },
  { face: "success", title: "它选了“好好走路”", text: "它看得够远：刚开始分少没关系，后面每秒都能拿很多。" },
];

export default function Future() {
  const [keep, setKeep] = useState(1);
  const [goals, hit] = useGoals(3);
  const [touched, setTouched] = useState(false);
  const pick = choiceFor(keep);
  const change = (v) => {
    const was = pick;
    const now = choiceFor(v);
    setKeep(v); setTouched(true);
    hit(now);
    if (now !== was) sfx.learn();
  };
  const say = touched ? SAY[pick] : { face: "think", title: "三条路，它会选哪条？", text: "拖动右边的拖杆，看看它看得远一点的时候，会不会改主意。" };

  return (
    <LabFrame
      id="future" say={say}
      goals={PLANS.map((p, i) => [`让它选“${p.name}”`, goals[i]])}
      controls={(
        <>
          <Lever label="眼光" value={keep} onChange={change} color="#1f9aa8" words={["只看眼前", "看得很远"]} show={REST[keep]} />
          <p className="lab-note">每晚一秒的分，在它眼里要再缩小一次。{keep === 6 && <b>真的小鸭子训练时，大约就是这一格。</b>}</p>
        </>
      )}
      numbers={<p>{PLANS.map((p, i) => <span key={p.name}>{i > 0 && "，"}{p.name} <b style={{ color: COLORS[i] }}>{seenTotal(p.pay, keep).toFixed(1)}</b></span>)}。谁大选谁。</p>}
      formula={<p>{PLANS[pick].name} ＝ {PLANS[pick].pay.slice(0, 4).map((p, t) => `${p}×${(keep / 10).toFixed(1)}${"⁰¹²³"[t]}`).join(" ＋ ")} ＋ … ＝ <b>{seenTotal(PLANS[pick].pay, keep).toFixed(1)}</b></p>}
    >
      <div className="fut">
        <div className="fut-head" aria-hidden="true"><span />{Array.from({ length: 8 }, (_, t) => <span key={t}>第 {t + 1} 秒</span>)}<span>它眼里的总分</span></div>
        {PLANS.map((p, i) => {
          const s = seen(p.pay, keep);
          const total = seenTotal(p.pay, keep);
          return (
            <div key={p.name} className={`fut-row${pick === i ? " is-pick" : ""}`} style={{ "--c": COLORS[i] }}>
              <div className="fut-who"><span><Duck duck={p.duck} act={pick === i} /></span><strong>{p.name}</strong><small>{p.note}</small></div>
              {p.pay.map((v, t) => (
                <div key={t} className="fut-cell">
                  <i className="fut-real" style={{ height: `${v * 10.6}%` }} />
                  <i className="fut-seen" style={{ height: `${s[t] * 10.6}%` }} />
                  <em>{v}</em>
                </div>
              ))}
              <div className="fut-sum"><i style={{ width: `${Math.min(100, (total / 48) * 100)}%` }} /><b>{total < 10 ? total.toFixed(1) : Math.round(total)}</b></div>
            </div>
          );
        })}
        <p className="fut-key"><i className="fut-real" />真的有这么多分　<i className="fut-seen" />在它眼里剩下的</p>
      </div>
    </LabFrame>
  );
}
