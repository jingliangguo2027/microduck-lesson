// Everything drawn over the 3D stage: duck name chip, D-pad, reset / mute. Plus
// the lesson's top bar (stars won, "go try", mute). The stage never speaks for
// itself: what to do about a fallen duck is the guide's to say (guide.js), the
// reset button only glows (`fallen`).
import { useEffect, useState } from "react";
import { useGame, gameApi } from "../../store.js";
import { sfx, isMuted, setMuted } from "../sfx.js";
import {
  IconReset, IconSoundOn, IconSoundOff, IconTri, IconTurn, IconLock, IconHand,
} from "./icons.jsx";

// ── Who is on stage right now ──────────────────────────────────────────
export function DuckChip({ text, tone = "normal" }) {
  if (!text) return null;
  return (
    <div className={`duckchip is-${tone}`} key={text}>
      <span className="duckchip-dot" />
      {text}
    </div>
  );
}

// ── D-pad: hold to move, release to stop (same as the keys) ────────────
function PadKey({ move, label, held, locked, children }) {
  const down = (e) => {
    e.preventDefault();
    if (locked) { sfx.deny(); return; }
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* unsupported */ }
    sfx.tap();
    gameApi.setMove?.(move, true);
  };
  const up = () => gameApi.setMove?.(move, false);
  return (
    <button
      type="button"
      tabIndex={-1}
      className={`pad-key pad-${move}${held ? " is-held" : ""}`}
      aria-label={label}
      aria-pressed={held}
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
      <span className="pad-text">{label}</span>
    </button>
  );
}

// `nudge` = the lesson is waiting for the student to try a direction.
export function DPad({ locked, nudge = false }) {
  const held = useGame((s) => s.lessonHeld);
  return (
    <div className={`pad${locked ? " is-locked" : ""}${nudge ? " is-nudge" : ""}`} role="group" aria-label="方向键">
      <PadKey move="fwd" label="前进" held={held.fwd} locked={locked}><IconTri dir="up" /></PadKey>
      <PadKey move="turnl" label="左转" held={held.turnl} locked={locked}><IconTurn dir="left" /></PadKey>
      <span className="pad-hub">{locked && <IconLock size={22} />}</span>
      <PadKey move="turnr" label="右转" held={held.turnr} locked={locked}><IconTurn dir="right" /></PadKey>
      <PadKey move="back" label="后退" held={held.back} locked={locked}><IconTri dir="down" /></PadKey>
    </div>
  );
}

// ── Reset + mute ───────────────────────────────────────────────────────
// Two mute buttons exist (lesson top bar, stage): keep them in step.
const muteListeners = new Set();
function useMuted() {
  const [muted, setState] = useState(isMuted());
  useEffect(() => {
    const sync = () => setState(isMuted());
    muteListeners.add(sync);
    sync();
    return () => { muteListeners.delete(sync); };
  }, []);
  const set = (next) => { setMuted(next); muteListeners.forEach((f) => f()); };
  return [muted, set];
}

export function MuteButton({ className = "stagebtn" }) {
  const [muted, set] = useMuted();
  const toggle = () => set(!muted);
  return (
    <button type="button" tabIndex={-1} className={`${className} is-mute`} onClick={toggle} aria-pressed={muted}>
      <span className="stagebtn-ico">{muted ? <IconSoundOff /> : <IconSoundOn />}</span>
      <span className="btn-label">{muted ? "已静音" : "声音开"}</span>
    </button>
  );
}

export function StageButtons({ showReset, fallen = false, mute = true }) {
  const [spin, setSpin] = useState(0);
  const reset = () => {
    if (!gameApi.lessonReset?.()) { sfx.deny(); return; }
    sfx.undo();
    setSpin((n) => n + 1);
  };
  return (
    <div className="stagebtns">
      {showReset && (
        <button
          type="button" tabIndex={-1}
          className={`stagebtn${fallen ? " is-wanted" : ""}`}
          onClick={reset}
        >
          <span className="stagebtn-ico" key={spin} data-spin={spin > 0 ? "1" : undefined}><IconReset /></span>
          重来
        </button>
      )}
      {mute && <MuteButton />}
    </div>
  );
}

// ── Stars: one per passed round. The only progress display on the page ──
// (no round numbers or titles: those are internal bookkeeping).
// `fresh`: the last star has just been won - it lights up with a jump.
const STAR_PATH = "M12 2.9l2.75 5.72 6.25.86-4.5 4.4 1.1 6.22L12 17.2l-5.6 2.9 1.1-6.22-4.5-4.4 6.25-.86z";
export function Stars({ earned, total = 3, size = 30, fresh = false }) {
  return (
    <div
      className={`stars${fresh ? " is-fresh" : ""}`}
      role="img" aria-label={`已经得到 ${earned} 颗星，一共 ${total} 颗`}
    >
      {Array.from({ length: total }, (_, i) => {
        const on = i < earned;
        return (
          <span key={i} className={`star${on ? " is-on" : ""}${on && i === earned - 1 ? " is-last" : ""}`}>
            <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d={STAR_PATH} /></svg>
          </span>
        );
      })}
    </div>
  );
}

// ── Lesson top bar ─────────────────────────────────────────────────────
export function LessonTop({ onTry, earned, justWon = false }) {
  return (
    <header className="sheet-top">
      <Stars earned={earned} fresh={justWon} />
      <div className="sheet-tools">
        {onTry && (
          <button type="button" className="toolbtn" onClick={onTry}>
            <span className="stagebtn-ico"><IconHand size={22} /></span>
            去试玩
          </button>
        )}
        <MuteButton className="toolbtn" />
      </div>
    </header>
  );
}

// ── The trained duck could not be loaded (the training demo stops) ─────
export function TrainError({ onRetry }) {
  return (
    <div className="veil" role="alert">
      <div className="veil-card">
        <div className="veil-title">加载失败</div>
        <p className="veil-note">新的小鸭子没有加载出来。</p>
        <button type="button" className="veil-btn" onClick={onRetry}>重试</button>
      </div>
    </div>
  );
}

// ── Load failure (covers everything; the only way on is a reload) ────
export function FailCover() {
  return (
    <div className="failcover" role="alert">
      <div className="veil-card is-bare">
        <div className="veil-title">加载失败</div>
        <p className="veil-note">检查一下网络，再试一次。</p>
        <button type="button" className="veil-btn" onClick={() => location.reload()}>重试</button>
      </div>
    </div>
  );
}
