// Lesson shell ("小鸭子闯关"). The LESSON is the main line; the simulated duck
// is its illustration, never a game of its own:
//
//   view "meet"    a round, from meeting a duck to fixing it, on ONE screen:
//                  the page sheet has a rounded window (the sim card) onto the
//                  duck, the lesson grows beside it (ui/Round.jsx);
//   view "lesson"  the pages around the rounds (welcome, report) cover
//                  everything; the sim rests under them;
//   view "try"     the sheet is away: from the report page the student can go
//                  back to a duck, full screen, with a card that says which.
//
// A training covers all of them with a short show (ui/TrainShow.jsx) that ends
// with a policy card; the sim rests meanwhile and wakes with the new duck on
// stage. From the report page the curious can enter the training ground
// (ui/Training.jsx), which takes one training apart.
//
// This file owns the layout and the side effects of the pure state machine
// (lessonMachine.js): which duck is in the sim, and when the sim rests.
//
// Interaction rules (the audience is children):
//   - one voice: what happens in the sim and what happens in the lesson are
//     answered by the same guide card (guide.js), never by a pop-up;
//   - nothing the student has worked out disappears during a round;
//   - what a rule breeds is only ever learnt by training with it;
//   - at most one primary button per page / card;
//   - nothing waits on the duck: what the page shows depends only on what the
//     student picked or pressed, never on how well the duck did;
//   - the camera always follows the duck; nothing on the stage can be
//     dragged, lost or broken by a stray tap.
import { useEffect, useReducer, useRef, useState } from "react";
import GameCanvas from "../scene/GameCanvas.jsx";
import { useGame, gameApi, bootLog } from "../store.js";
import { DUCKS, STATES, OPTIMIZATIONS, BAD_DUCKS, CARD } from "./lessonData.js";
import { initialState, reduce, duckKeyFor, jobFor } from "./lessonMachine.js";
import { sfx } from "./sfx.js";
import { DuckChip, DPad, StageButtons, LessonTop, FailCover } from "./ui/StageHud.jsx";
import { WelcomePage, FinishedPage, TryCard } from "./ui/Panels.jsx";
import { Confetti } from "./ui/Bits.jsx";
import Round from "./ui/Round.jsx";
import TrainShow from "./ui/TrainShow.jsx";
import Training from "./ui/Training.jsx";
import {
  preloadImage, preloadImages, optionImage, problemImage, wrongImage, mascotImage, stateImage, duckImage,
} from "./ui/ImageSlot.jsx";
import { preloadCutouts } from "./ui/cutout.js";
import "./lesson.css";
import "./round.css";
import "./cards.css";
import "./trainshow.css";
import "./training.css";

const PAUSE_AFTER_MS = 600; // the sheet has finished sliding over the stage
const SHOW_OUT_MS = 340; // the show fades (trainshow.css: gym-out)
const ALL_POLICIES = [...new Set(Object.values(DUCKS).map((d) => d.policy))];
// Debug: ?s=0..3 starts straight at that duck state.
const DEBUG_START = Number(new URLSearchParams(location.search).get("s")) || 0;
const CANVAS_STYLE = { position: "absolute", inset: 0 };
const DUCK_VH = 0.4; // standing duck's height on screen, as a share of the window height
const CARD_DUCK_FRAC = 0.56; // ...and the share of the sim card it may take
const STAGE_DUCK_FRAC = 0.6; // ...or of the free stage beside / above the task card
const BOOT_STEPS = 9; // bootLine milestones game.js reports while loading

// Every picture of the lesson, in the order the student can reach them.
const GUIDE_FACES = ["try", "fall", "huh", "aha", "think", "hello", "training", "success", "retry"];
function lessonArt() {
  const rounds = OPTIMIZATIONS.flatMap((opt, i) => [
    ...(i === 0 ? GUIDE_FACES.map(mascotImage) : []),
    ...opt.questions.map((q) => problemImage(opt.id, q.id)),
    ...opt.questions.flatMap((q) => ["a", "b"].map((k) => optionImage(opt.id, q.id, k))),
    ...BAD_DUCKS.filter((b) => b.optId === opt.id).map((b) => wrongImage(b.duck)),
  ]);
  return [...rounds, mascotImage("champion"), ...STATES.map((st) => stateImage(st.id))];
}

// 0..1 loading progress from the game's boot milestone log.
function useBootProgress(bootDone, ducksReady) {
  const [p, setP] = useState(0);
  useEffect(() => {
    if (bootDone) return undefined;
    const id = setInterval(() => {
      const done = bootLog.filter((e) => !e.raw && e.status !== null).length;
      setP(Math.min(0.9, done / BOOT_STEPS * 0.9));
    }, 150);
    return () => clearInterval(id);
  }, [bootDone]);
  return ducksReady ? 1 : bootDone ? 0.95 : p;
}

// The stage is revealed for the first time: play the entrance once.
function ensureEntrance() {
  if (useGame.getState().entered) return;
  useGame.setState({ entered: true });
  gameApi.startEntrance();
}

export default function LessonApp() {
  const [state, dispatch] = useReducer(reduce, undefined, initialState);
  const bootDone = useGame((s) => s.bootDone);
  const bootFailed = useGame((s) => s.bootFailed);
  const entered = useGame((s) => s.entered);
  const down = useGame((s) => s.lessonFallen);
  const [ducksReady, setDucksReady] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [trainError, setTrainError] = useState(false);
  const [trainTry, setTrainTry] = useState(0);
  const [arrive, setArrive] = useState(null); // the card just won: { duck, rect } where it was shown
  const [lastJob, setLastJob] = useState(null); // the training just over, while it fades
  const [dossier, setDossier] = useState(null); // report page: the bad duck whose story is open
  const [ground, setGround] = useState(false); // report page: the training ground is open
  const [tryout, setTryout] = useState(false); // report page: the student asked to drive the duck full-screen
  const [peek, setPeek] = useState(null); // ...or to see a bad duck another rule breeds (its id)
  const [alt, setAlt] = useState(null); // in a round: the duck of another card, sent on stage: { duck, at: phaseKey }
  const [onStage, setOnStage] = useState(false); // this visit to the stage has its first duck
  const [staged, setStaged] = useState(-1); // the round whose fresh duck is on the stage
  const [paused, setPaused] = useState(false); // sim at rest under the sheet
  const moves = useGame((s) => s.lessonMoves); // direction presses that reached the duck
  const progress = useBootProgress(bootDone, ducksReady);
  const failed = bootFailed || loadFailed;
  const ready = ducksReady && !failed;
  const { phase } = state;
  // Only this round's own duck counts: the one before it may still be lying
  // there for a frame or two while the new one is put down.
  const fallen = down && staged === state.round;
  const stageRef = useRef(null);
  const cardRef = useRef(null);

  const inRound = phase !== "welcome" && phase !== "finished";
  const view = inRound ? "meet" : tryout || peek ? "try" : "lesson";
  const job = jobFor(state);
  const training = !!job;
  const phaseKey = `${phase}-${state.round}`;
  // A duck sent on stage from another card leaves with the step it was called in.
  const shownAlt = alt && alt.at === phaseKey ? alt.duck : null;
  // Has the student pressed a direction since this duck came on stage? (An input
  // event, not a judgement of what the duck did with it.) Only presses that
  // reached the duck this step is about count.
  // Counted per `round`: from "solved" to "what is wrong now?" it is one duck.
  const presses = useRef({ round: -1, driven: false, moves: 0 });
  if (presses.current.round !== state.round) presses.current = { round: state.round, driven: false, moves };
  if (moves > presses.current.moves) {
    presses.current.moves = moves;
    if (!shownAlt) presses.current.driven = true;
  }
  const { driven } = presses.current;

  // Dev server only: automated checks read and drive the lesson through this
  // (like window.rl for the sim).
  useEffect(() => {
    if (import.meta.env.DEV) window.__lesson = { state, dispatch };
  }, [state]);

  // Keep the duck centred in the area it is shown in: the sim card during a
  // round, else the free stage beside the task card (the canvas itself always
  // runs full-bleed underneath).
  useEffect(() => {
    if (!bootDone) return undefined;
    const card = view === "meet" ? cardRef.current : null;
    const el = card || stageRef.current;
    const sync = () => {
      const r = el.getBoundingClientRect();
      const W = window.innerWidth;
      const H = window.innerHeight;
      const narrow = W < 900 || H <= 520; // same test as lesson.css's narrow layout
      if (!card) {
        // On a narrow screen the stage is the strip above the task card:
        // the duck shrinks to fit it (head under the name chip, not cut off)
        // and stands in the gap between the D-pad and the buttons.
        const scale = Math.min(1, (STAGE_DUCK_FRAC * r.height) / (DUCK_VH * H));
        gameApi.setStageCenter?.(
          r.left + r.width * (narrow ? 0.57 : 0.5), r.top + r.height * (narrow ? 0.45 : 0.5), W, H, scale);
        return;
      }
      // In the card: the duck (about DUCK_VH of the window height at scale
      // 1) may take a bit over half the card's height; a narrow card also
      // moves it off the D-pad's corner.
      const scale = Math.min(1, ((narrow ? 0.48 : CARD_DUCK_FRAC) * r.height) / (DUCK_VH * H));
      gameApi.setStageCenter?.(
        r.left + r.width * (narrow ? 0.68 : 0.5), r.top + r.height * (narrow ? 0.52 : 0.47), W, H, scale);
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    window.addEventListener("resize", sync);
    return () => { ro.disconnect(); window.removeEventListener("resize", sync); };
  }, [bootDone, view]);

  // Preload every duck once the sim is up, so swaps are instant later.
  useEffect(() => {
    if (!bootDone) return;
    gameApi.preloadDucks(ALL_POLICIES).then(() => setDucksReady(true), () => setLoadFailed(true));
  }, [bootDone]);

  // Pictures: the greeting first (the welcome page swaps to it the moment
  // the sim is up), the rest once the heavy downloads are through, in the
  // order of the lesson. Only when the small .webp twins exist (2.5 MB for
  // all of them): the 4 MB PNG originals load when their page shows.
  useEffect(() => { preloadImage(mascotImage("hello")); }, []);
  useEffect(() => {
    if (!ducksReady) return;
    preloadImage(mascotImage("hello")).then((url) => {
      if (url && /\.webp$/i.test(url)) preloadImages(lessonArt());
      // The ducks without their background: the show and the cards.
      return preloadCutouts(Object.keys(DUCKS).map(duckImage));
    });
  }, [ducksReady]);

  // Space must never "click" a focused button (it means STOP here). The
  // keyboard source already swallows keydown; this covers the keyup click.
  useEffect(() => {
    const block = (e) => { if (e.code === "Space") e.preventDefault(); };
    window.addEventListener("keyup", block, true);
    window.addEventListener("keydown", block, true);
    return () => {
      window.removeEventListener("keyup", block, true);
      window.removeEventListener("keydown", block, true);
    };
  }, []);

  // Under a page or a training the sim rests and takes no input
  // (arrow keys / R must not drive a duck nobody can see).
  const live = view !== "lesson" && !training;
  useEffect(() => {
    if (!bootDone || live) return;
    gameApi.stopMoves();
    gameApi.setLessonLock(true);
  }, [bootDone, live]);

  // ...and once it is covered, it stops altogether: no physics, no policy, no
  // drawing. The page gets the whole machine. Not on the welcome page: the
  // first frames compile the shaders, better behind the title than in the
  // student's face. It wakes the moment the cover starts to leave - before the
  // effects below put a duck on stage.
  const covered = bootDone && !live && phase !== "welcome";
  useEffect(() => {
    if (!covered) {
      gameApi.setLessonPaused?.(false);
      setPaused(false);
      return undefined;
    }
    const id = setTimeout(() => {
      gameApi.setLessonPaused?.(true);
      setPaused(true);
    }, PAUSE_AFTER_MS);
    return () => clearTimeout(id);
  }, [covered]);

  // The duck is on screen and drivable: every visit starts from a fresh,
  // standing copy of the duck this phase calls for (it may have fallen over
  // while nobody was looking), a new one for every `round`.
  const duckKey = peek ?? shownAlt ?? duckKeyFor(state);
  useEffect(() => { if (!live) setOnStage(false); }, [live]);
  useEffect(() => {
    if (!ready || !live || !duckKey) return undefined;
    let cancelled = false;
    gameApi.stopMoves();
    gameApi.setLessonLock(true);
    // quick: this is a swap behind the sheet, not a fall - no camera glide,
    // the duck scans in at once.
    gameApi.setDuck(DUCKS[duckKey].policy, { quick: true }).then((ok) => {
      if (!ok || cancelled) return;
      gameApi.setLessonLock(false);
      ensureEntrance();
      setOnStage(true);
      setStaged(state.round);
    }, () => setLoadFailed(true));
    return () => { cancelled = true; };
  }, [ready, live, duckKey, state.round]);

  // While it trains: make sure the duck that comes out of it can be shown.
  const wanted = job ? DUCKS[job.duck].policy : null;
  useEffect(() => {
    if (!wanted || !ready) return undefined;
    let cancelled = false;
    setTrainError(false);
    gameApi.preloadDucks([wanted]).catch(() => { if (!cancelled) setTrainError(true); });
    return () => { cancelled = true; };
  }, [wanted, ready, trainTry]);

  // The card has had its fanfare; here the star of a won round lights up.
  useEffect(() => {
    if (phase === "finished") sfx.fanfare();
    if (phase !== "success") return undefined;
    const id = setTimeout(sfx.star, 620);
    return () => clearTimeout(id);
  }, [phase, state.round]);

  // The duck hit the floor in front of the student.
  useEffect(() => {
    if (fallen && live) sfx.thud();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fallen]);

  const start = () => { sfx.go(); dispatch({ type: "START", stateIdx: DEBUG_START }); };
  const openTry = () => { sfx.go(); setTryout(true); };
  const play = (duck) => setAlt(duck && { duck, at: phaseKey }); // null = this step's own duck again
  const lab = (duck) => { sfx.go(); setDossier(null); dispatch({ type: "LAB", duck }); };
  const trainDone = () => dispatch({ type: "TRAIN_DONE" });
  // The card is taken: it flies to the hand and its duck goes on stage.
  const collect = (rect) => {
    setLastJob(job);
    setTimeout(() => setLastJob(null), SHOW_OUT_MS);
    if (inRound) setArrive({ duck: job.duck, rect });
    dispatch({ type: "SEE_RESULT" });
    if (!state.lab) return;
    if (inRound) play(job.duck);
    else setDossier(job.duck);
  };
  const backToReport = () => { sfx.go(); setTryout(false); setPeek(null); };

  // ── pages around the rounds (kept as they were while the sheet is away) ─
  const meet = view === "meet";
  const trying = view === "try";
  const page = phase === "welcome" ? <WelcomePage ready={ready} failed={failed} progress={progress} onStart={start} />
    : phase === "finished" ? <FinishedPage state={state} dispatch={dispatch} open={dossier} onOpen={setDossier} onPeek={setPeek} onLab={lab} onGround={() => { sfx.go(); setGround(true); }} />
    : null;

  return (
    <div className={`lesson phase-${phase} view-${view}`}>
      {/* The sim fills the whole window underneath. .simui lays out what is
          drawn over it: .stage is the free area the HUD (and the duck) lives
          in, the task card sits beside it (below it on narrow screens). */}
      <GameCanvas style={CANVAS_STYLE} crt={false} paused={paused} />
      {!entered && <div className="backdrop is-solid" />}
      <div className="simui">
        <main className="stage" ref={stageRef}>
          {trying && (
            <>
              <div className="stage-top"><DuckChip text={DUCKS[duckKey].name} tone={peek ? "warn" : "normal"} /></div>
              <div className="stage-bottom">
                <DPad locked={false} />
                <div className="stage-side">
                  <p className="keyhint">键盘：方向键移动 · 空格停 · R 重来</p>
                  <StageButtons showReset fallen={fallen} />
                </div>
              </div>
            </>
          )}
        </main>
        {trying && (
          <aside className="panel">
            <div className="panel-anim" key={peek ?? ""}><TryCard peek={peek} fallen={fallen} onBack={backToReport} /></div>
          </aside>
        )}
      </div>
      <div className={`sheet${trying ? " is-away" : ""}${meet ? " is-meet" : ""}`} inert={trying || training || ground}>
        {phase === "finished" && <Confetti count={72} />}
        <LessonTop onTry={ready && phase === "finished" ? openTry : null} earned={state.stateIdx} justWon={phase === "success"} />
        {meet ? (
          <Round
            state={state} dispatch={dispatch} cardRef={cardRef} ready={onStage}
            driven={driven} fallen={fallen} moves={moves}
            alt={shownAlt} onPlay={play} onLab={lab} arrive={arrive}
          />
        ) : (
          <div className="sheet-main">
            <div className="page-anim" key={phaseKey}>{page}</div>
          </div>
        )}
      </div>
      {(job || lastJob) && (
        <TrainShow
          key={(job ?? lastJob).key} job={job ?? lastJob} leaving={!job}
          playLabel={inRound ? CARD.play : CARD.take}
          error={trainError} onRetry={() => setTrainTry((n) => n + 1)}
          onDone={trainDone} onCollect={collect}
        />
      )}
      {ground && <Training onExit={() => setGround(false)} />}
      {failed && phase !== "welcome" && <FailCover />}
    </div>
  );
}
