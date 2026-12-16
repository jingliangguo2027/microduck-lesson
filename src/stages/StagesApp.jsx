// The way through the three stations: the map, and the first two of them (the
// third, walking, is the lesson in src/lesson; it opens as a page of its own).
// Hidden for now: opens only with VITE_STATIONS=1 (see main.jsx).
//   /                          the map
//   ?stage=maze | ball         a station   (&level=1..3 starts at a level)
//   ?stage=walk                the walking lesson (main.jsx)
import { useEffect, useState } from "react";
import { Confetti } from "../lesson/ui/Bits.jsx";
import { preloadImages, mascotImage } from "../lesson/ui/ImageSlot.jsx";
import { IconArrowRight } from "../lesson/ui/icons.jsx";
import { sfx } from "../lesson/sfx.js";
import { STATIONS, ORDER, MAP } from "./stations.js";
import { StationTop, Welcome, Report, Reveal, DuckPic, Brain, POSES } from "./parts.jsx";
import { MAZE_LEVELS } from "./maze/MazeLevels.jsx";
import { BALL_LEVELS } from "./ball/BallLevels.jsx";
import "../lesson/lesson.css";
import "../lesson/round.css";
import "../lesson/cards.css";
import "./stages.css";

const LEVELS = { maze: MAZE_LEVELS, ball: BALL_LEVELS };
const read = () => {
  const p = new URLSearchParams(location.search);
  const stage = LEVELS[p.get("stage")] ? p.get("stage") : null;
  return { stage, level: stage ? Math.min(3, Math.max(0, Number(p.get("level")) || 0)) : 0 };
};

function StationMap({ onGo }) {
  return (
    <section className="page smap">
      <header className="page-head">
        <div className="kicker"><span className="badge">{MAP.badge}</span></div>
        <h1 className="page-title">{MAP.title}</h1>
        <p className="page-sub">{MAP.sub[0]}<br />{MAP.sub[1]}</p>
      </header>
      <ol className="smap-row">
        {ORDER.map((id, i) => {
          const st = STATIONS[id];
          return (
            <li key={id} style={{ "--i": i }}>
              <button type="button" className={`smap-card${i === 0 ? " is-first" : ""}`} onClick={() => onGo(id)}>
                <span className="smap-art" style={{ background: st.tint }}>
                  <DuckPic pose={st.pose} />{id === "ball" && <i className="swelcome-ball" />}
                  <b className="smap-no">{i + 1}</b>
                </span>
                <span className="smap-name">{st.name}<small>{st.place}</small></span>
                <Brain station={id} />
                <span className="smap-go">去第 {i + 1} 站<IconArrowRight size={22} /></span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// welcome -> level 1 -> its card -> level 2 ... -> report
function Station({ id, start, onMap, onGo }) {
  const [page, setPage] = useState(start ? "level" : "welcome");
  const [i, setI] = useState(start ? start - 1 : 0);
  const [run, setRun] = useState(0); // "again": a fresh copy of the level
  const st = STATIONS[id];
  const LevelView = LEVELS[id][i];
  const last = i === st.levels - 1;
  useEffect(() => { if (page === "report") sfx.fanfare(); }, [page]);
  const next = () => { sfx.go(); if (last) setPage("report"); else { setI(i + 1); setPage("level"); } };
  const playing = page === "level" || page === "card";
  return (
    <>
      <div className={`sheet${playing ? " is-meet" : ""}`} inert={page === "card"}>
        {page === "report" && <Confetti count={72} />}
        <StationTop
          onMap={onMap} earned={page === "report" ? 3 : page === "card" ? i + 1 : i}
          again={page === "level" ? () => { sfx.undo(); setRun((n) => n + 1); } : null}
        />
        {playing ? <LevelView key={`${i}-${run}`} onWin={() => { sfx.go(); setPage("card"); }} /> : (
          <div className="sheet-main"><div className="page-anim" key={page}>
            {page === "welcome" ? <Welcome station={id} onStart={() => { sfx.go(); setPage("level"); }} />
              : <Report station={id} onAgain={() => { sfx.undo(); setI(0); setPage("welcome"); }} onNext={() => onGo(st.report.next.to)} />}
          </div></div>
        )}
      </div>
      {page === "card" && <Reveal card={st.cards[i]} last={last} onNext={next} />}
    </>
  );
}

export default function StagesApp() {
  const [at, setAt] = useState(read);
  useEffect(() => {
    const back = () => setAt(read());
    addEventListener("popstate", back);
    preloadImages(["think", "success", "retry", "huh", "try", "training", "champion"].map(mascotImage));
    for (const p of POSES) new Image().src = `./stages/duck-${p}.webp`;
    // Space never "clicks" a focused button (same rule as in the walking lesson).
    const block = (e) => { if (e.code === "Space") e.preventDefault(); };
    addEventListener("keydown", block, true);
    addEventListener("keyup", block, true);
    return () => { removeEventListener("popstate", back); removeEventListener("keydown", block, true); removeEventListener("keyup", block, true); };
  }, []);
  const go = (stage) => {
    sfx.go();
    if (stage === "walk") { location.href = "?stage=walk"; return; } // a big page of its own
    history.pushState(null, "", stage ? `?stage=${stage}` : location.pathname);
    setAt(read());
  };
  return (
    <div className="lesson stages">
      {at.stage ? <Station key={at.stage} id={at.stage} start={at.level} onMap={() => go(null)} onGo={go} /> : (
        <div className="sheet"><StationTop /><div className="sheet-main"><div className="page-anim"><StationMap onGo={go} /></div></div></div>
      )}
    </div>
  );
}
