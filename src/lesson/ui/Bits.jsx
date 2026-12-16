// Pieces every part of the lesson uses: the big button and the confetti.
import { useMemo, useState } from "react";
import { sfx } from "../sfx.js";

// The primary action. `blocked` keeps it pressable so it can ANSWER (shake +
// sound) instead of being a dead grey rectangle. `progress` (0..1) fills it
// from the left while it waits for something to load.
export function BigButton({ children, icon, onClick, blocked = false, pulse = false, progress = null }) {
  const [shake, setShake] = useState(0);
  const press = () => {
    if (blocked) {
      sfx.deny();
      setShake((n) => n + 1);
      return;
    }
    onClick?.();
  };
  return (
    <button
      type="button"
      key={shake}
      className={`bigbtn${blocked ? " is-blocked" : ""}${
        pulse && !blocked ? " is-pulse" : ""}${shake ? " is-shake" : ""}`}
      aria-disabled={blocked}
      onClick={press}
    >
      {progress !== null && (
        <span className="bigbtn-fill" style={{ transform: `scaleX(${Math.max(0.02, Math.min(1, progress))})` }} />
      )}
      <span className="bigbtn-label">{children}</span>
      {icon}
    </button>
  );
}

// Over the report page, and over the card of a duck that learnt what it should.
const CONFETTI_COLORS = ["#ff7a2f", "#2f9e5f", "#ffc93c", "#4aa8ff", "#f2668b"];
export function Confetti({ count = 44 }) {
  const pieces = useMemo(() => Array.from({ length: count }, (_, i) => {
    // Cheap repeatable noise: every piece gets its own lane, drift and spin.
    const r = (k) => { const x = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
    const size = 8 + r(1) * 7;
    return {
      left: `${(i + r(2)) / count * 100}%`,
      width: size,
      height: i % 3 === 0 ? size : size * 1.7,
      borderRadius: i % 3 === 0 ? "50%" : 3,
      background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      "--dx": `${(r(3) - 0.5) * 260}px`,
      "--rot": `${(r(4) - 0.5) * 1400}deg`,
      animationDelay: `${r(5) * 0.7}s`,
      animationDuration: `${2.1 + r(6) * 1.5}s`,
    };
  }), [count]);
  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((style, i) => <i key={i} style={style} />)}
    </div>
  );
}
