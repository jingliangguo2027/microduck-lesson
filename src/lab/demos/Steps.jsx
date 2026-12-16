// 蒙眼爬山. The duck cannot see the mountain, it only feels the slope under its
// feet: its plank tilts. The lever: how far it steps for a given slope. Two
// tops: the small one is a trap. Fog hides the mountain until it is asked for.
import { useMemo, useRef, useState } from "react";
import { Duck } from "../../lesson/ui/Cards.jsx";
import { BigButton } from "../../lesson/ui/Bits.jsx";
import { IconArrowRight, IconFast } from "../../lesson/ui/icons.jsx";
import { sfx } from "../../lesson/sfx.js";
import { LabFrame, Lever, at, curve, useGoals, usePlayer } from "../parts.jsx";
import { STRIDES, climbOutcome, climbSteps, height, slope, stepFrom } from "../models.js";

const STEPS = 40;
const Y = (x) => 10 + height(x) * 0.68;
const END = {
  top: { face: "champion", title: "站上最高的山顶了！", text: "脚下平了，它就知道到顶了。换个起点，还能上来吗？" },
  small: { face: "huh", title: "它在小山上停住了", text: "脚下是平的，它以为到顶了。要么换个起点，要么……还记得好奇心吗？" },
  jumping: { face: "huh", title: "步子太大，跳来跳去", text: "一步就跨过了山顶，回头又跨过去了。山顶就在中间，可它停不下来。" },
  slow: { face: "huh", title: "40 步走完了，还在半路", text: "步子太小，走得太慢啦。" },
};

export default function Steps() {
  const [lever, setLever] = useState(3);
  const [x, setX] = useState(12);
  const [trail, setTrail] = useState([]);
  const [end, setEnd] = useState(null);
  const [fog, setFog] = useState(true);
  const [goals, hit] = useGoals(3);
  const { playing, play, stop } = usePlayer();
  const box = useRef(null);
  const path = useMemo(() => curve(Y, 220), []);
  const s = slope(x);
  const next = stepFrom(x, lever);

  const place = (e) => {
    if (e.type === "pointerdown") e.currentTarget.setPointerCapture(e.pointerId);
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    stop();
    const r = box.current.getBoundingClientRect();
    setX(Math.min(98, Math.max(2, ((e.clientX - r.left) / r.width) * 100)));
    setTrail([]); setEnd(null);
  };
  const one = () => { sfx.tap(); setEnd(null); setTrail((t) => [...t, x].slice(-STEPS)); setX(next); };
  const all = () => {
    sfx.go();
    setEnd(null);
    const p = climbSteps(x, lever, STEPS);
    play(p.length, 90, (i) => { setX(p[i]); setTrail(p.slice(0, i)); if (i % 2) sfx.tick(); }, () => {
      const out = climbOutcome(p);
      setEnd(out);
      const g = ["top", "jumping", "small"].indexOf(out);
      if (g >= 0) hit(g);
      if (out === "top") sfx.success(); else sfx.oops();
    });
  };
  const change = (v) => { stop(); setLever(v); setEnd(null); };

  const dir = Math.abs(s) < 0.05 ? "脚下是平的" : s > 0 ? "右边高一点" : "左边高一点";
  const say = playing ? { face: "training", title: "一步一步往高处走……", text: "坡越陡，它迈得越大；坡平了，它就慢下来。" }
    : end ? END[end]
      : { face: "think", title: `它感觉到：${dir}`, text: "大雾天，鸭子看不见山，只能往脚下高的那边走。拖动它可以换起点。" };

  return (
    <LabFrame
      id="steps" say={say}
      goals={[["站上最高的山顶", goals[0]], ["让它跳来跳去停不住", goals[1]], ["让它困在小山上", goals[2]]]}
      controls={(
        <>
          <Lever label="步子多大" min={1} max={10} value={lever} onChange={change} color="#5b3fc0" words={["小碎步", "大跨步"]} />
          <button type="button" className={`lab-toggle${fog ? "" : " is-on"}`} aria-pressed={!fog} onClick={() => { sfx.flip(); setFog(!fog); }}>{fog ? "吹开大雾看看" : "再起大雾"}</button>
        </>
      )}
      action={(
        <>
          <button type="button" className="lab-second" onClick={one} disabled={playing}><IconArrowRight size={20} />走一步</button>
          <BigButton onClick={all} blocked={playing} pulse={!playing && !end} icon={<IconFast />}>一直走</BigButton>
        </>
      )}
      numbers={<p>脚下的坡度是 <b>{s.toFixed(1)}</b>，下一步走 <b>{Math.abs(next - x).toFixed(1)}</b> 格，{next >= x ? "向右" : "向左"}。</p>}
      formula={<p>新位置 ＝ 现在的位置 ＋ 步子 × 坡度 ＝ {x.toFixed(1)} ＋ {STRIDES[lever - 1]} × {s.toFixed(2)} ＝ <b>{next.toFixed(1)}</b></p>}
    >
      <div className={`plot steps${fog ? " is-fog" : ""}`} ref={box} style={{ "--x": `${x}%`, "--y": `${100 - Y(x)}%` }} onPointerDown={place} onPointerMove={place}>
        <div className="steps-land">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path className="mount-body" d={`${path}L100 100L0 100Z`} />
            <path className="mount-line" d={path} />
          </svg>
        </div>
        {trail.map((t, i) => <i key={i} className="steps-print" style={{ ...at(t, Y(t)), opacity: 0.25 + 0.75 * ((i + 1) / trail.length) }} />)}
        <Plank x={x} box={box} />
        <span className={`plot-duck is-grab${playing ? " is-step" : ""}`} style={at(x, Y(x))}><Duck duck="s2" /><em className="steps-eye" /></span>
      </div>
    </LabFrame>
  );
}

// The plank under its feet lies along the mountain as it is drawn.
function Plank({ x, box }) {
  const r = box.current?.getBoundingClientRect();
  const ratio = r ? r.height / r.width : 0.55;
  const angle = -Math.atan(slope(x) * 0.68 * ratio) * (180 / Math.PI);
  return <i className="steps-plank" style={{ ...at(x, Y(x)), transform: `translate(-50%, 50%) rotate(${angle}deg)` }} />;
}
