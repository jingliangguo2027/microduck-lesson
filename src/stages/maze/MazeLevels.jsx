// The three levels of the maze station on screen. What can happen is in
// levels.js, the numbers are computed in maze.js; this only shows them.
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { IconFast, IconPlay } from "../../lesson/ui/icons.jsx";
import { sfx } from "../../lesson/sfx.js";
import { Level, Panel, Goals, Lever, usePlayer } from "../parts.jsx";
import { MAPS, ARROW_STARTS, POND, FISH } from "./maze.js";
import {
  no, arrowsStart, arrowsReduce, arrowsGuide, learnStart, learnReduce, learnGuide, LESSON, ASK, DROPS,
  curiousStart, curiousReduce, curiousGuide, curiousWon, typicalWalk, GOALS,
} from "./levels.js";
import Board, { Arrow, Fish } from "./Board.jsx";

const DIR = ["上", "右", "下", "左"];
const DEV = import.meta.env.DEV;
function useLevel(reduce, start) {
  const [s, dispatch] = useReducer(reduce, undefined, start);
  useEffect(() => { if (DEV) window.__stage = { s, dispatch }; }, [s]);
  return [s, dispatch];
}

// A duck that walks a path, square by square.
function useWalker(map, first) {
  const [duck, setDuck] = useState({ at: first, pose: "stand", hop: 0 });
  const player = usePlayer();
  const put = useCallback((at, pose = "stand") => { player.stop(); setDuck({ at, pose, hop: 0, ms: 0 }); }, [player]);
  const walk = useCallback((path, ms, { each, done, pose = "walk" } = {}) => {
    setDuck({ at: path[0], pose: "stand", hop: 0, ms: 0 });
    player.play(path.length, ms, (i) => {
      if (i) {
        setDuck((d) => {
          const dx = (path[i] % map.w) - (d.at % map.w);
          return { at: path[i], pose, flip: dx ? dx < 0 : d.flip, hop: i, bump: path[i] === path[i - 1], ms: ms * 0.8 };
        });
      }
      each?.(i);
    }, () => done?.());
  }, [map, player]);
  return { duck, setDuck, put, walk, player };
}

// ── level 1 ────────────────────────────────────────────────────────────
function Arrows({ onWin }) {
  const map = MAPS.arrows;
  const [s, dispatch] = useLevel(arrowsReduce, arrowsStart);
  const { duck, setDuck, put, walk } = useWalker(map, map.start);
  useEffect(() => {
    if (s.phase === "walk") {
      const { path, end } = s.walk;
      walk(path, 430, {
        each: (i) => i && sfx.tick(),
        done: () => {
          if (end === "pond") sfx.star(); else sfx.oops();
          setDuck((d) => ({ ...d, pose: end === "pond" ? "happy" : "stand", hop: d.hop + 1, bump: end === "bump" }));
          dispatch({ type: "ARRIVED" });
        },
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.n, s.phase]);
  const turn = (at) => {
    if (s.phase === "walk" || s.phase === "won") { sfx.deny(); return; }
    sfx.flip();
    if (s.phase === "bad") put(ARROW_STARTS[s.turn]);
    dispatch({ type: "TURN", at });
  };
  const go = () => { sfx.go(); dispatch({ type: "GO" }); };
  const walking = s.phase === "walk";
  const wrong = s.phase === "bad" ? s.walk.at : null;
  const on = (i) => (walking && duck.at === i ? " is-now" : wrong === i ? " is-wrong" : s.phase === "half" && i === ARROW_STARTS[s.turn] ? " is-ask" : "");
  const any = Object.keys(s.arrows).length > 0;
  return (
    <Level
      chip="听箭头的小鸭子" warn={s.phase === "bad"} guide={arrowsGuide(s)} face={s.phase === "draw" ? "try" : undefined} n={s.n}
      scene={(
        <Board
          map={map} duck={duck} onTap={turn} hot={on}
          label={(i) => `第 ${no(map, i)} 格，箭头${s.arrows[i] === undefined ? "还没画" : `向${DIR[s.arrows[i]]}`}`}
          face={(i) => i !== map.pond && <><em className="mno">{no(map, i)}</em>{s.arrows[i] === undefined ? <span className="mempty">?</span> : <Arrow dir={s.arrows[i]} />}</>}
        />
      )}
      next={s.phase === "won" ? { label: "得到策略卡", onClick: onWin }
        : { label: walking ? "正在走……" : s.phase === "half" ? `从第 ${no(map, ARROW_STARTS[1])} 格出发` : s.phase === "bad" ? "改好了，再走一次" : any ? "出发" : "先画一个箭头", blocked: walking || !any, pulse: any && !walking, icon: <IconPlay />, onClick: go }}
    >
      <Panel title="小鸭子的做法" note="在哪一格，就往哪边走">
        <ol className="rulebook">
          {map.walk.map((i) => (
            <li key={i}>
              <button type="button" className={`rulebook-item${on(i)}`} onClick={() => turn(i)} aria-label={`改第 ${no(map, i)} 格的箭头`}>
                <span>第 <b>{no(map, i)}</b> 格</span>
                {s.arrows[i] === undefined ? <i className="mempty">?</i> : <Arrow dir={s.arrows[i]} size="34px" />}
              </button>
            </li>
          ))}
        </ol>
      </Panel>
    </Level>
  );
}

// ── level 2 ────────────────────────────────────────────────────────────
const fmt = (v) => (v === 0.5 ? "½" : String(v));
// Every score is half of the one before: drawn as high as it is.
function Ladder({ known, asking }) {
  const all = [32, 16, 8, 4, 2, 1];
  return (
    <div className="ladder" aria-hidden="true">
      {all.map((v, k) => {
        const open = v >= known;
        const now = asking === v;
        return (
          <div key={v} className={`ladder-step${open ? " is-open" : ""}${now ? " is-asked" : ""}`}>
            <b>{open ? v : now ? "?" : ""}</b>
            <i style={{ height: `calc(var(--h) * ${v / 32})` }} />
            <span>{k === 0 ? "池塘" : `远 ${k} 格`}</span>
          </div>
        );
      })}
    </div>
  );
}

function Learn({ onWin }) {
  const map = MAPS.learn;
  const [s, dispatch] = useLevel(learnReduce, learnStart);
  const { duck, setDuck, put, walk, player } = useWalker(map, map.start);
  const [scores, setScores] = useState({}); // what is written on the squares
  const [trip, setTrip] = useState(0);
  const write = (i, v) => v > 0 && setScores((x) => (x[i] === v ? x : { ...x, [i]: v }));
  const finishAuto = useCallback(() => {
    player.stop();
    setScores(Object.fromEntries(map.walk.map((i) => [i, LESSON.values[i]])));
    setTrip(LESSON.log.length);
    put(map.start);
    sfx.success();
    dispatch({ type: "ARRIVED" });
  }, [player, map, put, dispatch]);
  const asked = LESSON.log[s.round].findLast((x) => x.worth === ASK[s.round].half)?.from; // the square the question is about

  useEffect(() => {
    if (s.phase === "walk") {
      const steps = LESSON.log[s.round];
      setTrip(s.round + 1);
      walk(steps.map((x) => x.at), 330, {
        each: (i) => {
          if (!i) return;
          if (steps[i].at === steps[i - 1].at) sfx.minus(); else sfx.tick();
          if (steps[i].from !== asked) write(steps[i].from, steps[i].worth);
        },
        done: () => { setDuck((d) => ({ ...d, pose: "happy", hop: d.hop + 1 })); sfx.star(); dispatch({ type: "ARRIVED" }); },
      });
    } else if (s.phase === "auto") {
      // The other walks, a little faster each time.
      const frames = LESSON.log.slice(2).flatMap((steps, k) => steps.map((x) => ({ ...x, trip: k + 3 })));
      let was = 0;
      player.play(frames.length, 34, (i) => {
        const f = frames[i];
        setDuck({ at: f.at, pose: "walk", hop: 0, ms: 30 });
        if (f.from !== undefined) write(f.from, f.worth);
        if (f.trip !== was) { was = f.trip; setTrip(f.trip); sfx.spin(f.trip / LESSON.log.length); }
      }, finishAuto);
    } else if (s.phase === "drop") {
      walk(s.drop.path, 360, {
        each: (i) => i && sfx.points(i),
        done: () => { setDuck((d) => ({ ...d, pose: "happy", hop: d.hop + 1 })); sfx.star(); dispatch({ type: "ARRIVED" }); },
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.n]);

  const answer = (n) => {
    if (s.wrong.includes(n)) { sfx.deny(); return; }
    if (n === ASK[s.round].half) { sfx.pick(); write(asked, n); } else sfx.oops();
    dispatch({ type: "ANSWER", n });
  };
  const drop = (at) => {
    if (s.phase !== "try") { sfx.deny(); return; }
    sfx.land(); dispatch({ type: "DROP", at });
  };
  const learnt = s.phase === "try" || s.phase === "drop";
  const asking = s.phase === "ask";
  const way = (i) => LESSON.q[i].indexOf(Math.max(...LESSON.q[i]));
  const known = learnt ? 1 : s.phase === "auto" ? Math.max(1, Math.min(8, ...Object.values(scores))) : s.round === 1 ? (s.phase === "seen" ? 8 : 16) : s.phase === "seen" ? 16 : 32;
  const won = s.drops.length >= DROPS;
  const next = s.phase === "meet" ? { label: "让它走走看", icon: <IconPlay /> }
    : s.phase === "seen" ? { label: s.round === 0 ? "再走一趟" : `让它自己走 ${LESSON.log.length - 2} 趟`, icon: <IconPlay /> }
    : s.phase === "auto" ? { label: "直接看结果", icon: <IconFast />, pulse: false, onClick: finishAuto }
    : learnt && won ? { label: "得到策略卡", onClick: onWin } : null;
  return (
    <Level
      chip={trip ? `走了 ${trip} 趟` : "还不认路的小鸭子"} guide={learnGuide(s)} face={s.phase === "auto" ? "training" : undefined} n={s.n}
      next={next && { onClick: () => { sfx.go(); dispatch({ type: "GO" }); }, ...next }}
      scene={(
        <Board
          map={map} duck={duck} onTap={learnt ? drop : null} label={(i) => `把小鸭子放到第 ${no(map, i)} 格`}
          hot={(i) => (asking && i === asked ? " is-ask" : learnt && s.phase === "try" && !won ? " is-free" : "")}
          face={(i) => (
            <>
              {learnt && i !== map.pond && <Arrow dir={way(i)} />}
              {(scores[i] || i === map.pond || (asking && i === asked)) && (
                <b className={`mscore${learnt ? " is-small" : ""}`} key={scores[i] ?? "q"}>{i === map.pond ? POND : scores[i] ? fmt(scores[i]) : "?"}</b>
              )}
            </>
          )}
        />
      )}
    >
      <Panel title="分数怎么传" note="每远一格，减一半">
        <Ladder known={known} asking={asking ? ASK[s.round].half : null} />
      </Panel>
      {asking && (
        <div className="bubbles sanswers" role="group" aria-label={`${ASK[s.round].whole} 的一半是几`}>
          {ASK[s.round].options.map((n, i) => (
            <button type="button" key={n} className={`bubble${s.wrong.includes(n) ? " is-tried" : ""}`} style={{ "--i": i }} aria-disabled={s.wrong.includes(n)} onClick={() => answer(n)}>{n} 分</button>
          ))}
        </div>
      )}
      {learnt && <Goals items={Array.from({ length: DROPS }, (_, k) => [k === 0 ? "放到任意一格，看它走到池塘" : "换一格，再放一次", s.drops.length > k])} />}
    </Level>
  );
}

// ── level 3 ────────────────────────────────────────────────────────────
const END = { fish: "只吃小鱼", pond: "大池塘", wander: "老走神" };
const TRAIN_FRAMES = 50;

function Curious({ onWin }) {
  const map = MAPS.curious;
  const [s, dispatch] = useLevel(curiousReduce, curiousStart);
  const { duck, setDuck, put, walk, player } = useWalker(map, map.start);
  const [p, setP] = useState(0); // how much of the practice has been shown
  const r = s.result;
  const skip = useCallback(() => { player.stop(); setP(1); put(map.start); dispatch({ type: "TRAINED" }); }, [player, put, map, dispatch]);
  useEffect(() => {
    if (s.phase === "train") {
      setP(0);
      const walks = r.log;
      player.play(TRAIN_FRAMES, 60, (i) => {
        const w = walks[Math.min(walks.length - 1, Math.floor((i / TRAIN_FRAMES) * walks.length))];
        setP((i + 1) / TRAIN_FRAMES);
        setDuck({ at: w[Math.min(w.length - 1, 1 + (i % 4))].at, pose: "walk", hop: 0, ms: 50 });
        if (i % 3 === 0) sfx.spin(i / TRAIN_FRAMES);
      }, skip);
    } else if (s.phase === "walk") {
      const w = typicalWalk(r);
      walk(w.path, 240, {
        each: (i) => i && sfx.tick(),
        done: () => {
          setDuck((d) => ({ ...d, pose: w.end === "pond" ? "happy" : "stand", hop: d.hop + 1 }));
          if (r.end === "pond") sfx.success(); else sfx.oops();
          dispatch({ type: "ARRIVED" });
        },
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.n, s.phase]);

  const busy = s.phase === "train" || s.phase === "walk";
  const most = r ? Math.max(...map.walk.map((i) => r.visits[i])) : 1;
  const heat = (i) => (r ? Math.sqrt(r.visits[i] / most) * p : 0);
  const won = curiousWon(s);
  const shown = r && s.phase === "seen";
  const again = !busy && !!s.runs[s.lever];
  return (
    <Level
      chip={s.phase === "train" ? `第 ${Math.max(1, Math.round(p * r.log.length))} 趟` : shown ? { fish: "吃小鱼的小鸭子", pond: "好奇的小鸭子", wander: "走神的小鸭子" }[r.end] : "只知道小鱼的小鸭子"}
      warn={shown && r.end !== "pond"} guide={curiousGuide(s)} face={s.phase === "train" ? "training" : undefined} n={s.n}
      scene={(
        <Board
          map={map} duck={duck} tags={{ [map.fish]: `${FISH} 分`, [map.pond]: `${POND} 分` }}
          face={(i) => map.walk.includes(i) && <i className="mheat" style={{ opacity: heat(i) }} />}
        />
      )}
      next={won ? { label: "得到策略卡", onClick: onWin }
        : s.phase === "train" ? { label: "直接看结果", icon: <IconFast />, pulse: false, onClick: skip }
        : { label: s.phase === "walk" ? "看它往哪走……" : again ? "换一个好奇心试试" : `练 ${500} 趟`, blocked: busy || again, icon: <IconPlay />, onClick: () => { sfx.go(); dispatch({ type: "GO" }); } }}
    >
      <Panel className="curio">
        <Lever label="好奇心" value={s.lever} onChange={(to) => dispatch({ type: "LEVER", to })} disabled={busy} color="#8a63e0" words={["照着分数走", "随便走走"]} />
        <p className="curio-steps" aria-label={`每 10 步里大约有 ${s.lever} 步随便走`}>
          <span>每走 10 步</span>
          {Array.from({ length: 10 }, (_, i) => <i key={i} className={i < s.lever ? "is-odd" : ""}>{i < s.lever ? "?" : "→"}</i>)}
        </p>
        <div className="curio-log" aria-label="试过的好奇心">
          {Array.from({ length: 11 }, (_, l) => (
            <span key={l} className={`${s.runs[l] ? `is-${s.runs[l]}` : ""}${l === s.lever ? " is-at" : ""}`} title={s.runs[l] ? END[s.runs[l]] : undefined}>
              {s.runs[l] === "fish" ? <Fish /> : s.runs[l] === "pond" ? <b>池塘</b> : s.runs[l] === "wander" ? <b>走神</b> : null}<small>{l}</small>
            </span>
          ))}
        </div>
      </Panel>
      {shown && s.lever === r.lever && (
        <Panel title="练完以后，走 100 趟">
          <div className="tally">
            {[["pond", "大池塘"], ["fish", "小鱼"], ["tired", "没走到"]].filter(([k]) => r.tally[k] > 0).map(([k, t]) => (
              <span key={k} className={`is-${k}`} style={{ flexGrow: r.tally[k] }}><b>{r.tally[k]}</b><small>{t}</small></span>
            ))}
          </div>
        </Panel>
      )}
      <Goals items={GOALS.map(([id, text]) => [text, s.met.includes(id)])} />
    </Level>
  );
}

export const MAZE_LEVELS = [Arrows, Learn, Curious];
