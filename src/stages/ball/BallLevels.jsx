// The three levels of the ball station on screen (rules and words: levels.js,
// physics: ball.js).
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { IconCheck, IconCross, IconFast, IconPlay, IconTri, IconReset } from "../../lesson/ui/icons.jsx";
import { sfx } from "../../lesson/sfx.js";
import { Level, Panel, Lever, DuckPic, usePlayer } from "../parts.jsx";
import { HAND_PUSH, KNOB_MAX, SECS, GOES, knobs } from "./ball.js";
import {
  sec, HAND_GOAL, HAND_TRIES, handStart, handReduce, handGuide, handWon, whyItFell,
  knobStart, knobReduce, knobGuide, TUNED, JUDGED, POKES, PARAMS, tuneStart, tuneReduce, tuneGuide,
} from "./levels.js";
import { useBall, BallScene, showPushes } from "./Stage.jsx";

const DEV = import.meta.env.DEV;
function useLevel(reduce, start) {
  const [s, dispatch] = useReducer(reduce, undefined, start);
  useEffect(() => { if (DEV) window.__stage = { s, dispatch }; }, [s]);
  return [s, dispatch];
}

// ── level 1 ────────────────────────────────────────────────────────────
function ByHand({ onWin }) {
  const [s, dispatch] = useLevel(handReduce, handStart);
  const held = useRef({ l: false, r: false });
  const [down, setDown] = useState({ l: false, r: false });
  const said = useRef(false);
  const fellAt = useRef(0);
  const ball = useBall({
    kind: "hand",
    brain: () => ((held.current.r ? 1 : 0) - (held.current.l ? 1 : 0)) * HAND_PUSH,
    onTime: (b) => { if (b.t >= HAND_GOAL && !said.current) { said.current = true; sfx.success(); dispatch({ type: "HELD" }); } },
    onFell: (b, seen) => { fellAt.current = performance.now(); sfx.thud(); dispatch({ type: "FELL", t: b.t, why: whyItFell(seen), side: Math.sign(b.lean) }); },
  });
  const running = s.phase === "run";
  const go = useCallback(() => {
    if (performance.now() - fellAt.current < 500) return; // still hammering the keys
    said.current = false;
    ball.start((s.n % 7) + 1);
    dispatch({ type: "GO" });
  }, [ball, s.n, dispatch]);
  const press = useCallback((k, on) => {
    if (held.current[k] === on) return;
    held.current = { ...held.current, [k]: on };
    setDown(held.current);
    if (on) { sfx.tap(); if (!running) go(); }
  }, [running, go]);
  useEffect(() => {
    const key = (on) => (e) => {
      const k = e.code === "ArrowLeft" || e.code === "KeyA" ? "l" : e.code === "ArrowRight" || e.code === "KeyD" ? "r" : null;
      if (!k) return;
      e.preventDefault();
      if (!e.repeat) press(k, on);
    };
    const [a, b] = [key(true), key(false)];
    const off = () => { press("l", false); press("r", false); };
    addEventListener("keydown", a); addEventListener("keyup", b); addEventListener("blur", off);
    return () => { removeEventListener("keydown", a); removeEventListener("keyup", b); removeEventListener("blur", off); };
  }, [press]);
  const pad = (k, text, dir) => (
    <button
      type="button" tabIndex={-1} className={`pad-key${down[k] ? " is-held" : ""}`} aria-label={text} aria-pressed={down[k]}
      onPointerDown={(e) => { e.preventDefault(); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not a real pointer */ } press(k, true); }}
      onPointerUp={() => press(k, false)} onPointerCancel={() => press(k, false)} onLostPointerCapture={() => press(k, false)} onContextMenu={(e) => e.preventDefault()}
    ><IconTri dir={dir} /><span className="pad-text">{text}</span></button>
  );
  const won = handWon(s) && !running;
  const tries = s.tries.slice(-HAND_TRIES);
  const top = Math.max(HAND_GOAL * 1.6, ...tries);
  return (
    <Level
      chip="等你来救的小鸭子" warn={s.phase === "down"} guide={handGuide(s)} face={s.phase === "ready" ? "try" : s.phase === "down" && !won ? "fall" : undefined} n={s.n}
      scene={<BallScene ball={ball} kind="hand" goal={HAND_GOAL} />}
      bottom={<div className={`spad${s.phase === "ready" ? " is-nudge" : ""}`}>{pad("l", "往左滚", "left")}{pad("r", "往右滚", "right")}</div>}
      next={won ? { label: "得到策略卡", onClick: onWin } : running ? null : { label: s.phase === "ready" ? "开始" : "再来一次", onClick: go, icon: s.phase === "ready" ? <IconPlay /> : <IconReset /> }}
    >
      <Panel title="怎么救它">
        <div className="howto">
          {[["l", "往左歪，往左滚"], ["r", "往右歪，往右滚"]].map(([k, text]) => (
            <figure key={k} className={`is-${k}`}><span><em><DuckPic pose="step" /></em><i className="howto-ball" /><i className="howto-arrow" /></span><figcaption>{text}</figcaption></figure>
          ))}
        </div>
      </Panel>
      {tries.length > 0 && (
        <Panel title="你救了它多久" note={`最长 ${sec(s.best)}`}>
          <ol className="tries" style={{ "--goal": HAND_GOAL / top }}>
            {tries.map((t, i) => <li key={s.tries.length - tries.length + i} className={t >= HAND_GOAL ? "is-good" : ""}><i style={{ width: `${(t / top) * 100}%` }} /><b>{sec(t)}</b></li>)}
          </ol>
        </Panel>
      )}
      {won && <button type="button" className="slink" onClick={go}>还想再救一次</button>}
    </Level>
  );
}

// ── level 2 ────────────────────────────────────────────────────────────
// One knob: what it sees, times the knob, is what it does.
function Knob({ id, color, label, value, words, onChange }) {
  return (
    <div className={`knob is-${id}`} style={{ "--c": color }}>
      <Lever label={label} value={value} onChange={onChange} color={color} words={words} />
      <div className="knob-sum" aria-hidden="true">
        <span className="knob-bar is-see"><i /><small>{id === "a" ? "歪了" : "歪得快"}</small></span>
        <b>×{value}</b>
        <span className="knob-bar is-do"><i /><small>使的劲</small></span>
      </div>
    </div>
  );
}

function Knobs({ onWin }) {
  const [s, dispatch] = useLevel(knobReduce, knobStart);
  const at = useRef(s);
  at.current = s;
  const since = useRef(0); // the time these two knobs have had
  const panel = useRef(null);
  const ball = useBall({
    kind: "small",
    brain: (b) => knobs(at.current.a, at.current.b)(b),
    onTime: (b) => {
      showPushes(panel.current, b, at.current.a, at.current.b);
      if (b.t - since.current < SECS) return;
      ball.stop();
      dispatch({ type: "HELD" });
    },
    onFell: (b) => { sfx.thud(); dispatch({ type: "FELL", t: b.t }); },
  });
  useEffect(() => { since.current = ball.now.current?.t ?? 0; }, [s.a, s.b, ball]);
  useEffect(() => { if (s.phase === "won") sfx.success(); else if (s.phase === "luck") sfx.reveal(); }, [s.phase]);
  useEffect(() => { if (s.knobs === 2) sfx.reveal(); }, [s.knobs]);
  const running = s.phase === "run";
  const won = s.phase === "won";
  const go = () => { sfx.go(); since.current = 0; ball.start((s.n % 7) + 1); dispatch({ type: "GO" }); };
  const turn = (knob) => (to) => dispatch({ type: "TURN", knob, to });
  return (
    <Level
      chip={won ? "拧好旋钮的小鸭子" : "装了旋钮的小鸭子"} warn={s.phase === "down"} guide={knobGuide(s)} n={s.n}
      scene={<BallScene ball={ball} kind="small" goal={SECS} />}
      next={won ? { label: "得到策略卡", onClick: onWin } : { label: running ? "它正在试……" : s.log.length ? "再放它上球" : "放它上球", blocked: running, onClick: go, icon: <IconPlay /> }}
    >
      <div className="knobs" ref={panel}>
        <Knob id="a" color="#ff7a2f" label="歪了多少，就推多少" value={s.a} onChange={turn("a")} words={["轻轻推", "用力推"]} />
        {s.knobs === 2 && <Knob id="b" color="#2f7fe0" label="歪得多快，就推多少" value={s.b} onChange={turn("b")} words={["轻轻推", "用力推"]} />}
      </div>
      {s.test ? (
        <Panel title={`同样的拧法，再试 ${GOES} 次`} note={`站住 ${s.test.held} 次`}>
          <ol className="goes">{s.test.goes.map((ok, i) => <li key={i} className={ok ? "is-ok" : "is-no"} style={{ "--i": i }}>{ok ? <IconCheck size={20} sw={4} /> : <IconCross size={20} sw={4} />}</li>)}</ol>
        </Panel>
      ) : s.log.length > 0 && (
        <Panel title="试过的拧法">
          <ol className="tries has-knobs">
            {s.log.slice(-3).map((x, i, all) => (
              <li key={s.log.length - all.length + i}><em><u>{x.a}</u>{s.knobs === 2 && <u className="is-b">{x.b}</u>}</em><i style={{ width: `${(Math.min(x.t, SECS) / SECS) * 70}%` }} /><b>{sec(x.t)}</b></li>
            ))}
          </ol>
        </Panel>
      )}
    </Level>
  );
}

// ── level 3 ────────────────────────────────────────────────────────────
// All the settings there are, as a field: where it has been, where it stands.
function Field({ upTo }) {
  const pos = (x) => ({ left: `${(x.a / KNOB_MAX) * 100}%`, bottom: `${(x.b / KNOB_MAX) * 100}%` });
  const log = TUNED.log.slice(0, upTo + 1);
  const best = log.findLast((x) => x.kept);
  const kept = log.filter((x) => x.kept);
  return (
    <div className="field">
      <div className="field-in">
        <svg viewBox="0 0 10 10" preserveAspectRatio="none" aria-hidden="true"><polyline points={kept.map((x) => `${x.a},${10 - x.b}`).join(" ")} /></svg>
        {log.map((x, i) => <i key={i} className={x.kept ? "is-kept" : "is-out"} style={pos(x)} />)}
        <b style={pos(best)} />
      </div>
      <span className="field-x">歪了多少 →</span><span className="field-y">歪得多快 →</span>
    </div>
  );
}

const Two = ({ title, x, tone }) => (
  <div className={`two is-${tone}`}>
    <h3>{title}</h3>
    <p className="two-knobs"><span><small>歪了多少</small><u>{x.a}</u></span><span><small>歪得多快</small><u className="is-b">{x.b}</u></span></p>
    <p className="two-time"><i style={{ width: `${(x.stood / SECS) * 100}%` }} /><b>{sec(x.stood)}</b></p>
  </div>
);

function ItsOwn({ onWin }) {
  const [s, dispatch] = useLevel(tuneReduce, tuneStart);
  const player = usePlayer();
  const now = TUNED.log[s.i];
  const best = TUNED.log.slice(0, s.i + 1).findLast((x) => x.kept);
  // On stage: the setting that is being tried.
  const stage = s.phase === "stand" ? TUNED.best : now;
  const at = useRef(stage);
  at.current = stage;
  const again = useRef(0);
  const seed = useRef(1);
  const ball = useBall({
    kind: "big",
    brain: (b) => knobs(at.current.a, at.current.b)(b),
    onFell: () => {
      if (s.phase === "stand") return; // (cannot happen: tested)
      sfx.thud();
      again.current = setTimeout(() => ball.start((seed.current++ % GOES) + 1), 900);
    },
  });
  // Every new setting climbs onto the ball; during the fast part nobody could follow.
  useEffect(() => {
    clearTimeout(again.current);
    if (s.phase === "ask" || s.phase === "stand") ball.start(1);
    else if (s.phase === "auto" || s.phase === "meet") ball.put(1, 0);
    return () => clearTimeout(again.current);
  }, [s.phase, s.i === TUNED.log.length - 1 ? 0 : s.phase === "auto" ? 0 : s.i, ball]); // eslint-disable-line react-hooks/exhaustive-deps
  const finish = useCallback(() => { player.stop(); sfx.success(); dispatch({ type: "TUNED" }); }, [player, dispatch]);
  const go = () => {
    sfx.go();
    if (s.phase === "kept" && s.i >= JUDGED) {
      player.play(TUNED.log.length - JUDGED - 1, 190, (k) => {
        const i = JUDGED + 1 + k;
        dispatch({ type: "AT", i });
        if (TUNED.log[i].kept) sfx.points(Math.min(6, k / 5)); else sfx.tick();
      }, finish);
    }
    dispatch({ type: "GO" });
  };
  const judge = (keep) => { if (keep === now.kept) sfx.pick(); else sfx.oops(); dispatch({ type: "JUDGE", keep }); };
  const poke = () => { sfx.land(); ball.poke(s.pokes % 2 ? -0.75 : 0.75); dispatch({ type: "POKE" }); };
  const done = s.phase === "stand" && s.pokes >= POKES;
  const next = s.phase === "meet" ? { label: "开始试", onClick: go, icon: <IconPlay /> }
    : s.phase === "kept" ? { label: s.i < JUDGED ? "再动一动旋钮" : "让它自己来", onClick: go, icon: <IconPlay /> }
    : s.phase === "auto" ? { label: "直接看结果", onClick: finish, icon: <IconFast />, pulse: false }
    : s.phase === "stand" ? (done ? { label: "得到策略卡", onClick: onWin } : { label: "推它一下", onClick: poke, icon: null }) : null;
  return (
    <Level
      chip={s.phase === "auto" ? `第 ${s.i} 次` : s.phase === "stand" ? "自己拧旋钮的小鸭子" : s.phase === "meet" ? "还没拧旋钮的小鸭子" : "正在试的小鸭子"}
      guide={tuneGuide(s)} face={s.phase === "auto" ? "training" : undefined} n={s.n + s.pokes} next={next}
      scene={<BallScene ball={ball} kind="big" clock={s.phase === "ask" || s.phase === "kept" || s.phase === "stand"} />}
    >
      {(s.phase === "ask" || s.phase === "kept") && (
        <>
          <div className="twos">
            <Two title="原来的" x={now.before} tone={s.phase === "kept" ? (now.kept ? "out" : "in") : "plain"} />
            <Two title="新的" x={now} tone={s.phase === "kept" ? (now.kept ? "in" : "out") : "new"} />
          </div>
          <p className="twos-note">时间是每种拧法上球 {GOES} 次，取平均数。</p>
          {s.phase === "ask" && (
            <div className="judge" role="group" aria-label="新的拧法">
              <button type="button" className="judge-btn" onClick={() => judge(true)}><IconCheck size={26} sw={3.4} />留下新的</button>
              <button type="button" className="judge-btn" onClick={() => judge(false)}><IconCross size={26} sw={3.4} />扔掉新的</button>
            </div>
          )}
        </>
      )}
      {(s.phase === "auto" || s.phase === "stand") && (
        <div className="autotune">
          <Field upTo={s.i} />
          <div className="autotune-now">
            <Two title={s.phase === "stand" ? "最后的拧法" : "最好的拧法"} x={best} tone="in" />
            <p className="autotune-key"><i className="is-kept" />留下的　<i className="is-out" />扔掉的</p>
          </div>
        </div>
      )}
      {done && (
        <div className="params">
          <p><b>2</b><span>站球的小鸭子有 2 个旋钮</span></p>
          <p><b>{PARAMS.toLocaleString("en-US")}</b><span>学走路的小鸭子有这么多个</span></p>
        </div>
      )}
      {s.phase === "meet" && <Panel title="一遍又一遍，只做三件事"><ol className="loop3"><li><b>1</b>动一动旋钮</li><li><b>2</b>上球试一试</li><li><b>3</b>站得久就留下</li></ol></Panel>}
    </Level>
  );
}

export const BALL_LEVELS = [ByHand, Knobs, ItsOwn];
