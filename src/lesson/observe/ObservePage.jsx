// Policy viewer (?observe=1): every policy that was trained, in the lesson's
// own sim, next to the rules it was trained with and a place for notes. An
// internal tool to look at what the rules really produced, before the lesson
// is rewritten. It shares the cards, the sim and the look of the lesson and
// changes none of them.
import { useEffect, useMemo, useRef, useState } from "react";
import GameCanvas from "../../scene/GameCanvas.jsx";
import { useGame, gameApi } from "../../store.js";
import { sfx } from "../sfx.js";
import { PolicyCard } from "../ui/Cards.jsx";
import { DPad, DuckChip, FailCover, StageButtons } from "../ui/StageHud.jsx";
import { IconCheck } from "../ui/icons.jsx";
import { ALL, GROUPS, RETIRED, nameOf, rulesOf, runsOf, versionName } from "./observeData.js";
import MEASURED from "./measured.json";
import "../lesson.css";
import "../cards.css";
import "./observe.css";

const CANVAS_STYLE = { position: "absolute", inset: 0 };
const NOTES_KEY = "duck-observe-notes";
const DUCK_VH = 0.4; // same as LessonApp.jsx
const KEYS = [["none", "不按键"], ["fwd", "前进"], ["back", "后退"], ["turnl", "左转"], ["turnr", "右转"]];

const loadNotes = () => {
  try { return JSON.parse(localStorage.getItem(NOTES_KEY)) ?? {}; } catch { return {}; }
};
const label = (v) => `${nameOf(v.duck)}（${versionName(v)}）`;

export default function ObservePage() {
  const bootDone = useGame((s) => s.bootDone);
  const bootFailed = useGame((s) => s.bootFailed);
  const fallen = useGame((s) => s.lessonFallen);
  const [idx, setIdx] = useState(0);
  const [shown, setShown] = useState(null); // id of the version on stage
  const [failed, setFailed] = useState(null); // id of a version that did not load
  const [notes, setNotes] = useState(loadNotes);
  const [copied, setCopied] = useState(null); // null | "ok" | "no"
  const stageRef = useRef(null);
  const panelRef = useRef(null);
  const v = ALL[idx];
  const ready = shown === v.id;

  // The duck stands in the middle of the free stage.
  useEffect(() => {
    if (!bootDone) return undefined;
    const el = stageRef.current;
    const sync = () => {
      const r = el.getBoundingClientRect();
      const H = window.innerHeight;
      const scale = Math.min(1, (0.6 * r.height) / (DUCK_VH * H));
      gameApi.setStageCenter?.(r.left + r.width * 0.5, r.top + r.height * 0.46, window.innerWidth, H, scale);
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    window.addEventListener("resize", sync);
    return () => { ro.disconnect(); window.removeEventListener("resize", sync); };
  }, [bootDone]);

  // A fresh, standing duck for every version.
  useEffect(() => {
    if (!bootDone) return undefined;
    let cancelled = false;
    gameApi.stopMoves();
    gameApi.setLessonLock(true);
    setFailed(null);
    gameApi.setDuck(v.policy, { quick: true }).then((ok) => {
      if (!ok || cancelled) return;
      gameApi.setLessonLock(false);
      if (!useGame.getState().entered) {
        useGame.setState({ entered: true });
        gameApi.startEntrance();
      }
      setShown(v.id);
    }, () => { if (!cancelled) setFailed(v.id); });
    return () => { cancelled = true; };
  }, [bootDone, v]);

  useEffect(() => { panelRef.current?.scrollTo(0, 0); }, [v.duck]);
  useEffect(() => { if (import.meta.env.DEV) window.__observe = { ALL, go: setIdx }; }, []);

  const go = (i) => { sfx.tap(); setCopied(null); setIdx((i + ALL.length) % ALL.length); };
  // A card opens on the version the lesson uses, else the last one trained.
  const openDuck = (duck) => {
    const mine = ALL.filter((x) => x.duck === duck);
    go(ALL.indexOf(mine.find((x) => x.used) ?? mine[mine.length - 1]));
  };
  const write = (text) => {
    setCopied(null);
    const next = { ...notes, [v.id]: text };
    if (!text.trim()) delete next[v.id];
    setNotes(next);
    try { localStorage.setItem(NOTES_KEY, JSON.stringify(next)); } catch { /* private window */ }
  };
  const written = useMemo(() => ALL.filter((x) => notes[x.id]), [notes]);
  const copy = async () => {
    const text = written.map((x) => `${label(x)} [${x.id}]\n${notes[x.id].trim()}`).join("\n\n");
    try { await navigator.clipboard.writeText(text); setCopied("ok"); } catch { setCopied("no"); }
  };

  const runs = runsOf(v.duck);
  const rules = rulesOf(v.duck);
  const data = MEASURED[v.id];

  return (
    <div className="lesson observe">
      <GameCanvas style={CANVAS_STYLE} crt={false} paused={false} />
      <div className="obs">
        <div className="obs-main">
          <main className="stage" ref={stageRef}>
            <div className="stage-top">
              <DuckChip text={failed ? "这个版本没有加载出来" : ready ? label(v) : "正在加载……"} tone={ready ? "normal" : "busy"} />
            </div>
            <div className="stage-bottom">
              <DPad locked={!ready} />
              <div className="stage-side">
                <p className="keyhint">方向键移动 · 空格停 · R 重来</p>
                <StageButtons showReset fallen={fallen} />
              </div>
            </div>
          </main>

          <aside className="obs-panel">
            <div className="obs-body" ref={panelRef}>
              <p className="obs-kicker">{v.group} · 第 {idx + 1} 个，共 {ALL.length} 个</p>
              <h1 className="obs-name">{nameOf(v.duck)}</h1>
              <p className="obs-soft">名字和文案已按它的真实表现写好。看到不一样的，请记下来。</p>

              <h2>选一个版本</h2>
              {runs.map((run, i) => (
                <div className="obs-run" key={run.about}>
                  <p>{runs.length > 1 && <b>第 {i + 1} 次训练　</b>}{run.about}</p>
                  <div className="obs-its">
                    {run.versions.map((x) => (
                      <button
                        type="button" key={x.id} aria-pressed={x.id === v.id}
                        className={`obs-it${x.id === v.id ? " is-on" : ""}`}
                        onClick={() => go(ALL.findIndex((y) => y.id === x.id))}
                      >
                        {x.it === 0 ? "没训练过" : `${x.it} 次`}
                        {x.used && <small>课程在用</small>}
                        {notes[x.id] && <IconCheck size={16} />}
                      </button>
                    ))}
                  </div>
                </div>
              ))}

              <h2>我看到了什么</h2>
              <textarea
                value={notes[v.id] ?? ""} rows={3}
                aria-label={`${label(v)}的观察记录`}
                placeholder="比如：走得稳不稳？听不听指令？像在做什么？"
                onChange={(e) => write(e.target.value)}
                onFocus={() => gameApi.stopMoves?.()}
                // typing must not drive the duck (the sim listens on window)
                onKeyDown={(e) => e.stopPropagation()}
                onKeyUp={(e) => e.stopPropagation()}
              />

              {rules.length > 0 && (
                <>
                  <h2>它照着这些规则拿分</h2>
                  <ul className="obs-rules">
                    {rules.filter((r) => r.now).map((r) => (
                      <li key={r.fixes} className={r.wrong ? "is-wrong" : ""}>{r.text}{r.wrong && <b>有漏洞</b>}</li>
                    ))}
                  </ul>
                  {rules.some((r) => !r.now) && <p className="obs-soft">还有前几关的 {rules.filter((r) => !r.now).length} 条正确规则。</p>}
                </>
              )}

              {data && (
                <details className="obs-data">
                  <summary>看测量数据（建议先自己观察）</summary>
                  <table>
                    <thead><tr><th>按键</th><th>前进速度<br />米/秒</th><th>转速<br />圈/秒</th><th>身体倾斜<br />度</th><th>倒下</th></tr></thead>
                    <tbody>
                      {KEYS.map(([k, name]) => data[k] && (
                        <tr key={k}>
                          <th>{name}</th><td>{data[k].vx.toFixed(2)}</td><td>{(data[k].wz / (2 * Math.PI)).toFixed(2)}</td>
                          <td>{data[k].tilt}</td><td>{data[k].fell >= 0 ? `${data[k].fell.toFixed(1)} 秒` : "没有"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="obs-soft">在这个网页的仿真里，每种按键只跑开头 4 秒，前三项是倒下之前的平均值。速度为负是后退，转速为负是右转。“没有”只说明这 4 秒里没倒。</p>
                </details>
              )}
            </div>
            <div className="obs-foot">
              <button type="button" className="toolbtn" onClick={() => go(idx - 1)}>上一个</button>
              <button type="button" className="toolbtn is-main" onClick={() => go(idx + 1)}>下一个</button>
              <button type="button" className="toolbtn" disabled={!written.length} onClick={copy}>
                {copied === "ok" ? "已复制" : copied === "no" ? "复制失败" : `复制记录（${written.length}）`}
              </button>
            </div>
          </aside>
        </div>

        <nav className="obs-strip" aria-label="所有小鸭子">
          {GROUPS.map((g) => (
            <section key={g.title}>
              <h2>{g.title}</h2>
              <div>
                {g.ducks.map((duck) => (
                  <button
                    type="button" key={duck} aria-label={nameOf(duck)} aria-pressed={duck === v.duck}
                    className={`obs-card${duck === v.duck ? " is-on" : ""}`} onClick={() => openDuck(duck)}
                  >
                    {RETIRED[duck] ? <PolicyCard duck={null} level={3} hint="已换下" /> : <PolicyCard duck={duck} />}
                    <span className="obs-label">{nameOf(duck).replace("的小鸭子", "")}</span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </nav>
      </div>
      {bootFailed && <FailCover />}
    </div>
  );
}
