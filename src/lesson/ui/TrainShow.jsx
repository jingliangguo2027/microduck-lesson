// What every training looks like: a short show on a stage, nothing to press.
// It tells one thing, to someone who has never heard of any of this: the three
// rules score what the duck does TOGETHER, what scores best is done more and
// more, and so they make it what it becomes.
//
//   try       the duck tries a few moves; three spotlights (one per rule) fall
//             on it, a score pops up, the try is pinned to the shelf;
//   best      the shelf has a winner;
//   practise  the duck does that one again and again, and so do, one after the
//             other, all the ducks behind it; a counter runs into the millions;
//   change    the three lights melt into the duck: flash - and its card falls.
//
// The scores are the ones the training ground works with (planFor). Only the
// TOTAL is shown: which rule paid for a move is what the student has to find
// out afterwards. The ducks of other loopholes stay off the stage (`hidden`).
import { useEffect, useMemo, useRef, useState } from "react";
import { OPTIMIZATIONS, SHOW, SHOW_COUNT } from "../lessonData.js";
import { planFor, triesFor } from "../training.js";
import { sfx } from "../sfx.js";
import ImageSlot, { optionImage } from "./ImageSlot.jsx";
import { Duck, CardReveal } from "./Cards.jsx";
import { TrainError } from "./StageHud.jsx";
import { IconFast, IconStar } from "./icons.jsx";

// How long each part takes. The very first time: one more try, and time to read.
const FIRST = { tries: 4, try: 1500, best: 1500, practise: 3200, change: 1300 };
const LATER = { tries: 3, try: 1050, best: 1150, practise: 2200, change: 1200 };
const SCORED = 0.5; // the score falls this far into a try
const REP_MS = 360; // one more time
const CHORUS = 8; // ducks behind the one on stage, half of them on each side

const signed = (n) => `${n > 0 ? "+" : ""}${n} 分`;

function Show({ job, error, onDone }) {
  const { optId, picks } = job;
  const opt = OPTIMIZATIONS.find((o) => o.id === optId);
  const pace = job.first ? FIRST : LATER;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const plan = useMemo(() => planFor(optId, job.bad ? job.duck : null, picks), [job.key]);
  const tries = useMemo(() => triesFor(plan, pace.tries), [plan, pace]);
  const best = plan.moves[plan.target];
  const [part, setPart] = useState("try");
  const [at, setAt] = useState(0); // which try is on stage
  const [scored, setScored] = useState(0); // tries on the shelf
  const [rep, setRep] = useState(0); // how often it has done the best one since
  const counter = useRef(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    if (error) return undefined; // (a failed download stops the show; it starts over)
    const timers = [];
    let t = 350;
    const then = (ms, f) => { timers.push(setTimeout(f, t)); t += ms; };
    setPart("try"); setAt(0); setScored(0); setRep(0);
    tries.forEach((k, i) => {
      then(pace.try * SCORED, () => { setAt(i); sfx.tap(); });
      then(pace.try * (1 - SCORED), () => {
        setScored(i + 1);
        if (plan.moves[k].total < 0) sfx.minus(); else sfx.points(i);
      });
    });
    then(pace.best, () => { setPart("best"); sfx.star(); });
    let run = 0;
    then(pace.practise, () => {
      setPart("practise");
      const t0 = performance.now();
      let was = 0;
      run = setInterval(() => {
        const p = Math.min(1, (performance.now() - t0) / (pace.practise - 150));
        if (counter.current) counter.current.textContent = Math.round(tries.length * (SHOW_COUNT / tries.length) ** p).toLocaleString("en-US");
        const n = Math.floor((p * pace.practise) / REP_MS) + 1;
        if (n !== was) { was = n; setRep(n); sfx.spin(p); }
        if (p === 1) clearInterval(run);
      }, 40);
    });
    then(pace.change, () => { setPart("change"); sfx.change(); });
    then(0, () => doneRef.current());
    return () => { timers.forEach(clearTimeout); clearInterval(run); };
  }, [error, pace, plan, tries]);

  const trying = part === "try";
  const k = trying ? tries[at] : plan.target;
  const move = plan.moves[k];
  const lit = !trying || scored > at; // the rules are looking
  const joined = part === "change" ? CHORUS : Math.floor(((rep * REP_MS) / pace.practise) * (CHORUS + 1.5));
  const behind = (from) => (
    <div className="drill-chorus" aria-hidden="true">
      {Array.from({ length: CHORUS / 2 }, (_, j) => {
        const i = from + j * 2; // left, right, left... from the middle outwards
        const m = part !== "try" && i < joined ? plan.target : tries[i % (tries.length - 1)];
        return <span key={j} className={`drill-extra${m === plan.target ? " is-in" : ""}`} style={{ "--j": j }}><Duck key={m} duck={plan.moves[m].duck} act /></span>;
      })}
    </div>
  );
  const words = trying ? SHOW.try : part === "best" ? SHOW.best(best.name) : SHOW[part];

  return (
    <>
      <ol className="drill-rules">
        {opt.questions.map((q, i) => (
          <li key={q.id} className="drill-rule" style={{ "--i": i }}>
            <ImageSlot path={optionImage(opt.id, q.id, picks[q.id])} crop={1.5} />
            <span>{q.options[picks[q.id]].text}</span>
          </li>
        ))}
      </ol>

      <div className={`drill-stage${lit ? " is-lit" : ""}`}>
        <svg className="drill-beams" viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            {[0, 1, 2].map((i) => (
              <linearGradient key={i} id={`beam-${i}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={`var(--rule-${i})`} stopOpacity="0.85" />
                <stop offset="1" stopColor={`var(--rule-${i})`} stopOpacity="0.1" />
              </linearGradient>
            ))}
          </defs>
          {[47, 150, 253].map((x, i) => (
            <polygon key={i} points={`${x - 3},0 ${x + 3},0 ${180 - i * 4},92 ${128 - i * 4},92`} fill={`url(#beam-${i})`} style={{ "--i": i }} />
          ))}
        </svg>
        <div className="drill-floor" />
        <div className="drill-cast">
          {behind(0)}
          <div className="drill-star">
            <strong className="drill-move" key={`move-${k}-${trying}`}>{move.name}</strong>
            <div className="drill-duck" key={`duck-${trying ? at : "best"}`}><Duck duck={move.duck} act /></div>
            {(trying ? scored > at : part === "practise") && (
              <b className={`drill-points${move.total < 0 ? " is-minus" : ""}`} key={`points-${trying ? at : `r${rep}`}`}>{signed(move.total)}</b>
            )}
            {part === "change" && [0, 1, 2].map((i) => <i key={`ring-${i}`} className="drill-ring" style={{ "--i": i }} />)}
          </div>
          {behind(1)}
        </div>
      </div>

      <ol className="drill-shelf" aria-hidden="true">
        {tries.map((m, i) => (
          <li key={m} className={`drill-try${scored > i ? " is-in" : ""}${!trying ? (m === plan.target ? " is-best" : " is-rest") : ""}`}>
            <span className="drill-pic"><Duck duck={plan.moves[m].duck} /></span>
            <b className={plan.moves[m].total < 0 ? "is-minus" : ""}>{signed(plan.moves[m].total)}</b>
            {!trying && m === plan.target && <i className="drill-crown"><IconStar size={20} /></i>}
          </li>
        ))}
      </ol>

      <div className="drill-say">
        <p className="drill-words" key={words} role="status">{words}</p>
        <p className="drill-note">
          {part === "practise" || part === "change"
            ? <span className="drill-count">{SHOW.count[0]} <b ref={counter}>{part === "change" ? SHOW_COUNT.toLocaleString("en-US") : tries.length}</b> {SHOW.count[1]}</span>
            : SHOW.fact}
        </p>
      </div>
      <div className="drill-flash" />
    </>
  );
}

// `job`: jobFor(state). The card it ends with is turned over right here, and so
// is the one the duck brought along (job.gift: no training, only the card).
export default function TrainShow({ job, leaving = false, playLabel, error, onRetry, onDone, onCollect }) {
  return (
    <div className={`drill${job.card ? " is-over" : ""}${job.gift ? " is-gift" : ""}${leaving ? " is-leaving" : ""}`} inert={leaving}>
      {!job.gift && <Show job={job} error={error} onDone={onDone} />}
      {!job.card && <button type="button" className="drill-skip" onClick={() => { sfx.go(); onDone(); }}>{SHOW.skip}<IconFast size={20} /></button>}
      {error && !job.card && <div className="gym-error"><TrainError onRetry={onRetry} /></div>}
      {job.card && <CardReveal job={job} playLabel={playLabel} onCollect={onCollect} />}
    </div>
  );
}
