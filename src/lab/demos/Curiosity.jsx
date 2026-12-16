// 好奇心. A hundred tries, one square each: the colour says which move was made,
// a star that the move was new. The lever: how many of ten tries go to a move
// picked blindly. Every run leaves a dot in the chart; after four settings the
// average of 400 ducks shows up behind them.
import { useMemo, useRef, useState } from "react";
import { Duck } from "../../lesson/ui/Cards.jsx";
import { BigButton } from "../../lesson/ui/Bits.jsx";
import { IconPlay } from "../../lesson/ui/icons.jsx";
import { sfx } from "../../lesson/sfx.js";
import { LabFrame, Lever, useGoals, usePlayer } from "../parts.jsx";
import { DOORS, TRIES, explore, exploreAverage } from "../models.js";

const BEST = 900; // the chart's top: every try the best move
const CLUES = 4; // settings to try before the averages show

export default function Curiosity() {
  const [c, setC] = useState(0);
  const [log, setLog] = useState([]);
  const [runs, setRuns] = useState([]); // { c, total }
  const [goals, hit] = useGoals(3);
  const { playing, play, stop } = usePlayer();
  const seed = useRef(Math.floor(Math.random() * 1000));
  const average = useMemo(() => Array.from({ length: 11 }, (_, k) => exploreAverage(k)), []);
  const tried = new Set(runs.map((r) => r.c)).size;
  const last = log[log.length - 1];
  const over = log.length === TRIES;

  const go = () => {
    sfx.go();
    const full = explore(c, seed.current++);
    setLog([]);
    play(TRIES, 34, (i) => {
      setLog(full.slice(0, i + 1));
      if (full[i].found) sfx.ding(full[i].k); else if (i % 4 === 0) sfx.spin(i / TRIES);
    }, () => {
      const total = full[TRIES - 1].total;
      setRuns((r) => [...r, { c, total }]);
      if (c === 0) hit(0);
      if (c === 10) hit(1);
      if (total >= 700) hit(2);
      if (total >= 700) sfx.success(); else sfx.reveal();
    });
  };
  const change = (v) => { stop(); setC(v); setLog([]); };

  const foundBest = log.some((t) => t.k === DOORS.length - 1);
  const say = playing ? { face: "training", title: "它在试……", text: "带星星的格子，是它第一次发现这一招。" }
    : !over ? { face: "think", title: "它现在只会站着，一次 3 分", text: "好奇心越大，越常丢下会的招去乱试一招。一共 100 次，你想让它多好奇？" }
      : c === 0 ? { face: "huh", title: `${last.total} 分：它站了一整天`, text: "没有好奇心，就永远不知道还有更好的招。" }
        : c === 10 ? { face: "huh", title: `${last.total} 分：每次都在乱试`, text: "好招早就见过了，可它没心思用，又去试别的了。" }
          : !foundBest ? { face: "huh", title: `${last.total} 分：这次运气不好`, text: "最好的那招还没被它碰上。再来一次，或者让它更好奇一点。" }
            : last.total >= 700 ? { face: "success", title: `${last.total} 分！`, text: "早早发现好招，剩下的时间大多在用它。再来一次，结果会一样吗？" }
              : { face: "aha", title: `${last.total} 分：它发现了好招`, text: "可是发现得晚，或者老是分心。想想怎么能更高？" };

  return (
    <LabFrame
      id="curiosity" say={say}
      goals={[["试试一点都不好奇", goals[0]], ["试试最最好奇", goals[1]], ["拿到 700 分", goals[2]]]}
      controls={<Lever label="好奇心" min={0} max={10} value={c} onChange={change} color="#eda100" words={["只用会的招", "每次都乱试"]} show={`10 次里 ${c} 次`} />}
      action={<BigButton onClick={go} blocked={playing} pulse={!playing && !over} icon={<IconPlay />}>{over && !playing ? "再来 100 次" : "试 100 次"}</BigButton>}
      numbers={<p>这 100 次里，乱试了 <b>{log.filter((t) => t.curious).length}</b> 次，用“好好走路”<b>{log.filter((t) => t.k === 4).length}</b> 次，一共 <b>{last?.total ?? 0}</b> 分。</p>}
      formula={<p>每次乱试的概率 ＝ {c} ÷ 10 ＝ <b>{c * 10}%</b>；总分 ＝ {DOORS.map((d, k) => `${d.pay}×${log.filter((t) => t.k === k).length}`).join(" ＋ ")} ＝ <b>{last?.total ?? 0}</b></p>}
    >
      <div className="cur">
        <div className="cur-left">
          <ul className="cur-doors">
            {DOORS.map((d, k) => {
              const known = k === 0 || log.some((t) => t.k === k) || runs.length > 0;
              return (
                <li key={d.name} className={`${last?.k === k && playing ? "is-on" : ""}${known ? "" : " is-dark"}`} style={{ "--c": d.color }}>
                  <span>{known ? <Duck duck={d.duck} /> : <b>?</b>}</span>
                  <strong>{known ? d.name : "没试过"}</strong>
                  <em>{known ? `${d.pay} 分` : "几分？"}</em>
                </li>
              );
            })}
          </ul>
          <div className="cur-grid" aria-hidden="true">
            {Array.from({ length: TRIES }, (_, i) => {
              const t = log[i];
              return <i key={i} className={t ? "is-on" : ""} style={t ? { background: DOORS[t.k].color } : undefined}>{t?.found ? "★" : ""}</i>;
            })}
          </div>
        </div>
        <div className="cur-chart">
          <p>每次的总分</p>
          <div className="cur-plot">
            {average.map((a, k) => (
              <span key={k} className={`cur-col${k === c ? " is-now" : ""}`}>
                {tried >= CLUES && <i className="cur-avg" style={{ height: `${(a / BEST) * 100}%` }} />}
                {runs.filter((r) => r.c === k).map((r, i) => <i key={i} className="cur-dot" style={{ bottom: `${(r.total / BEST) * 100}%` }} />)}
                <em>{k}</em>
              </span>
            ))}
          </div>
          <p className="cur-foot">{tried >= CLUES ? "灰柱子：400 只鸭子的平均" : `再试 ${CLUES - tried} 种好奇心，揭晓大家的平均分`}</p>
        </div>
      </div>
    </LabFrame>
  );
}
