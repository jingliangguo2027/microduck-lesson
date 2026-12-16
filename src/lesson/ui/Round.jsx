// One round on one screen: the duck on the left with the student's policy cards
// under it, the lesson on the right, from "what is wrong with it?" to "solved".
// What was found stays; what MATTERS changes place:
//
//   explore   the PROBLEM comes first. The student taps what they saw; each
//   choose    find becomes a module "问题 N" (picture, name, what it looks
//             like), the bubbles that are left move down. Then the modules
//             open one after the other and ask for a reward rule, which takes
//             its place beside the problem;
//   training  } the training show covers all this (TrainShow.jsx) and ends
//   trained   } with a policy card;
//   reveal    the RULE comes first: three big rule cards, the problem is a
//             line under each. The student points at the one with the loophole;
//   success   the same three cards, ticked: what each rule solved. Each can be
//             turned round to its other rule - and trained with it, to see. The
//             student drives the new duck, the cards shrink to one line and
//             "explore" goes on below it: what is wrong with it NOW?
//
// The guide card on top is the only voice (guide.js). The sim card has none:
// it lights up what the guide is talking about.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useGame } from "../../store.js";
import {
  DUCKS, STATES, OPTIMIZATIONS, BAD_DUCKS, bubblesFor, SAY, SHOW_OTHER_DUCKS, LOCKED,
} from "../lessonData.js";
import { LAST_STATE, lastWon, roundIdx, allSpotted, allPicked, nextOpen, deckFor, duckKeyFor } from "../lessonMachine.js";
import { guideFor, fallMatters } from "../guide.js";
import { sfx } from "../sfx.js";
import ImageSlot, { optionImage, problemImage, wrongImage, duckImage, mascotImage } from "./ImageSlot.jsx";
import { DuckChip, DPad, StageButtons } from "./StageHud.jsx";
import { BigButton } from "./Bits.jsx";
import { Deck, PolicyCard } from "./Cards.jsx";
import { useGlide, useFoldHeight, flyFrom, bringIntoView, calm } from "./motion.js";
import {
  IconCheck, IconCross, IconArrowRight, IconUndo, IconPlay, IconStar, IconSwap,
} from "./icons.jsx";

const PIC = 4 / 3; // pictures of problems and ducks in a module
const THUMB = 10 / 7; // pictures of rules

// How much room the window's height leaves.
function useMedia(query) {
  const [hit, setHit] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query);
    const sync = () => setHit(m.matches);
    m.addEventListener("change", sync);
    return () => m.removeEventListener("change", sync);
  }, [query]);
  return hit;
}

// ── the guide ──────────────────────────────────────────────────────────
// `alone`: nothing else on this side yet - it fills the place, then makes room.
function Guide({ guide, poke, alone }) {
  const { face, tone, title, text, at } = guide;
  const path = face.duck ? duckImage(face.duck) : mascotImage(face.mascot);
  return (
    <header className={`guide tone-${tone} at-${at}${face.duck ? " is-duck" : ""}${alone ? " is-alone" : ""}`}>
      <div className="guide-face" key={path}><ImageSlot path={path} crop={1} /></div>
      {/* keyed by what it says: new words come in, the card stays put */}
      <div className={`guide-words${tone === "no" || poke ? " is-shake" : ""}`} key={`${title}${text}${poke}`} role="status">
        <h1 className="guide-title">{title}</h1>
        {text && <p className="guide-text">{text}</p>}
      </div>
    </header>
  );
}

// ── a problem module ───────────────────────────────────────────────────
// Opens under a module's head; keeps its content while it closes.
function Fold({ id, children }) {
  const [mounted, setMounted] = useState(!!id);
  const kept = useRef(null);
  if (id) kept.current = { id, children };
  if (id && !mounted) setMounted(true);
  const box = useFoldHeight(id, useCallback(() => setMounted(false), []));
  const shown = id || mounted ? kept.current : null;
  // Once it is open, all of its module has to be on screen (a short window
  // scrolls; the sticky button covers the last rows).
  useEffect(() => {
    if (!id) return undefined;
    const t = setTimeout(() => bringIntoView(box.current?.closest(".prob")), 380);
    return () => clearTimeout(t);
  }, [id, box]);
  return (
    <div className="fold" ref={box} inert={!id}>
      {shown && <div className="fold-in" key={shown.id}>{shown.children}</div>}
    </div>
  );
}

// The rule a problem was given, in its place beside the problem. `flight`: the
// option card it was picked from - it travels here from there.
function RuleChip({ opt, q, optionKey, flight, onClick }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const f = flight.current;
    if (f?.id !== q.id) return;
    flight.current = null;
    flyFrom(ref.current, f.rect);
  }, [flight, q.id, optionKey]);
  return (
    <button
      ref={ref} type="button" className="chip" onClick={onClick} aria-expanded={false}
      aria-label={`问题“${q.fixes}”的规则：${q.options[optionKey].text}。点一下换一条`}
    >
      <span className="chip-pic"><ImageSlot path={optionImage(opt.id, q.id, optionKey)} crop={THUMB} /></span>
      <span className="chip-words">
        <span className="chip-label">规则</span>
        <span className="chip-text">{q.options[optionKey].text}</span>
      </span>
      <span className="chip-swap"><IconSwap size={20} /></span>
    </button>
  );
}

// One of the two rules on offer. The words are drawn inside the picture too,
// but too small to read here: they are printed next to it.
function OptionCard({ opt, q, optionKey, selected, tried, onPick }) {
  const [bump, setBump] = useState(0);
  const press = (e) => {
    if (tried) { sfx.deny(); setBump((n) => n + 1); return; }
    onPick(optionKey, e.currentTarget);
  };
  return (
    <button
      type="button" key={bump}
      className={`opt${selected ? " is-selected" : ""}${tried ? " is-tried" : ""}${bump ? " is-shake" : ""}`}
      aria-pressed={selected} aria-disabled={tried} onClick={press}
    >
      <ImageSlot path={optionImage(opt.id, q.id, optionKey)} crop={THUMB} />
      <span className="opt-text">
        {q.options[optionKey].text}
        {tried && <span className="opt-tried"><IconCross size={15} sw={4} />试过了，不行</span>}
      </span>
    </button>
  );
}

function BadDuck({ duck }) {
  return (
    <div className="bad">
      <div className="bad-pic"><ImageSlot path={wrongImage(duck)} alt={DUCKS[duck].name} crop={PIC} /></div>
      <div className="bad-words">
        <strong>{DUCKS[duck].name}</strong>
        <p>{DUCKS[duck].why}</p>
      </div>
    </div>
  );
}

const PICK_MS = 420; // the picked rule is on its way: then the next module opens
// Children double-click. Whatever has just moved under the pointer (the next
// bubble, a fold that opened, the next step's button) takes no tap for a beat.
const ARM_MS = 400;
// How long "solved" stays: at least this long after the first key press, and
// at least this long in all.
const AFTER_PRESS_MS = 1300;
const READ_MS = 3200;

function Problems({ state, dispatch, driven, onReply }) {
  const { phase } = state;
  const choosing = phase !== "explore"; // and while it trains, under the show
  const idx = roundIdx(state);
  const opt = OPTIMIZATIONS[idx];
  const problems = STATES[idx].problems;
  const root = useRef(null);
  const take = useGlide(root);
  const flight = useRef(null); // { id, rect }: a rule on its way to its place
  const timer = useRef(null);
  const openedAt = useRef(0); // when things last moved
  const settled = () => performance.now() - openedAt.current >= ARM_MS;
  const [openId, setOpenId] = useState(() => (phase === "choose" ? nextOpen(state) : null)); // the module asking for a rule
  const [missed, setMissed] = useState([]); // decoys tapped
  useEffect(() => () => clearTimeout(timer.current), []);

  const open = (id) => {
    clearTimeout(timer.current);
    openedAt.current = performance.now();
    setOpenId(id);
  };
  // Choosing starts with the first problem that has no rule.
  const [entered, setEntered] = useState(phase);
  if (entered !== phase) {
    setEntered(phase);
    take(); // the line of solved problems above leaves: the modules glide up
    setOpenId(phase === "choose" ? nextOpen(state) : null);
  }
  useEffect(() => { openedAt.current = performance.now(); }, [phase, openId]);

  // ── bubbles ──
  const bubbles = useMemo(() => bubblesFor(idx), [idx]);
  const left = bubbles.filter((b) => !state.spotted.includes(b.questionId) && !missed.includes(b.text));
  const tap = (b) => {
    if (!settled()) return;
    openedAt.current = performance.now();
    if (!b.correct) {
      sfx.deny();
      take({ [`b:${b.text}`]: "shrug" });
      setMissed([...missed, b.text]);
      onReply({ ok: false, title: SAY.notThat(b.text), text: b.say });
      return;
    }
    const n = problems.length - state.spotted.length - 1;
    if (n) sfx.reveal(); else sfx.success();
    take({ [`b:${b.text}`]: { land: `[data-land="${b.questionId}"]` } });
    dispatch({ type: "SPOT", questionId: b.questionId });
    onReply(n ? { ok: true, ...SAY.left(b.say, n) } : null);
  };

  // ── rules ──
  const pick = (q, optionKey, card) => {
    if (!settled()) return;
    sfx.pick();
    const same = state.picks[q.id] === optionKey;
    const rect = card.getBoundingClientRect();
    dispatch({ type: "PICK", questionId: q.id, optionKey });
    const next = state.spotted.find((id) => id !== q.id && !state.picks[id]) ?? null;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      flight.current = { id: q.id, rect }; // the module closes: the rule goes to its place
      open(next);
    }, same ? 0 : PICK_MS);
  };

  const module = (id, i) => {
    const q = opt.questions.find((x) => x.id === id);
    const picked = state.picks[id];
    const tried = state.disabled[id] ?? {};
    const isOpen = choosing && openId === id;
    const toggle = () => {
      if (!settled()) return;
      sfx.flip();
      open(isOpen ? null : id);
    };
    let slot = null;
    if (choosing && !isOpen) {
      slot = picked ? <RuleChip opt={opt} q={q} optionKey={picked} flight={flight} onClick={toggle} />
        : <button type="button" className="chip is-empty" aria-expanded={false} onClick={toggle}>等一条规则</button>;
    }
    return (
      <li key={id} className={`prob${isOpen ? " is-open" : ""}`} data-glide={`m:${id}`} style={{ "--i": i }}>
        <div className={`prob-head${slot ? " has-slot" : ""}`}>
          <div className="prob-pic"><ImageSlot path={problemImage(opt.id, id)} caption={q.fixes} crop={PIC} /></div>
          <div className="prob-text">
            <p className="prob-tag">问题 {i + 1}</p>
            <h2 className="prob-name" data-land={id}>{q.fixes}</h2>
            <p className="prob-desc">{problems.find((p) => p.text === q.fixes).desc}</p>
          </div>
          {slot}
        </div>
        <Fold id={isOpen ? "options" : null}>
          {isOpen && (
            <>
              <p className="ask">{q.ask}</p>
              <div className="opts">
                {["a", "b"].map((k) => (
                  <OptionCard
                    key={k} opt={opt} q={q} optionKey={k} selected={picked === k} tried={!!tried[k]}
                    onPick={(key, card) => pick(q, key, card)}
                  />
                ))}
              </div>
            </>
          )}
        </Fold>
      </li>
    );
  };

  return (
    <div className="probs-wrap" ref={root}>
      {state.spotted.length > 0 && <ol className="probs">{state.spotted.map(module)}</ol>}
      {phase === "explore" && driven && !allSpotted(state) && (
        <div className="bubbles">
          {left.map((b) => (
            <button
              key={b.text} type="button" className="bubble" data-glide={`b:${b.text}`}
              style={{ "--i": bubbles.indexOf(b) }} onClick={() => tap(b)}
            >
              {b.text}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── after a training: the rules take the stage ─────────────────────────
// A rule of two short halves breaks at its comma, never in the middle of a word.
function RuleWords({ text }) {
  const halves = text.split(/(?<=，)/);
  if (halves.length !== 2 || halves.some((h) => h.length > 9)) return text;
  return halves.map((h) => <span key={h} style={{ display: "inline-block" }}>{h}</span>);
}

// As much picture as the window has room for.
function useRuleCrop() {
  const low = useMedia("(max-height: 759px)");
  const high = useMedia("(min-height: 860px)");
  return low ? 1.7 : high ? 1.16 : THUMB;
}

function RuleFace({ opt, q, optionKey, crop, children = null }) {
  return (
    <>
      <span className="rule-pic"><ImageSlot path={optionImage(opt.id, q.id, optionKey)} crop={crop} /></span>
      <strong className="rule-text"><RuleWords text={q.options[optionKey].text} /></strong>
      {children}
    </>
  );
}

// Which of the three has the loophole?
function RuleBoard({ state, dispatch, onReply }) {
  const { found } = state;
  const opt = OPTIMIZATIONS[roundIdx(state)];
  const crop = useRuleCrop();
  const [cleared, setCleared] = useState([]); // rules pointed at wrongly
  const bornAt = useRef(performance.now());

  const guess = (q) => {
    if (found || performance.now() - bornAt.current < ARM_MS) return;
    if (q.id === state.result.questionId) {
      sfx.thud();
      sfx.reveal();
      onReply(null);
      dispatch({ type: "FOUND", questionId: q.id });
      return;
    }
    sfx.deny();
    if (!cleared.includes(q.id)) setCleared([...cleared, q.id]);
    onReply({ ok: false, ...SAY.notThisRule(DUCKS[state.result.duck].name) });
  };

  const card = (id, i) => {
    const q = opt.questions.find((x) => x.id === id);
    const key = state.picks[id];
    const culprit = found && state.result.questionId === id;
    const out = cleared.includes(id);
    const cls = culprit ? " is-culprit" : found ? " is-rest" : out ? " is-cleared" : "";
    return (
      <li key={id} className={`rule${cls}`} style={{ "--i": i }}>
        <button type="button" className="rule-card" onClick={() => guess(q)} disabled={found} aria-label={`是这条吗：${q.options[key].text}`}>
          <RuleFace opt={opt} q={q} optionKey={key} crop={crop}><span className="rule-for">为了解决“{q.fixes}”</span></RuleFace>
          {culprit && <span className="rule-stamp">漏洞！</span>}
          {out && !found && <span className="rule-out"><IconCross size={17} sw={4} />不是它</span>}
        </button>
      </li>
    );
  };

  return (
    <div className="board-rules">
      <h2 className="rules-title">你定的 3 条规则</h2>
      <ol className="rules">{state.spotted.map(card)}</ol>
      <Fold id={found ? "why" : null}>{found && <BadDuck duck={state.result.duck} />}</Fold>
    </div>
  );
}

// ── a round that is won: what each rule solved ─────────────────────────
// First the three rules, big, each with the problem it solved. Once the new
// duck has been driven (`compact`) they shrink to one line and make room for
// what is wrong with it NOW, on the same page. The line opens again
// (`onLook`), for whoever wants to go back on a rule and see what it breeds.
// `won`: { optId, picks, spotted }. `alt`: the bad duck on stage, when the
// student has sent one there.
function SolvedBoard({ won, seen, compact, onLook, alt, onPlay, onLab }) {
  const opt = OPTIMIZATIONS.find((o) => o.id === won.optId);
  const crop = useRuleCrop();
  const root = useRef(null);
  const [turned, setTurned] = useState(null); // the card that shows its other rule
  // A funny duck of this round on stage: its rule comes to the front.
  const [shown, setShown] = useState(null);
  if (shown !== alt) {
    setShown(alt);
    const b = BAD_DUCKS.find((x) => x.duck === alt && x.optId === opt.id);
    if (b) setTurned(b.questionId);
  }

  // Card and line are the same three things: each travels from where it was.
  // The old layout is still in the page while the new one is being rendered.
  const was = useRef({ compact, rects: null });
  if (was.current.compact !== compact) {
    const rects = new Map();
    for (const el of root.current?.querySelectorAll("[data-won]") ?? []) rects.set(el.dataset.won, el.getBoundingClientRect());
    was.current = { compact, rects };
  }
  useLayoutEffect(() => {
    const { rects } = was.current;
    if (!rects) return;
    was.current.rects = null;
    for (const el of root.current.querySelectorAll("[data-won]")) flyFrom(el, rects.get(el.dataset.won), { duration: 620 });
  }, [compact]);

  const look = (on) => () => { sfx.flip(); if (!on) setTurned(null); onLook(on); };

  if (compact) {
    return (
      <div className="solved" ref={root}>
        <h2 className="solved-title">{SAY.solvedShort}</h2>
        <ul className="solved-list">
          {won.spotted.map((id) => {
            const q = opt.questions.find((x) => x.id === id);
            return (
              <li key={id} className="solved-one" data-won={id} title={q.options[won.picks[id]].text}>
                <span className="solved-pic"><ImageSlot path={optionImage(opt.id, id, won.picks[id])} crop={THUMB} /></span>
                <IconCheck size={17} sw={4} /><span className="solved-name">{q.fixes}</span>
              </li>
            );
          })}
        </ul>
        {SHOW_OTHER_DUCKS && (
          <button type="button" className="solved-look" onClick={look(true)} aria-label="换一条规则试试"><IconSwap size={20} /><span>换规则</span></button>
        )}
      </div>
    );
  }

  const card = (id, i) => {
    const q = opt.questions.find((x) => x.id === id);
    const b = BAD_DUCKS.find((x) => x.optId === opt.id && x.questionId === id);
    const known = seen.includes(b.duck);
    const flip = (to) => () => { sfx.flip(); setTurned(to); };
    const isTurned = turned === id;
    return (
      <li key={id} className={`rule is-won${isTurned ? " is-turned" : ""}${alt === b.duck ? " is-live" : ""}`} data-won={id} style={{ "--i": i }}>
        <div className="rule-flip">
          <div className="rule-card is-front" inert={isTurned}>
            <RuleFace opt={opt} q={q} optionKey={won.picks[id]} crop={crop}>
              <span className="rule-for"><IconCheck size={17} sw={4} />解决了“{q.fixes}”</span>
            </RuleFace>
            {SHOW_OTHER_DUCKS && (
              <button type="button" className="rule-btn" onClick={flip(id)}><IconSwap size={20} />换一条试试</button>
            )}
          </div>
          {SHOW_OTHER_DUCKS && (
            <div className="rule-card is-rear" inert={!isTurned}>
              <RuleFace opt={opt} q={q} optionKey={b.optionKey} crop={crop}>
                <span className="rule-for is-other">另一条规则</span>
              </RuleFace>
              {known ? (
                <button type="button" className="rule-btn is-known" onClick={() => onPlay(alt === b.duck ? null : b.duck)}>
                  <span className="rule-mini"><PolicyCard duck={b.duck} /></span>{alt === b.duck ? "换回现在的" : `派${DUCKS[b.duck].name}上场`}
                </button>
              ) : (
                <button type="button" className="rule-btn is-go" onClick={() => onLab(b.duck)}><IconPlay size={18} />用它训练看看</button>
              )}
              <button type="button" className="rule-back" aria-label="翻回原来的规则" onClick={flip(null)}><IconUndo size={20} /></button>
            </div>
          )}
        </div>
      </li>
    );
  };

  return (
    <div className={`board-rules${onLook ? " is-again" : ""}`} ref={root}>
      <div className="rules-head">
        <h2 className="rules-title">{SAY.solvedRules}</h2>
        {onLook && <button type="button" className="solved-look" onClick={look(false)}><IconUndo size={20} />回去找新问题</button>}
      </div>
      <ol className="rules">{won.spotted.map(card)}</ol>
    </div>
  );
}

// ── the last duck ──────────────────────────────────────────────────────
// Nothing is wrong with it: three things to try instead. Ticked by what the
// student PRESSED (walk, turn, let go), like `driven`.
const LAP = [
  { id: "walk", text: "走几步" },
  { id: "turn", text: "转个弯" },
  { id: "stop", text: "松手，看它停下" },
];
// Counted from the moment the last duck is on stage (`on`), so that what was
// pressed while its rules were still on the page is ticked when the list comes.
function useLap(on) {
  const held = useGame((s) => s.lessonHeld);
  const locked = useGame((s) => s.lessonInputLocked);
  const [done, setDone] = useState({ walk: false, turn: false, stop: false });
  const moved = useRef(false);
  useEffect(() => {
    if (!on || locked) return;
    const walking = held.fwd || held.back;
    const turning = held.turnl || held.turnr;
    if (walking || turning) moved.current = true;
    const next = {
      walk: done.walk || walking,
      turn: done.turn || turning,
      stop: done.stop || (moved.current && !walking && !turning),
    };
    if (next.walk === done.walk && next.turn === done.turn && next.stop === done.stop) return;
    sfx.tick();
    setDone(next);
  }, [on, held, locked, done]);
  return done;
}
function VictoryLap({ done }) {
  return (
    <ul className="lap">
      {LAP.map((item) => (
        <li key={item.id} className={done[item.id] ? "is-done" : ""}>
          <span className="lap-mark">{done[item.id] && <IconCheck size={18} sw={3.6} />}</span>
          {item.text}
        </li>
      ))}
    </ul>
  );
}

// ── the one button ─────────────────────────────────────────────────────
// It shows up when there is a next step, where the student has just been
// tapping.
function NextStep({ state, dispatch, lapDone }) {
  const { phase } = state;
  const last = state.stateIdx === LAST_STATE;
  const bornAt = useRef(0);
  useEffect(() => { bornAt.current = performance.now(); }, [phase, state.stateIdx]);
  const go = (type, sound = sfx.go) => () => {
    if (performance.now() - bornAt.current < ARM_MS) return;
    sound();
    dispatch({ type });
  };
  let body = null;
  if (phase === "explore" && last) {
    // Open from the start (the lesson never waits for the duck), but it calls
    // for attention only once the three things to try are ticked.
    body = <BigButton onClick={go("FINISH")} pulse={lapDone} icon={<IconStar />}>看看我的成绩单</BigButton>;
  } else if (phase === "explore" && allSpotted(state)) {
    body = <BigButton onClick={go("FIX")} pulse icon={<IconArrowRight />}>用奖励去训练它！</BigButton>;
  } else if (phase !== "explore" && phase !== "reveal" && phase !== "success" && allPicked(state)) {
    body = <BigButton onClick={go("TRAIN")} pulse icon={<IconPlay />}>开始训练</BigButton>;
  } else if (phase === "reveal" && state.found) {
    body = <BigButton onClick={go("UNDO", sfx.undo)} pulse icon={<IconUndo />}>撤销这条，重新选</BigButton>;
  }
  if (!body) return null;
  return <footer className="next" key={`${phase}-${last}`}>{body}</footer>;
}

// A locked card was tapped: what wins it answers with a hop - the button if it
// is there, else whatever the student has to do first.
const WAY = {
  explore: [".next .bigbtn", ".bubbles", ".guide"],
  choose: [".next .bigbtn", ".prob.is-open", ".prob"],
  reveal: [".next .bigbtn", ".rules"],
  success: [".rule:not(.is-turned) .is-front .rule-btn"],
};
function showTheWay(phase) {
  const here = (WAY[phase] ?? []).map((sel) => [...document.querySelectorAll(`.meet-text ${sel}`)]).find((els) => els.length) ?? [];
  if (calm()) return;
  here.forEach((el, i) => el.animate(
    [{ transform: "none" }, { transform: "scale(1.06) translateY(-5px)" }, { transform: "scale(0.98)" }, { transform: "scale(1.03) translateY(-3px)" }, { transform: "none" }],
    { duration: 720, delay: 120 + i * 90, easing: "ease-in-out" },
  ));
}

// `cardRef`: the window onto the duck (the camera is aimed at its middle).
// `ready`: this round's first duck is on the stage. `moves`: direction presses
// so far. `alt`: the duck of another card, sent on stage by the student.
// `arrive`: the card just won, on its way to the hand.
export default function Round({
  state, dispatch, cardRef, ready, driven, fallen, moves, alt, onPlay, onLab, arrive,
}) {
  const { phase } = state;
  const here = `${phase}-${state.round}`;
  const last = state.stateIdx === LAST_STATE;
  const lap = useLap(last && !alt && ready && (phase === "success" || phase === "explore"));
  const lapDone = lap.walk && lap.turn && lap.stop;
  // The answer to the last tap. It belongs to the phase it was given in, and
  // newer news (the duck has fallen, another duck is on stage) replaces it.
  const [said, setSaid] = useState(null);
  const reply = said?.here === here ? said : null;
  const onReply = useCallback((r) => setSaid(r && { ...r, here }), [here]);
  const matters = fallMatters(state) && !alt;
  useEffect(() => { if ((fallen && matters) || alt) setSaid(null); }, [fallen, matters, alt]);
  useEffect(() => { if (driven && phase === "explore" && state.stateIdx < LAST_STATE) sfx.reveal(); }, [driven, phase, state.stateIdx]);

  // A called duck is the talk of the page until the lesson goes on.
  const talk = useRef({ alt: null, state, on: false });
  if (talk.current.alt !== alt) talk.current = { alt, state, on: !!alt };
  else if (talk.current.state !== state) talk.current = { alt, state, on: false };
  const guide = guideFor(state, { driven, fallen: fallen && !alt, reply, alt: talk.current.on ? alt : null });
  // Pressed a direction while it is lying there: the guide says it again.
  const pressedAt = useRef(moves);
  if (!guide.reset) pressedAt.current = moves;
  const poke = guide.reset ? moves - pressedAt.current : 0;

  const own = duckKeyFor(state);
  const live = alt ?? own;
  const deck = useMemo(() => deckFor(state), [state]);
  const [played, setPlayed] = useState(0); // cards played from the hand
  const asked = guide.at === "sim";
  const won = lastWon(state);

  // From "solved" to "what is wrong with it now?" without a button: the student
  // is asked to drive the new duck, and a moment after the first press (long
  // enough to have read the three cards) the page moves on by itself.
  const [look, setLook] = useState(null); // the line of solved problems is open again: in which step
  const looking = !!won && look === here;
  const shownAt = useRef(0);
  useEffect(() => { if (phase === "success" && ready) shownAt.current = performance.now(); }, [phase, ready]);
  const turning = phase === "success" && ready && driven && !alt && !state.lab;
  useEffect(() => {
    if (!turning) return undefined;
    const wait = Math.max(AFTER_PRESS_MS, READ_MS - (performance.now() - shownAt.current));
    const id = setTimeout(() => dispatch({ type: "CONTINUE" }), wait);
    return () => clearTimeout(id);
  }, [turning, dispatch]);
  const column = useRef(null);
  useEffect(() => { column.current.scrollTop = 0; }, [phase]);

  return (
    <div className="meet">
      <div className="stagecol">
        {/* A window in the sheet: the duck shows through, with its own controls. */}
        <div className={`simcard${asked ? " is-asked" : ""}`} ref={cardRef}>
          {/* Paper over the window until the duck of this page is on the stage,
              then it clears: no stale frame, no dark flash. */}
          <div className={`simcard-cover${ready ? " is-open" : ""}`} />
          {played > 0 && <div className="simcard-flash" key={played} />}
          <div className="simcard-top">
            {live && <DuckChip text={DUCKS[live].name} tone={DUCKS[live].why ? "warn" : "normal"} />}
            {alt && own && <button type="button" className="backchip" onClick={() => { sfx.flip(); onPlay(null); }}><IconUndo size={18} />换回{DUCKS[own].name}</button>}
          </div>
          <div className="simcard-bottom">
            <DPad locked={false} nudge={asked && !driven && !guide.reset} />
            <StageButtons showReset fallen={guide.reset} mute={false} />
          </div>
        </div>
        <Deck
          cards={deck} live={live} own={own} arrive={arrive} hint={LOCKED[phase]}
          onPlay={(duck) => { setPlayed((x) => x + 1); onPlay(duck === own ? null : duck); }}
          onWant={() => showTheWay(phase)}
        />
      </div>
      <div className="meet-text" ref={column}>
        <div className="board">
          <Guide guide={guide} poke={poke} alone={phase === "explore" && !driven && !won} />
          {won && (
            <SolvedBoard
              key={won.optId} won={won} seen={state.seen} compact={phase === "explore" && !looking}
              onLook={phase === "explore" ? (on) => setLook(on ? here : null) : null}
              alt={alt} onPlay={onPlay} onLab={onLab}
            />
          )}
          {phase === "reveal" && <RuleBoard key={here} state={state} dispatch={dispatch} onReply={onReply} />}
          {phase !== "reveal" && phase !== "success" && (
            <div className="below" hidden={looking} key="below">
              {last ? <VictoryLap done={lap} /> : <Problems state={state} dispatch={dispatch} driven={driven} onReply={onReply} />}
            </div>
          )}
          {!looking && <NextStep state={state} dispatch={dispatch} lapDone={lapDone} />}
        </div>
      </div>
    </div>
  );
}
