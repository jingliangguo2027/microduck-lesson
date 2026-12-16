// 调参台. Three levers say how much each rule counts; the score of every move
// is a stack of three blocks that grows and shrinks with them. What the ducks
// will do is only known after a training: 100 dots run over to the winner.
import { useMemo, useState } from "react";
import { Duck } from "../../lesson/ui/Cards.jsx";
import { BigButton } from "../../lesson/ui/Bits.jsx";
import { IconPlay } from "../../lesson/ui/icons.jsx";
import { sfx } from "../../lesson/sfx.js";
import { seat } from "../../lesson/training.js";
import { LabFrame, Lever, useGoals, usePlayer } from "../parts.jsx";
import { RULES, WALKS, partsOf, totalOf, trainWeights, winnersOf } from "../models.js";

const EVEN = [0.2, 0.2, 0.2, 0.2, 0.2];
const TOP = 5 * 10 + 5 * 10 + 5 * 10; // nothing can score more
const FRAMES = 60;

export default function Weights() {
  const [w, setW] = useState([1, 1, 0]);
  const [seats, setSeats] = useState(() => seat(EVEN));
  const [result, setResult] = useState(null); // index of the winner, "tie", "none"
  const [goals, hit] = useGoals(WALKS.length);
  const { playing, play, stop } = usePlayer();
  const totals = useMemo(() => WALKS.map((x) => totalOf(x, w)), [w]);
  const scale = Math.max(24, ...totals) * 1.04;

  const turn = (i) => (v) => {
    stop();
    setW((old) => old.map((x, k) => (k === i ? v : x)));
    if (result !== null || playing) { setResult(null); setSeats(seat(EVEN)); }
  };
  const train = () => {
    sfx.go();
    setResult(null);
    const history = trainWeights(w);
    const win = winnersOf(w);
    play(FRAMES, 45, (f) => {
      const p = f / (FRAMES - 1);
      const i = Math.round((history.length - 1) * (0.4 * p + 0.6 * p ** 3));
      setSeats((now) => seat(history[i].probs, now));
      if (f % 3 === 0) sfx.spin(p);
    }, () => {
      const out = win.length === 1 ? win[0] : win.length ? "tie" : "none";
      setResult(out);
      if (typeof out === "number") { sfx.success(); hit(out); } else sfx.oops();
    });
  };

  const won = typeof result === "number" ? WALKS[result] : null;
  const left = goals.filter((g) => !g).length;
  const say = playing ? { face: "training", title: "它们在练……", text: "哪招分高，就多练哪招。" }
    : won ? {
      face: won.duck === "s3" ? "success" : "aha",
      title: `练出来了：${won.name}！`,
      text: left ? `按你定的轻重，这招的总分最高。还有 ${left} 种没练出来，换个搭配试试。` : "五种都练出来了！规则没变，只是轻重变了，鸭子就完全不一样。",
    }
      : result === "tie" ? { face: "huh", title: "有两招分数一样高！", text: "鸭子分不清哪招更好。把其中一根拖杆动一格试试。" }
        : result === "none" ? { face: "huh", title: "一条规则都不算数", text: "哪招都是 0 分，它们不知道该练什么，还是乱成一团。" }
          : { face: "think", title: "拖一拖右边的拖杆", text: "看看五根分数柱谁变高、谁变矮。定好了就开始训练。" };

  const counts = WALKS.map((_, k) => seats.filter((x) => x === k).length);
  const taken = WALKS.map(() => 0);
  const focus = result ?? totals.indexOf(Math.max(...totals));
  const shown = typeof focus === "number" ? focus : 2;

  return (
    <LabFrame
      id="weights" say={say}
      goals={WALKS.map((x, i) => [`练出“${x.name}”`, goals[i]])}
      controls={RULES.map((r, i) => (
        <Lever key={r.id} label={r.name} color={r.color} min={0} max={5} value={w[i]} onChange={turn(i)} words={["不算分", "最重要"]} show={`× ${w[i]}`} />
      ))}
      action={<BigButton onClick={train} blocked={playing} pulse={result === null && !playing} icon={<IconPlay />}>{playing ? "训练中" : "开始训练"}</BigButton>}
      numbers={<p>每块的大小 ＝ <b>这招的基础分</b> × <b>拖杆的格数</b>。三块叠起来就是总分。</p>}
      formula={(
        <p>
          {WALKS[shown].name}：{RULES.map((r, i) => (
            <span key={r.id}>{i > 0 && " ＋ "}<b style={{ color: r.color }}>{WALKS[shown].score[i]} × {w[i]}</b></span>
          ))} ＝ <b>{totals[shown]}</b> 分
        </p>
      )}
    >
      <div className="wt">
        {WALKS.map((x, k) => {
          const parts = partsOf(x, w);
          return (
            <div key={x.name} className={`wt-lane${result === k ? " is-won" : ""}${won && result !== k ? " is-lost" : ""}`}>
              <div className="wt-tower">
                <span className="wt-duck" style={{ bottom: `${(totals[k] / scale) * 74}%` }}><Duck duck={x.duck} act={result === k} /></span>
                <span className="wt-total" style={{ bottom: `${(totals[k] / scale) * 74}%` }}><b>{totals[k]}</b></span>
                {parts.map((p, i) => (
                  <i key={RULES[i].id} className="wt-block" style={{ height: `${(p / scale) * 74}%`, background: RULES[i].color, bottom: `${(parts.slice(0, i).reduce((a, b) => a + b, 0) / scale) * 74}%` }}>
                    {p > TOP * 0.045 && <em>{x.score[i]}×{w[i]}</em>}
                  </i>
                ))}
              </div>
              <strong>{x.name}</strong>
              <span className="wt-count"><b>{counts[k]}</b> 只</span>
            </div>
          );
        })}
        <div className="wt-herd" aria-hidden="true">
          {seats.map((k, d) => {
            const i = taken[k]++;
            return <i key={d} style={{ "--k": k, "--col": i % 10, "--row": Math.floor(i / 10) }} />;
          })}
        </div>
      </div>
    </LabFrame>
  );
}
