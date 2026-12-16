// 分数山. Speed along the ground, points upwards, the flag at the speed that was
// asked for. The duck can be dragged along the hill to feel it; the lever makes
// the hill thin or wide; the training lets 30 ducks look for the top.
import { useMemo, useRef, useState } from "react";
import { Duck } from "../../lesson/ui/Cards.jsx";
import { BigButton } from "../../lesson/ui/Bits.jsx";
import { IconPlay } from "../../lesson/ui/icons.jsx";
import { sfx } from "../../lesson/sfx.js";
import { LabFrame, Lever, at, curve, useGoals, usePlayer } from "../parts.jsx";
import { TARGET, WIDTHS, climbHill, hillOutcome, hillScore } from "../models.js";

const X = (v) => 5 + v * 9; // speed 0..10 -> percent of the picture
const Y = (p) => 12 + p * 0.66; // points 0..100 -> percent

const END = {
  there: { face: "success", title: "它们找到旗子了！", text: "往旗子走一点，分就多一点，一路跟着分数就爬上来了。" },
  lost: { face: "huh", title: "它们还站在原地", text: "山太瘦，站得远的地方一分都没有。往哪边走都一样，它们不知道该去哪。" },
  lazy: { face: "huh", title: "它们懒得动", text: "山太胖，离旗子很远也能拿高分。走路又累，那就不走了呗。" },
};

export default function Hill() {
  const [lever, setLever] = useState(3);
  const [speed, setSpeed] = useState(1);
  const [herd, setHerd] = useState(null); // speeds of the 30 ducks
  const [end, setEnd] = useState(null);
  const [goals, hit] = useGoals(3);
  const { playing, play, stop } = usePlayer();
  const box = useRef(null);
  const width = WIDTHS[lever - 1];
  const path = useMemo(() => curve((x) => Y(hillScore((x - 5) / 9, width))), [width]);
  const points = Math.round(hillScore(speed, width));

  const drag = (e) => {
    if (e.type === "pointerdown") e.currentTarget.setPointerCapture(e.pointerId);
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    if (playing) return;
    const r = box.current.getBoundingClientRect();
    setHerd(null); setEnd(null);
    setSpeed(Math.min(10, Math.max(0, Math.round((((e.clientX - r.left) / r.width) * 100 - 5) / 9 * 2) / 2)));
  };
  const change = (v) => { stop(); setLever(v); setHerd(null); setEnd(null); };
  const train = () => {
    sfx.go();
    setEnd(null);
    const history = climbHill(width, { seed: 1 + Math.floor(Math.random() * 50) });
    play(history.length, 48, (i) => { setHerd(history[i].xs); if (i % 4 === 0) sfx.spin(i / history.length); }, () => {
      const out = hillOutcome(history, width);
      setEnd(out);
      hit(["there", "lost", "lazy"].indexOf(out));
      if (out === "there") sfx.success(); else sfx.oops();
    });
  };

  const say = playing ? { face: "training", title: "30 只鸭子在找旗子……", text: "它们看不见旗子，只知道自己拿了几分。" }
    : end ? END[end]
      : { face: "think", title: "拖着鸭子走走看", text: "离旗子越近，站得越高，分就越多。再拖右边的拖杆，把山捏成你想要的样子。" };

  return (
    <LabFrame
      id="hill" say={say}
      goals={[["让鸭子们找到旗子", goals[0]], ["捏一座让它们迷路的山", goals[1]], ["捏一座让它们偷懒的山", goals[2]]]}
      controls={<Lever label="山有多胖" min={1} max={10} value={lever} onChange={change} color="#2f9e5f" words={["又瘦又尖", "又胖又平"]} />}
      action={<BigButton onClick={train} blocked={playing} pulse={!playing && !end} icon={<IconPlay />}>{playing ? "训练中" : "开始训练"}</BigButton>}
      numbers={<p>旗子在 <b>{TARGET}</b>，鸭子在 <b>{speed}</b>，差 <b>{Math.abs(TARGET - speed)}</b>，得 <b>{points}</b> 分。</p>}
      formula={<p>得分 ＝ 100 × e<sup>−（差 ÷ 胖瘦）²</sup> ＝ 100 × e<sup>−（{Math.abs(TARGET - speed)} ÷ {width}）²</sup> ≈ <b>{points}</b></p>}
    >
      <div className="plot" ref={box} onPointerDown={drag} onPointerMove={drag}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path className="hill-body" d={`${path}L100 100L0 100Z`} />
          <path className="hill-line" d={path} />
          <line className="plot-ground" x1="0" x2="100" y1={100 - Y(0)} y2={100 - Y(0)} />
        </svg>
        {Array.from({ length: 11 }, (_, v) => <span key={v} className="plot-tick" style={at(X(v), 6)}>{v}</span>)}
        <span className="plot-name" style={{ right: 12, bottom: 4 }}>走得多快 →</span>
        <span className="hill-flag" style={at(X(TARGET), Y(hillScore(TARGET, width)))}><i />要求的速度</span>
        {herd ? herd.map((x, i) => (
          <i key={i} className="hill-dot" style={at(X(x), Y(hillScore(x, width)))} />
        )) : (
          <>
            <i className="hill-drop" style={{ ...at(X(speed), Y(0)), height: `${points * 0.66}%` }} />
            <span className="plot-duck is-grab" style={at(X(speed), Y(hillScore(speed, width)))}><Duck duck="s1" /><em>{points} 分</em></span>
          </>
        )}
      </div>
    </LabFrame>
  );
}
