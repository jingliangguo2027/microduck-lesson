// 两个旋钮的大脑. A duck that falls over unless it pushes back, and a brain with
// two knobs. Every try paints one spot on the map of all settings: the student
// hunts for the bright part, then the duck does the same by itself.
import { useCallback, useEffect, useRef, useState } from "react";
import { Duck } from "../../lesson/ui/Cards.jsx";
import { BigButton } from "../../lesson/ui/Bits.jsx";
import { IconPlay } from "../../lesson/ui/icons.jsx";
import { sfx } from "../../lesson/sfx.js";
import { LabFrame, Lever, useGoals, usePlayer } from "../parts.jsx";
import { KNOB, balance, knobScore, selfTune } from "../models.js";

const GOOD = 80;
// Dark blue to bright yellow, one step per ten points (lighter = better).
const shade = (s) => `hsl(${230 - s * 1.85} ${62 + s * 0.3}% ${26 + s * 0.4}%)`;

export default function Knobs() {
  const [a, setA] = useState(1);
  const [b, setB] = useState(1);
  const [lean, setLean] = useState(0.1);
  const [spots, setSpots] = useState([]); // { a, b, score, auto }
  const [last, setLast] = useState(null); // { secs, score }
  const [auto, setAuto] = useState(null); // null | "run" | "done"
  const [goals, hit] = useGoals(3);
  const { playing, play, stop } = usePlayer();
  const raf = useRef(0);
  const [acting, setActing] = useState(false);
  const halt = useCallback(() => { cancelAnimationFrame(raf.current); clearTimeout(raf.current); setActing(false); }, []);
  useEffect(() => halt, [halt]);

  // Shows one try in real time.
  const act = useCallback((ka, kb, done) => {
    halt();
    setActing(true);
    const path = balance(ka, kb, 1 + Math.floor(Math.random() * 6));
    const t0 = performance.now();
    const tick = () => {
      const i = Math.floor((performance.now() - t0) / 1000 / KNOB.dt);
      if (i >= path.length) {
        const fell = path.length * KNOB.dt < KNOB.secs - 0.1;
        setLean(fell ? Math.sign(path[path.length - 1]) * 1.45 : path[path.length - 1]);
        if (fell) sfx.thud();
        setActing(false);
        done(path.length * KNOB.dt, fell);
        return;
      }
      setLean(path[i]);
      raf.current = requestAnimationFrame(tick);
    };
    tick();
  }, [halt]);

  const busy = acting || playing;
  const turn = (set) => (v) => { halt(); stop(); set(v); setLast(null); setLean(0.1); if (auto === "done") setAuto(null); };
  const tryIt = () => {
    sfx.go();
    setLast(null);
    act(a, b, (secs, fell) => {
      const score = knobScore(a, b);
      setSpots((s) => [...s, { a, b, score }]);
      setLast({ secs, fell, score });
      hit(0);
      if (!fell && score >= GOOD) { hit(1); sfx.success(); }
    });
  };
  const learn = () => {
    sfx.go();
    setAuto("run"); setLast(null);
    const history = selfTune([a, b], { rounds: 10, seed: 1 + Math.floor(Math.random() * 90) });
    const flat = history.flatMap((h) => [...h.tries.map((t) => ({ t })), { to: h.to }]);
    play(flat.length, 85, (i) => {
      const f = flat[i];
      if (f.t) { setSpots((s) => [...s, { ...f.t, auto: true }]); sfx.spin(f.t.score / 100); }
      else { setA(Math.round(f.to[0] * 10) / 10); setB(Math.round(f.to[1] * 10) / 10); sfx.learn(); }
    }, () => {
      const [ka, kb] = history[history.length - 1].to;
      setAuto("done");
      hit(2);
      act(ka, kb, (secs, fell) => setLast({ secs, fell, score: knobScore(ka, kb) }));
    });
  };

  const say = auto === "run" ? { face: "training", title: "它在自己拧旋钮……", text: "在旁边乱试 8 次，挪到最亮的那几个点中间，再试 8 次。这就是训练。" }
    : acting ? { face: "try", title: auto ? "看看它自己学会的" : "站稳啦……", text: "一直有风在吹它。" }
      : auto === "done" ? { face: "success", title: "没人告诉它答案，它自己找到了", text: "它只是不停地试，把分高的留下来。真的小鸭子也是这样学的，只是旋钮多得多。" }
        : last ? (last.fell
          ? { face: "huh", title: `站了 ${last.secs.toFixed(0)} 秒，摔倒了`, text: a > 6 || b > 8 ? "推得太猛，自己把自己晃倒了。地图上这里有点暗，往亮的地方找。" : "往回推的力气不够。地图上这里有点暗，往亮的地方找。" }
          : last.score >= GOOD ? { face: "success", title: "稳稳站住了 8 秒！", text: "你找到了亮的地方。按“让它自己学”，看看它会不会找到同一个地方。" }
            : { face: "aha", title: "没摔倒，但晃得厉害", text: "已经很亮了，附近可能还有更亮的。" })
          : { face: "think", title: "拧好旋钮，让它站站看", text: "一个旋钮管“歪了多少”，一个管“歪得多快”。每试一次，地图上就亮起一个点。" };

  return (
    <LabFrame
      id="knobs" say={say}
      goals={[["自己拧一拧，试一次", goals[0]], [`站稳 8 秒，不乱晃`, goals[1]], ["让它自己学会", goals[2]]]}
      controls={(
        <>
          <Lever label="歪了，往回推多大力" value={a} step={auto ? 0.1 : 1} onChange={turn(setA)} disabled={auto === "run"} live={auto === "run"} color="#2f7fe0" words={["不推", "使劲推"]} show={a} />
          <Lever label="歪得快，刹车多大力" value={b} step={auto ? 0.1 : 1} onChange={turn(setB)} disabled={auto === "run"} live={auto === "run"} color="#e0559b" words={["不刹", "使劲刹"]} show={b} />
        </>
      )}
      action={(
        <>
          <button type="button" className="lab-second" onClick={tryIt} disabled={busy}>试一试</button>
          <BigButton onClick={learn} blocked={busy} pulse={goals[0] && !goals[2] && !busy} icon={<IconPlay />}>让它自己学</BigButton>
        </>
      )}
      numbers={<p>它现在歪了 <b>{Math.round(lean * 57)}</b> 度。这组旋钮的成绩：<b>{last ? Math.round(last.score) : "？"}</b> 分。</p>}
      formula={<p>往回推的力气 ＝ <b style={{ color: "#2f7fe0" }}>{a}</b> × 歪了多少 ＋ <b style={{ color: "#e0559b" }}>{b}</b> × 歪得多快</p>}
    >
      <div className="knobs">
        <div className="knobs-scene">
          <span className="knobs-duck" style={{ transform: `rotate(${lean}rad)` }}><Duck duck="s3" /></span>
          <i className="knobs-floor" />
        </div>
        <div className="knobs-map">
          <p>所有旋钮的地图 · 越亮越稳</p>
          <div className="knobs-field">
            {spots.map((s, i) => <i key={i} className={s.auto ? "is-auto" : ""} style={{ left: `${(s.a / KNOB.max) * 100}%`, bottom: `${(s.b / KNOB.max) * 100}%`, background: shade(s.score) }} />)}
            <b className="knobs-here" style={{ left: `${(a / KNOB.max) * 100}%`, bottom: `${(b / KNOB.max) * 100}%` }} />
          </div>
          <span className="knobs-x" style={{ color: "#2f7fe0" }}>往回推 →</span>
          <span className="knobs-y" style={{ color: "#c43c80" }}>刹车 ↑</span>
        </div>
      </div>
    </LabFrame>
  );
}
