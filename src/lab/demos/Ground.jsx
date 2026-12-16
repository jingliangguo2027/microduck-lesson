// 换个地面还行吗. The trained duck walks for five seconds on the ground and
// with the shove that were chosen; what happens is stamped on a map. It was
// trained on one kind of ground only (grip 0.7 to 1.3, pushes up to 0.3 m/s):
// the map shows how far that carries. Nothing here is looked up: every stamp is
// a run of the simulation. "测完剩下的" runs the rest as fast as it can.
import { useCallback, useEffect, useRef, useState } from "react";
import { BigButton } from "../../lesson/ui/Bits.jsx";
import { IconCheck, IconCross, IconFast, IconPlay } from "../../lesson/ui/icons.jsx";
import { sfx } from "../../lesson/sfx.js";
import { gameApi } from "../../store.js";
import { LabFrame, Lever, useGoals } from "../parts.jsx";
import { DEFAULT_POSE, SimStage, WALKER, tiltDeg } from "../sim.jsx";

const GRIP = [0.05, 0.1, 0.15, 0.2, 0.3, 0.5, 1, 2];
const GROUND = ["冰面", "湿瓷砖", "瓷砖", "光地板", "木地板", "水泥地", "橡胶垫", "砂纸"];
const HOME = 6; // the column it was trained on
const PUSH = [0, 0.3, 0.6, 0.9]; // m/s sideways
const SHOVE = ["不推", "轻轻推", "用力推", "狠狠推"];
const SECS = 5;
const PUSH_AT = 2.5;
const FAR = 0.15; // m: less than this is standing still
const VEL = 0.25;

function setGrip(f) {
  const { model } = window.rl;
  // MuJoCo uses the bigger of the two surfaces: floor and robot change together.
  for (let i = 0; i < model.ngeom; i++) model.geom_friction[3 * i] = f;
}

export default function Ground() {
  const [g, setG] = useState(HOME);
  const [p, setP] = useState(0);
  const [map, setMap] = useState({}); // "g-p" -> "walk" | "stuck" | "fall"
  const [last, setLast] = useState(null);
  const [busy, setBusy] = useState(null); // null | "run" | "fast"
  const [on, setOn] = useState(false); // the duck is there
  const [goals, hit] = useGoals(3);
  const live = useRef(true);
  useEffect(() => () => { live.current = false; }, []);

  const stamp = useCallback((gi, pi, out) => {
    setMap((m) => ({ ...m, [`${gi}-${pi}`]: out }));
    if (gi === HOME && pi === 0 && out === "walk") hit(0);
    if (out === "fall") hit(1);
  }, [hit]);
  const judge = (x0) => (tiltDeg() > 60 ? "fall" : window.rl.data.qpos[0] - x0 < FAR ? "stuck" : "walk");

  // One run, in real time, the duck driven like with the arrow keys.
  const run = () => {
    sfx.go();
    setBusy("run"); setLast(null);
    setGrip(GRIP[g]);
    gameApi.stopMoves();
    window.rl.resetSim({ quick: true });
    let pushed = false;
    const x0 = window.rl.data.qpos[0];
    const id = setInterval(() => {
      if (!live.current) { clearInterval(id); return; }
      const { data } = window.rl;
      if (data.time === 0) return; // still appearing
      if (data.time > 0.4) gameApi.setMove("fwd", true);
      if (!pushed && data.time > PUSH_AT && PUSH[p]) { pushed = true; window.rl.debugPush(0, PUSH[p], 0); sfx.land(); }
      const fell = tiltDeg() > 60;
      if (!fell && data.time < SECS) return;
      clearInterval(id);
      gameApi.setMove("fwd", false);
      const out = judge(x0);
      stamp(g, p, out); setLast(out); setBusy(null);
      if (out === "walk") sfx.success(); else if (out === "fall") sfx.thud(); else sfx.oops();
    }, 40);
  };

  // The same without waiting: this page steps the simulation itself.
  const rest = async () => {
    sfx.go();
    setBusy("fast"); setLast(null);
    gameApi.stopMoves();
    gameApi.setLessonPaused(true);
    const { rl } = window;
    const s = rl.sessions.walk;
    for (let pi = 0; pi < PUSH.length; pi++) for (let gi = 0; gi < GRIP.length; gi++) {
      if (map[`${gi}-${pi}`]) continue;
      setGrip(GRIP[gi]);
      rl.resetSim({ ceremony: false });
      const x0 = rl.data.qpos[0];
      for (let t = 0; t < SECS * 50 && tiltDeg() <= 60; t++) {
        const obs = rl.buildObs().slice();
        obs[48] = t > 20 ? VEL : 0; obs[49] = 0; obs[50] = 0;
        const out = await s.run({ [s.inputNames[0]]: new rl.ort.Tensor("float32", obs, [1, 61]) });
        if (!live.current) return;
        const act = out[s.outputNames[0]].data;
        rl.lastAction.set(act);
        for (let j = 0; j < 14; j++) rl.data.ctrl[j] = DEFAULT_POSE[j] + act[j];
        if (t === PUSH_AT * 50) rl.debugPush(0, PUSH[pi], 0);
        for (let k = 0; k < 4; k++) rl.mujoco.mj_step(rl.model, rl.data);
        if (t % 25 === 0) await new Promise((r) => setTimeout(r));
      }
      stamp(gi, pi, judge(x0));
      sfx.tick();
      await new Promise((r) => setTimeout(r, 30));
    }
    setGrip(GRIP[g]);
    rl.resetSim({ quick: true });
    gameApi.setLessonPaused(false);
    setBusy(null);
    hit(2);
    sfx.success();
  };

  const cells = Object.keys(map).length;
  const total = GRIP.length * PUSH.length;
  const ok = Object.values(map).filter((m) => m === "walk").length;
  const say = !on ? { face: "loading", title: "正在叫醒小鸭子……", text: "这是真的机器人仿真，第一次打开要等几秒。" }
    : busy === "fast" ? { face: "training", title: "快进中……", text: "每一格都真的走了 5 秒，只是放得很快。" }
      : busy ? { face: "try", title: `${GROUND[g]}，${SHOVE[p]}`, text: "看它能不能走满 5 秒。" }
        : cells === total ? { face: "success", title: `它的本领地图：${total} 格里走通了 ${ok} 格`, text: "练过的地方旁边，它大多也能应付；离得太远就不行了。想让它什么地面都会走，训练时就要什么地面都练。" }
          : last === "walk" ? { face: "success", title: "走过去了！", text: g !== HOME ? "这种地面它从来没练过，也走过去了！再离谱一点呢？"
            : p > 1 ? "地面它练过，可从来没被推得这么重，居然也扛住了！" : "这是它练过的情况，当然没问题。换一种没练过的试试。" }
            : last === "fall" ? { face: "fall", title: "摔倒了", text: "这里离它练过的地方太远了。在地图上找一找，从哪一格开始不行的？" }
              : last === "stuck" ? { face: "huh", title: "没摔，可也没走出去", text: "脚下一直打滑，原地忙活。" }
                : { face: "think", title: "它只在橡胶垫上练过", text: "换一种地面，再推它一把。先猜猜它行不行，再按“走走看”。" };

  return (
    <LabFrame
      id="ground" dark say={say}
      goals={[["在它练过的地面上走一次", goals[0]], ["找到一种会让它摔倒的情况", goals[1]], ["把整张地图涂满", goals[2] || cells === total]]}
      controls={(
        <>
          <Lever label="地面" min={0} max={7} value={g} onChange={(v) => { setG(v); setLast(null); }} disabled={!!busy || !on} color="#2f7fe0" words={["很滑", "很涩"]} show={GROUND[g]} />
          <Lever label="推它一把" min={0} max={3} value={p} onChange={(v) => { setP(v); setLast(null); }} disabled={!!busy || !on} color="#c8463c" words={["不推", "狠狠推"]} show={SHOVE[p]} />
        </>
      )}
      action={(
        <>
          <button type="button" className="lab-second" onClick={rest} disabled={!!busy || !on || cells < 3 || cells === total}><IconFast size={20} />{cells < 3 ? `再试 ${3 - cells} 格，就能快进` : "测完剩下的"}</button>
          <BigButton onClick={run} blocked={!!busy || !on} pulse={on && !busy && !cells} icon={<IconPlay />}>走走看</BigButton>
        </>
      )}
      numbers={<p>粗糙程度：现在 <b>{GRIP[g]}</b>，训练时练过 <b>0.7 到 1.3</b>。推的速度：现在每秒 <b>{PUSH[p] * 100}</b> 厘米，训练时最多 <b>30</b> 厘米。</p>}
      formula={<p>成功率 ＝ 走通的格子 ÷ 试过的格子 ＝ {ok} ÷ {cells || "？"}{cells ? <> ＝ <b>{Math.round((ok / cells) * 100)}%</b></> : null}</p>}
    >
      <SimStage policy={WALKER} onReady={() => setOn(true)}>
        <div className="gmap" role="img" aria-label={`本领地图：试了 ${cells} 格，走通 ${ok} 格`}>
          <p className="gmap-key"><b>本领地图</b><i className="is-home" />训练时练过　<i className="is-walk" />走过去了　<i className="is-fall" />摔倒了　<i className="is-stuck" />原地打滑</p>
          <div className="gmap-grid">
            {[...PUSH.keys()].reverse().map((pi) => [
              <span key={`r${pi}`} className="gmap-row">{SHOVE[pi]}</span>,
              ...GRIP.map((_, gi) => {
                const m = map[`${gi}-${pi}`];
                return (
                  <i key={`${gi}-${pi}`} className={`${m ? `is-${m}` : ""}${gi === g && pi === p ? " is-now" : ""}${gi === HOME && pi < 2 ? " is-home" : ""}`}>
                    {m === "walk" && <IconCheck size={18} sw={3.4} />}{m === "fall" && <IconCross size={18} sw={3.4} />}{m === "stuck" && "—"}
                  </i>
                );
              }),
            ])}
            <span />{GROUND.map((n) => <span key={n} className="gmap-col">{n}</span>)}
          </div>
        </div>
      </SimStage>
    </LabFrame>
  );
}
