// 亲手当大脑. The real robot simulation; four levers are the two hips and the
// two knees. A safety rope keeps it upright: without it nobody stays up for
// more than a second or two, which is the point of the third goal. At the end
// the trained duck takes over and the same four levers move by themselves.
import { useCallback, useEffect, useRef, useState } from "react";
import { BigButton } from "../../lesson/ui/Bits.jsx";
import { IconHand, IconPlay, IconReset } from "../../lesson/ui/icons.jsx";
import { sfx } from "../../lesson/sfx.js";
import { gameApi, useGame } from "../../store.js";
import { LabFrame, Lever, useGoals } from "../parts.jsx";
import { REST_HEIGHT, SimStage, WALKER, feetX, handBrain, holdRope, leversFrom, poseFrom, tiltDeg } from "../sim.jsx";

const ZERO = { hipL: 0, kneeL: 0, hipR: 0, kneeR: 0 };
const DEG = Math.PI / 180;
const FOLLOW = 0.14; // the joint glides to the lever, it does not jump (per 1/50 s)
// cm forwards for the second goal. It can be done by hand: bend a knee, that
// thigh forwards and the other one back, straighten, change legs. One second
// for each of these four poses makes 15 cm in 12 s (measured 2026-12-16).
const FAR = 8;
const RANGE = { hip: [-45, 45], knee: [0, 60] }; // degrees

export default function Hand() {
  const [lever, setLever] = useState(ZERO); // degrees
  const [rope, setRope] = useState(true);
  const [self, setSelf] = useState(false); // the trained duck is in charge
  const [live, setLive] = useState({ cm: 0, down: false, secs: 0 });
  const [on, setOn] = useState(false); // the duck is there
  const [record, setRecord] = useState(0); // seconds without the rope
  const [goals, hit] = useGoals(4);
  const fallen = useGame((s) => s.lessonFallen);
  const want = useRef(ZERO);
  const now = useRef({ ...ZERO });
  const ropeOn = useRef(true);
  const loose = useRef(null); // sim time when the rope came off
  const start = useRef(-0.6); // where the feet were
  const walker = useRef(null);
  const brain = useRef(null);

  const set = (key) => (v) => { want.current = { ...want.current, [key]: v }; setLever(want.current); };
  const zero = useCallback(() => { want.current = ZERO; now.current = { ...ZERO }; setLever(ZERO); }, []);

  const ready = () => {
    const { sessions } = window.rl;
    walker.current = sessions.walk;
    brain.current = handBrain(() => {
      const n = now.current;
      for (const k of Object.keys(n)) n[k] += FOLLOW * (want.current[k] * DEG - n[k]);
      holdRope(ropeOn.current);
      return poseFrom(n);
    }, () => { start.current = feetX(); });
    sessions.walk = brain.current;
    window.rl.resetSim({ quick: true });
    setOn(true);
  };

  // Ten times a second: how far, how low, how long.
  useEffect(() => {
    const id = setInterval(() => {
      const d = window.rl?.data;
      if (!d || !brain.current) return;
      const tilt = tiltDeg();
      const cm = d.time > 0.1 ? Math.round((feetX() - start.current) * 100) : 0;
      const down = tilt > 60;
      if (window.rl.sessions.walk === brain.current) {
        if (!down && d.time > 0.5 && d.qpos[2] < REST_HEIGHT - 0.02) hit(0);
        if (!down && ropeOn.current && cm >= FAR) hit(1);
        if (!ropeOn.current) {
          if (loose.current === null) loose.current = d.time;
          const secs = d.time - loose.current;
          if (down && secs > 0.2 && loose.current >= 0) { setRecord((r) => Math.max(r, secs)); hit(2); loose.current = -1; }
          setLive({ cm, down, secs: loose.current >= 0 ? secs : null });
          return;
        }
      } else {
        const l = leversFrom(Array.from(d.ctrl));
        setLever(Object.fromEntries(Object.entries(l).map(([k, v]) => {
          const [lo, hi] = RANGE[k.slice(0, -1)];
          return [k, Math.round(Math.max(lo, Math.min(hi, v / DEG)))];
        })));
      }
      setLive({ cm, down, secs: null });
    }, 90);
    return () => clearInterval(id);
  }, [hit]);

  const restart = () => {
    sfx.undo();
    zero();
    loose.current = null; ropeOn.current = true; setRope(true);
    window.rl.resetSim({ quick: true });
  };
  const cut = () => {
    if (!rope) { restart(); return; }
    sfx.flip();
    loose.current = null; ropeOn.current = false; setRope(false);
  };
  const handOver = () => {
    sfx.go();
    const next = !self;
    setSelf(next);
    zero();
    ropeOn.current = !next; setRope(!next); loose.current = null;
    holdRope(false);
    window.rl.sessions.walk = next ? walker.current : brain.current;
    window.rl.resetSim({ quick: true });
    if (next) { hit(3); gameApi.setMove("fwd", true); } else gameApi.setMove("fwd", false);
  };

  const say = !on ? { face: "loading", title: "正在叫醒小鸭子……", text: "这是真的机器人仿真，第一次打开要等几秒。" }
    : self ? { face: "success", title: "现在是它自己在拖", text: "它一秒钟要调 50 次，没有安全绳也不摔。这么快，人手根本来不及，所以要让它自己学。" }
    : fallen || live.down ? { face: "fall", title: record ? `没有绳子，站了 ${record.toFixed(1)} 秒` : "它摔倒了", text: "别灰心，谁来都会摔。按“重来”，或者看看它自己是怎么做的。" }
      : !rope ? { face: "try", title: "绳子松开了！", text: "快用拖杆帮它站稳！" }
        : goals[1] ? { face: "aha", title: "它往前挪步了！", text: "只挪这么一点就这么费劲。敢不敢松开安全绳？" }
          : live.cm <= -5 ? { face: "huh", title: "咦，它倒着溜走了", text: "光甩大腿不行。脚要先离地：先弯膝盖，再把大腿往前伸。" }
            : goals[0] ? { face: "try", title: "现在让它往前挪", text: "弯左膝盖，左大腿往前伸，再伸直。右腿往后蹬。然后换一条腿。" }
              : { face: "try", title: "你就是它的大脑", text: "动动四根拖杆，看看各管哪里。先试着让它蹲下去。" };

  const L = (key, label) => (
    <Lever
      key={key} label={label} min={RANGE[key.slice(0, -1)][0]} max={RANGE[key.slice(0, -1)][1]} step={1} value={lever[key]} onChange={set(key)} disabled={self || !on} live={self}
      color={key.endsWith("L") ? "#2f7fe0" : "#eda100"} words={key.startsWith("hip") ? ["向后", "向前"] : ["伸直", "弯曲"]}
      show={`${Math.abs(lever[key])}°`}
    />
  );

  return (
    <LabFrame
      id="hand" dark say={say}
      goals={[["让它蹲一蹲", goals[0]], [`往前挪 ${FAR} 厘米`, goals[1]], ["松开绳子，看能站几秒", goals[2]], ["看它自己来", goals[3]]]}
      controls={<><div className="hand-legs"><div><h2>左腿</h2>{L("hipL", "大腿")}{L("kneeL", "膝盖")}</div><div><h2>右腿</h2>{L("hipR", "大腿")}{L("kneeR", "膝盖")}</div></div></>}
      action={(
        <>
          <div className="lab-pair">
            <button type="button" className="lab-second" onClick={restart} disabled={self || !on}><IconReset size={20} />重来</button>
            <button type="button" className={`lab-second${rope ? "" : " is-on"}`} onClick={cut} disabled={self || !on}>{rope ? "松开绳子" : "系上绳子"}</button>
          </div>
          <BigButton onClick={handOver} blocked={!on} pulse={goals[2] && !goals[3]} icon={self ? <IconHand /> : <IconPlay />}>{self ? "换我来" : "看它自己来"}</BigButton>
        </>
      )}
      numbers={<p>四个关节转了 <b>{lever.hipL}°、{lever.kneeL}°、{lever.hipR}°、{lever.kneeR}°</b>。真的小鸭子一共有 14 个关节。</p>}
      formula={<p>大脑 ＝ 看到的 61 个数 → 14 个关节的角度，每秒算 <b>50</b> 次。</p>}
    >
      <SimStage policy={WALKER} side onReady={ready}>
        <div className="sim-chips">
          <span className={`sim-chip${rope ? " is-rope" : ""}`}>{self ? "训练好的大脑" : rope ? "安全绳：系着" : "安全绳：松开了"}</span>
          <span className="sim-chip">往{live.cm < 0 ? "后" : "前"}挪了 <b>{Math.abs(live.cm)}</b> 厘米</span>
          {live.secs !== null && <span className="sim-chip is-hot"><b>{live.secs.toFixed(1)}</b> 秒</span>}
        </div>
      </SimStage>
    </LabFrame>
  );
}
