// The training ground: for whoever wants to know what a training really is. It
// is not part of the lesson's main line (that has the short show, TrainShow.jsx)
// but an extra, entered from the report page, and the first piece of the "fine
// tuning" stage to come.
//
// It replays the training of round 1 and runs PPO for real on a small problem
// (training.js): nothing here is a canned animation. One picture, five columns,
// one per move the duck can make:
//
//   the post   how many points the three rules give to that move;
//   the pen    how many of 100 ducks make that move right now - this is the
//              policy, this is what changes;
//   the line   the average score.
//
// The four beats of one iteration are gone through by hand, one button, named
// after what comes next; only what the beat is about is lit, the rest steps
// back. Then 499 more in one go: the ducks run over to the post that is the
// highest and the line climbs after them. Any beat can be looked at again.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { OPTIMIZATIONS, TRAIN, TRAIN_FACT } from "../lessonData.js";
import { planFor, runPPO, seat, randomFrom, ITERATIONS, HERD } from "../training.js";
import { sfx } from "../sfx.js";
import ImageSlot, { optionImage, mascotImage } from "./ImageSlot.jsx";
import { Duck } from "./Cards.jsx";
import { BigButton } from "./Bits.jsx";
import { calm } from "./motion.js";
import { IconArrowRight, IconClose, IconUndo } from "./icons.jsx";

const BEATS = ["try", "score", "compare", "learn"];
const BEAT_MS = { try: 1500, score: 3300, compare: 1300, learn: 1700 }; // then the button is live
const RULE_MS = 1050; // one rule hands out its points
const FAST_MS = 7000; // 499 iterations in one go
const OUT_MS = 340; // training.css: gym-out

// One colour per move, the same on the posts and the dots (checked with the
// data-viz palette validator on this background, all pairs).
const COLORS = ["#b9b1a4", "#2f7fe0", "#eda100", "#5b3fc0", "#e0559b"];

const OPT = OPTIMIZATIONS[0];
const RIGHT = Object.fromEntries(OPT.questions.map((q) => [q.id, q.options.a.correct ? "a" : "b"]));
const one = (x) => x.toFixed(1);

// Every dot falls in at its own moment.
const DROPS = (() => { const r = randomFrom(5); return Array.from({ length: HERD }, () => Math.round(r() * 620)); })();

// A tag with the points, from a rule to a post.
function toss(layer, from, to, text, delay) {
  if (!layer || !from || !to || calm()) return;
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const base = layer.getBoundingClientRect();
  const el = document.createElement("span");
  el.className = "toss";
  el.textContent = text;
  el.setAttribute("aria-hidden", "true");
  el.style.left = `${a.right - 30 - base.left}px`;
  el.style.top = `${a.top + a.height / 2 - base.top}px`;
  layer.appendChild(el);
  const dx = b.left + b.width / 2 - (a.right - 30);
  const dy = b.top - (a.top + a.height / 2);
  const anim = el.animate([
    { transform: "translate(-50%, -50%) scale(0.4)", opacity: 0 },
    { transform: "translate(-50%, -50%) scale(1)", opacity: 1, offset: 0.16 },
    { transform: `translate(calc(-50% + ${dx * 0.6}px), calc(-50% + ${dy * 0.6 - 70}px)) scale(1.05)`, opacity: 1, offset: 0.6 },
    { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.8)`, opacity: 0.4 },
  ], { duration: RULE_MS * 0.62, delay, easing: "ease-in-out", fill: "both" });
  anim.onfinish = () => el.remove();
  anim.oncancel = () => el.remove();
}

export default function Training({ onExit }) {
  const plan = useMemo(() => planFor(OPT.id, null), []);
  const history = useMemo(() => runPPO(plan), [plan]);
  const top = plan.moves[plan.target].total;

  const [beat, setBeat] = useState({ step: "try", n: 0 }); // `n`: the same beat once more
  const [round, setRound] = useState(0); // the policy on show: index into history
  const [seats, setSeats] = useState(() => seat(history[0].probs)); // the move of each of the 100
  const [given, setGiven] = useState(0); // rules that have given their points
  const [turn, setTurn] = useState(-1); // ...and the one that is giving now
  const [armed, setArmed] = useState(false); // the beat has said its piece: the button is live
  const [leaving, setLeaving] = useState(false);
  const root = useRef(null);
  const { step } = beat;

  const show = useCallback((i) => {
    setRound(i);
    setSeats((now) => seat(history[i].probs, now));
  }, [history]);
  const go = useCallback((to) => { setArmed(false); setBeat((b) => ({ step: to, n: b.n + 1 })); }, []);

  useEffect(() => {
    const timers = [];
    const later = (ms, f) => timers.push(setTimeout(f, ms));
    let run = 0;
    setTurn(-1);
    if (BEATS.includes(step)) {
      show(0);
      setGiven(step === "compare" || step === "learn" ? 3 : 0);
      later(BEAT_MS[step], () => setArmed(true));
    }
    if (step === "try") sfx.reveal();
    if (step === "score") {
      OPT.questions.forEach((q, j) => {
        later(j * RULE_MS, () => {
          setTurn(j);
          const from = root.current?.querySelectorAll(".judge")[j];
          const posts = root.current?.querySelectorAll(".lane-post");
          plan.moves.forEach((m, k) => {
            if (m.points[q.id]) toss(root.current, from, posts?.[k], `+${m.points[q.id]}`, k * 60);
          });
        });
        later(j * RULE_MS + (calm() ? 0 : RULE_MS * 0.66), () => { setGiven(j + 1); sfx.points(j); });
      });
      later(3 * RULE_MS, () => setTurn(-1));
    }
    if (step === "compare") sfx.reveal();
    if (step === "learn") later(650, () => { show(1); sfx.learn(); });
    if (step === "fast") {
      setGiven(3);
      const t0 = performance.now();
      const ms = calm() ? 1500 : FAST_MS;
      run = setInterval(() => {
        const p = Math.min(1, (performance.now() - t0) / ms);
        // Slow off the mark (the first rounds are where it learns), then away.
        const i = Math.max(1, Math.round(ITERATIONS * (0.4 * p + 0.6 * p ** 3)));
        show(i);
        sfx.spin(history[i].mean / top);
        if (p === 1) go("done");
      }, 110);
    }
    if (step === "done") { show(ITERATIONS); setGiven(3); setArmed(true); sfx.success(); }
    return () => { timers.forEach(clearTimeout); clearInterval(run); };
  }, [beat, go, history, plan, show, step, top]);

  const exit = () => {
    if (leaving) return;
    sfx.go();
    setLeaving(true);
    setTimeout(onExit, OUT_MS);
  };
  const press = () => {
    if (!armed) return;
    sfx.go();
    const i = BEATS.indexOf(step);
    go(i === BEATS.length - 1 ? "fast" : BEATS[i + 1]);
  };
  const again = (to) => () => { sfx.flip(); go(to); };

  const { probs, mean } = history[round];
  const measured = step === "compare" || step === "learn" || step === "fast" || step === "done"; // the line is there
  const counts = plan.moves.map((_, k) => seats.filter((x) => x === k).length);
  const words = step === "done" ? TRAIN.done(counts[plan.target], plan.moves[plan.target].name) : TRAIN[step];
  // The place of each dot in its pen: in the order of the herd.
  const taken = plan.moves.map(() => 0);
  const spots = seats.map((k) => [k, taken[k]++]);

  return (
    <div className={`gym step-${step}${leaving ? " is-leaving" : ""}`} ref={root} inert={leaving}>
      <header className="gym-top">
        <p className="gym-name"><strong>{TRAIN.name}</strong><span>{TRAIN.about}</span></p>
        <ol className="beats" aria-label="每一遍的四步，点一下可以再看">
          {BEATS.map((b, i) => (
            <li key={b} className={`beat${step === b ? " is-on" : ""}`} style={{ "--i": i }}>
              <button type="button" onClick={again(b)} disabled={step === "fast"} aria-current={step === b ? "step" : undefined}>
                <span className="beat-n">{i + 1}</span>{TRAIN.steps[b]}
              </button>
            </li>
          ))}
        </ol>
        <p className="gym-count">第 <b>{Math.min(ITERATIONS, Math.max(1, round))}</b> 遍</p>
        <button type="button" className="gym-x" aria-label="回到成绩单" onClick={exit}><IconClose size={24} /></button>
      </header>

      <div className="gym-main">
        <section className="judges" aria-label="规则">
          <h2 className="gym-h">3 条规则</h2>
          {OPT.questions.map((q, j) => (
            <div key={q.id} className={`judge${turn === j ? " is-on" : ""}`}>
              <ImageSlot path={optionImage(OPT.id, q.id, RIGHT[q.id])} crop={1.5} />
              <p>{q.options[RIGHT[q.id]].text}</p>
            </div>
          ))}
        </section>

        <section className={`field${measured ? " is-measured" : ""}`}>
          <div className="lanes">
            {plan.moves.map((m, k) => {
              const points = OPT.questions.slice(0, given).reduce((acc, q) => acc + m.points[q.id], 0);
              const up = m.total > mean;
              return (
                <div key={m.name} className={`lane${measured ? (up ? " is-up" : " is-down") : ""}`} style={{ "--c": COLORS[k], "--v": points / top }}>
                  <div className="lane-duck"><Duck duck={m.duck} act /></div>
                  <div className="lane-post"><b>{given ? `${points} 分` : ""}</b></div>
                </div>
              );
            })}
            <div className="avg" style={{ "--v": mean / top }}><span>平均 <b>{one(mean)}</b> 分</span></div>
          </div>
          <div className="pens">
            {plan.moves.map((m, k) => (
              <div key={m.name} className={`pen${step === "learn" && round === 1 ? (probs[k] > history[0].probs[k] ? " is-more" : " is-less") : ""}`} style={{ "--c": COLORS[k] }}>
                <strong className="pen-name">{m.name}</strong>
                <span className="pen-yard" />
                <span className="pen-n"><i aria-hidden="true" /><b>{step === "learn" && round === 1 ? one(probs[k] * 100) : counts[k]}</b> 只</span>
              </div>
            ))}
            <div className="herd" aria-hidden="true" key={step === "try" ? `try-${beat.n}` : "herd"}>
              {spots.map(([k, i], d) => (
                <i key={d} style={{ "--k": k, "--col": i % 10, "--row": Math.floor(i / 10), "--c": COLORS[k], "--d": `${DROPS[d]}ms` }} />
              ))}
            </div>
          </div>
        </section>
      </div>

      <footer className="gym-say">
        <div className="gym-face"><ImageSlot path={mascotImage(step === "done" ? "success" : "training")} crop={1} /></div>
        <div className="gym-words" key={words.title} role="status">
          <p className="gym-title">{words.title}</p>
          <p className="gym-text">{words.text}</p>
          <p className="gym-fact">{(step === "done" && TRAIN_FACT) || TRAIN.note}</p>
        </div>
        {step !== "fast" && (
          <div className={`gym-go${armed ? " is-armed" : ""}`}>
            <button type="button" className="gym-again" onClick={again(step === "done" ? "try" : step)} disabled={!armed}>
              <IconUndo size={20} />{step === "done" ? TRAIN.again : TRAIN.replay}
            </button>
            <div inert={!armed}>
              <BigButton onClick={step === "done" ? exit : press} pulse icon={<IconArrowRight />}>{step === "done" ? TRAIN.exit : TRAIN[step].next}</BigButton>
            </div>
          </div>
        )}
      </footer>
    </div>
  );
}
