// What every prototype is made of: the frame (top bar, stage, levers, one
// voice at the bottom), the lever, the goals, and the switch between the three
// depths of the same picture: look at it, read its numbers, read its formula.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { sfx } from "../lesson/sfx.js";
import ImageSlot, { mascotImage } from "../lesson/ui/ImageSlot.jsx";
import { MuteButton } from "../lesson/ui/StageHud.jsx";
import { IconCheck, IconUndo } from "../lesson/ui/icons.jsx";
import { VERDICTS, labOf, loadMarks, saveMark } from "./labs.js";

const DEPTHS = ["看图", "看数字", "看公式"];
const Depth = createContext(0);
export const useDepth = () => useContext(Depth);

// Goals stay ticked once they are reached.
export function useGoals(n) {
  const [done, setDone] = useState(() => new Array(n).fill(false));
  const ref = useRef(done);
  const hit = useCallback((i) => {
    if (ref.current[i]) return;
    ref.current = ref.current.map((d, k) => d || k === i);
    setDone(ref.current);
    sfx.star();
  }, []);
  return [done, hit];
}

// `words`: what the two ends mean. `show`: the value as the student reads it.
export function Lever({ label, value, onChange, min = 0, max = 10, step = 1, color = "#ff7a2f", words, show, disabled = false, live = false }) {
  const p = (value - min) / (max - min);
  const change = (e) => {
    const v = Number(e.target.value);
    if (v === value) return;
    if (step >= 1) sfx.tick();
    onChange(v);
  };
  return (
    <label className={`lever${disabled ? " is-off" : ""}${live ? " is-live" : ""}`} style={{ "--c": color, "--p": p }}>
      <span className="lever-top"><b>{label}</b>{show !== undefined && <output>{show}</output>}</span>
      <span className="lever-rail">
        <i className="lever-fill" />
        {step >= 1 && max - min <= 12 && (
          <span className="lever-dots" aria-hidden="true">{Array.from({ length: (max - min) / step + 1 }, (_, i) => <i key={i} />)}</span>
        )}
        <input type="range" min={min} max={max} step={step} value={value} onChange={change} disabled={disabled} aria-label={label} />
        <i className="lever-knob" aria-hidden="true" />
      </span>
      {words && <span className="lever-words"><span>{words[0]}</span><span>{words[1]}</span></span>}
    </label>
  );
}

function Verdict({ id }) {
  const [mark, setMark] = useState(() => loadMarks()[id]?.verdict ?? null);
  return (
    <div className="lab-verdict" role="group" aria-label="筛选（给大人用）">
      <span>筛选</span>
      {VERDICTS.map(([v, word]) => (
        <button
          key={v} type="button" aria-pressed={mark === v} className={`verdict is-${v}${mark === v ? " is-on" : ""}`}
          onClick={() => { const next = mark === v ? null : v; setMark(next); saveMark(id, { verdict: next }); }}
        >
          {word}
        </button>
      ))}
    </div>
  );
}

// say: { face, title, text }. goals: [[text, done]]. numbers / formula: what
// the second and the third depth add under the picture. dark: the stage is the
// 3D scene, which lies under the page.
export function LabFrame({ id, say, goals = [], controls, action, numbers, formula, dark = false, children }) {
  const lab = labOf(id);
  const [depth, setDepth] = useState(0);
  useEffect(() => { document.title = `${lab.title} · 小样`; }, [lab]);
  const all = goals.length > 0 && goals.every(([, done]) => done);
  return (
    <Depth.Provider value={depth}>
      <div className={`lab${dark ? " is-dark" : ""}`}>
        <header className="lab-top">
          <a className="lab-back" href="?lab=1"><IconUndo size={20} />全部小样</a>
          <h1>{lab.title}</h1>
          <p>{lab.kid}</p>
          <Verdict id={id} />
          <MuteButton className="lab-mute" />
        </header>
        <main className="lab-stage">
          {children}
          {depth > 0 && numbers && <div className="lab-math" key={depth}>{depth === 2 && formula ? formula : numbers}</div>}
        </main>
        <aside className="lab-side">
          <div className="lab-depth" role="group" aria-label="看多深">
            {DEPTHS.map((d, i) => (
              <button key={d} type="button" aria-pressed={depth === i} className={depth === i ? "is-on" : ""} onClick={() => { sfx.flip(); setDepth(i); }}>{d}</button>
            ))}
          </div>
          <div className="lab-controls">{controls}</div>
          {action && <div className="lab-action">{action}</div>}
          {goals.length > 0 && (
            <ul className={`lab-goals${all ? " is-all" : ""}`}>
              {goals.map(([text, done]) => (
                <li key={text} className={done ? "is-done" : ""}><i>{done && <IconCheck size={16} sw={3.4} />}</i>{text}</li>
              ))}
            </ul>
          )}
        </aside>
        <footer className="lab-say">
          <div className="lab-face"><ImageSlot path={mascotImage(say.face ?? "think")} crop={1} /></div>
          <div role="status" key={say.title}>
            <p className="lab-say-title">{say.title}</p>
            <p className="lab-say-text">{say.text}</p>
          </div>
        </footer>
      </div>
    </Depth.Provider>
  );
}

// A picture whose inside is measured in percent: an SVG for the lines and, over
// it, plain elements placed with at(x, y) (0..100, y upwards).
export const at = (x, y) => ({ left: `${x}%`, bottom: `${y}%` });
export function curve(f, n = 160) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const x = (i / n) * 100;
    return `${i ? "L" : "M"}${x.toFixed(2)} ${(100 - f(x)).toFixed(2)}`;
  }).join("");
}

// Plays `count` frames, one every `ms`, calling step(i); stops by itself.
export function usePlayer() {
  const timer = useRef(0);
  const [playing, setPlaying] = useState(false);
  const stop = useCallback(() => { clearInterval(timer.current); setPlaying(false); }, []);
  const play = useCallback((count, ms, step, done) => {
    clearInterval(timer.current);
    setPlaying(true);
    const t0 = performance.now();
    let last = -1;
    timer.current = setInterval(() => {
      const i = Math.min(count - 1, Math.floor((performance.now() - t0) / ms));
      if (i !== last) { last = i; step(i); }
      if (i === count - 1) { clearInterval(timer.current); setPlaying(false); done?.(); }
    }, Math.min(ms, 40));
  }, []);
  useEffect(() => () => clearInterval(timer.current), []);
  return { playing, play, stop };
}
