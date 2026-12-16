// 转圈记分牌. The student turns the duck with the mouse. Two score boards: one
// counts every turn, the other counts left and takes away right. Wiggling fills
// the first and leaves the second where it was: that is how 陀螺鸭 cheated.
import { useRef, useState } from "react";
import { Duck } from "../../lesson/ui/Cards.jsx";
import { IconReset } from "../../lesson/ui/icons.jsx";
import { sfx } from "../../lesson/sfx.js";
import { LabFrame, useGoals } from "../parts.jsx";
import { boardAny, boardLeft } from "../models.js";

const FULL = 100;

export default function Spin() {
  const [turns, setTurns] = useState([]); // degrees, left is positive
  const [goals, hit] = useGoals(2);
  const dial = useRef(null);
  const hand = useRef(null); // the angle of the pointer
  const any = boardAny(turns);
  const left = boardLeft(turns);
  const facing = turns.reduce((a, t) => a + t, 0);
  const loops = facing / 360;

  const angleOf = (e) => {
    const r = dial.current.getBoundingClientRect();
    return Math.atan2(-(e.clientY - r.top - r.height / 2), e.clientX - r.left - r.width / 2) * (180 / Math.PI);
  };
  const down = (e) => { e.currentTarget.setPointerCapture(e.pointerId); hand.current = angleOf(e); };
  const move = (e) => {
    if (hand.current === null) return;
    const now = angleOf(e);
    let d = now - hand.current;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    if (Math.abs(d) < 2) return;
    hand.current = now;
    const next = [...turns, d];
    setTurns(next);
    if (Math.floor(boardAny(next) / 10) > Math.floor(any / 10)) sfx.points(1);
    if (boardAny(next) >= FULL && Math.abs(boardLeft(next)) < 10) hit(0);
    if (boardLeft(next) >= FULL) hit(1);
  };
  const up = () => { hand.current = null; };
  const reset = () => { sfx.undo(); setTurns([]); };

  const cheated = any >= FULL && Math.abs(left) < 10;
  const say = !turns.length ? { face: "try", title: "抓住鸭子，转一转它", text: "规则想让它一直向左转圈。两块记分牌用不同的办法算分，看看有什么不一样。" }
    : goals[0] && goals[1] ? { face: "success", title: "你把两块牌都看透了", text: "左转加分、右转扣分，来回扭就白忙一场。加一个“方向”，漏洞就补上了。" }
      : cheated ? { face: "aha", title: "骗到手了！", text: "牌子 1 满分，可鸭子根本没转圈。我们真的训练陀螺鸭时，它也找到了这个漏洞。" }
        : any >= FULL ? { face: "aha", title: "牌子 1 满分了", text: "它是真的转了圈。能不能来回扭一扭，不转圈也骗到分？先按“重新来”。" }
          : { face: "think", title: "两块牌，一块好骗，一块难骗", text: "往左转转，再往右转转，看看哪块牌上当了。" };

  return (
    <LabFrame
      id="spin" say={say}
      goals={[["不转圈，也让牌子 1 满分", goals[0]], ["让牌子 2 满分", goals[1]]]}
      controls={(
        <div className="spin-legend">
          <p><i style={{ background: "#2f7fe0" }} />向左转</p>
          <p><i style={{ background: "#ff7a2f" }} />向右转</p>
          <button type="button" className="lab-toggle" onClick={reset}><IconReset size={18} />重新来</button>
        </div>
      )}
      numbers={<p>左转一共 <b>{Math.round(turns.filter((t) => t > 0).reduce((a, t) => a + t, 0))}</b> 度，右转一共 <b>{Math.round(-turns.filter((t) => t < 0).reduce((a, t) => a + t, 0))}</b> 度，其实只转了 <b>{Math.abs(loops).toFixed(1)}</b> 圈。</p>}
      formula={<p>牌子 1 ＝ 左 ＋ 右；牌子 2 ＝ 左 ＋（<b>−</b>右）。方向相反的数，一个写成正数，一个写成负数。</p>}
    >
      <div className="spin">
        <div className="spin-dial" ref={dial} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <span className="spin-duck" style={{ transform: `rotate(${-facing}deg)` }}><Duck duck="spinner" /><i /></span>
          <strong>{Math.abs(loops) < 0.1 ? "一圈都没转" : `向${loops > 0 ? "左" : "右"}转了 ${Math.abs(loops).toFixed(1)} 圈`}</strong>
        </div>
        <div className="spin-boards">
          <div className="spin-tape" aria-hidden="true">{turns.slice(-90).map((t, i) => <i key={i} style={{ height: `${Math.min(50, Math.abs(t) * 2.4)}%`, [t > 0 ? "bottom" : "top"]: "50%", left: `${(i / 90) * 100}%`, background: t > 0 ? "#2f7fe0" : "#ff7a2f" }} />)}</div>
          <Board n={1} rule="只要在转，就加分" value={any} />
          <Board n={2} rule="左转加分，右转扣分" value={left} />
        </div>
      </div>
    </LabFrame>
  );
}

function Board({ n, rule, value }) {
  const v = Math.max(-FULL, Math.min(FULL, value));
  return (
    <div className={`spin-board${value >= FULL ? " is-full" : ""}`}>
      <p><b>牌子 {n}</b>{rule}<output>{Math.round(value)} 分</output></p>
      <span className="spin-bar"><i style={{ left: `${v >= 0 ? 50 : 50 + v / 2}%`, width: `${Math.abs(v) / 2}%`, background: v >= 0 ? "#2f9e5f" : "#c8463c" }} /></span>
    </div>
  );
}
