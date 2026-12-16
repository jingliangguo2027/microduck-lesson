// ?lab=1: the gallery of prototypes; ?lab=<id>: one of them. Every prototype is
// a page of its own (a plain link, no router): a link can be passed on, and the
// two that run the robot simulation get a fresh one (it boots once per page).
import { lazy, Suspense, useState } from "react";
import { Duck } from "../lesson/ui/Cards.jsx";
import { LABS, VERDICTS, labOf, loadMarks, marksAsText, saveMark } from "./labs.js";
import "../lesson/lesson.css";
import "../lesson/cards.css";
import "./lab.css";

const PAGES = {
  weights: lazy(() => import("./demos/Weights.jsx")),
  hill: lazy(() => import("./demos/Hill.jsx")),
  hand: lazy(() => import("./demos/Hand.jsx")),
  curiosity: lazy(() => import("./demos/Curiosity.jsx")),
  steps: lazy(() => import("./demos/Steps.jsx")),
  knobs: lazy(() => import("./demos/Knobs.jsx")),
  future: lazy(() => import("./demos/Future.jsx")),
  ground: lazy(() => import("./demos/Ground.jsx")),
  spin: lazy(() => import("./demos/Spin.jsx")),
};

function Gallery() {
  const [marks, setMarks] = useState(loadMarks);
  const [copied, setCopied] = useState(null);
  const mark = (id, patch) => { setCopied(null); setMarks(saveMark(id, patch)); };
  const copy = async () => {
    try { await navigator.clipboard.writeText(marksAsText(marks)); setCopied("ok"); } catch { setCopied("no"); }
  };
  const chosen = LABS.filter((l) => marks[l.id]?.verdict).length;
  return (
    <div className="lesson gallery">
      <header className="gallery-top">
        <div>
          <h1>新课小样</h1>
          <p>每个小样只做了一节课最核心的玩法。点开玩一玩，觉得好就留下。</p>
        </div>
        <button type="button" className="toolbtn" onClick={copy}>
          {copied === "ok" ? "已复制" : copied === "no" ? "复制失败" : `复制筛选结果（${chosen}/${LABS.length}）`}
        </button>
      </header>
      <ul className="gallery-grid">
        {LABS.map((l) => (
          <li key={l.id} className={`gcard${marks[l.id]?.verdict ? ` is-${marks[l.id].verdict}` : ""}`}>
            <a href={`?lab=${l.id}`} style={{ "--tint": l.tint }}>
              <span className="gcard-art"><Duck duck={l.duck} /></span>
              <span className="gcard-tag">{typeof l.lesson === "number" ? `第 ${l.lesson} 课` : l.lesson}</span>
              <strong>{l.title}</strong>
              <span className="gcard-kid">{l.kid}</span>
            </a>
            <dl>
              <dt>教什么</dt><dd>{l.teach}</dd>
              <dt>数学</dt><dd>{l.math}</dd>
              <dt>真假</dt><dd>{l.real}</dd>
            </dl>
            <div className="gcard-pick" role="group" aria-label={`${l.title}：筛选`}>
              {VERDICTS.map(([v, word]) => (
                <button
                  key={v} type="button" aria-pressed={marks[l.id]?.verdict === v}
                  className={`verdict is-${v}${marks[l.id]?.verdict === v ? " is-on" : ""}`}
                  onClick={() => mark(l.id, { verdict: marks[l.id]?.verdict === v ? null : v })}
                >
                  {word}
                </button>
              ))}
              <input
                type="text" placeholder="想改什么？" aria-label={`${l.title}：备注`}
                value={marks[l.id]?.note ?? ""} onChange={(e) => mark(l.id, { note: e.target.value })}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function LabApp() {
  const id = new URLSearchParams(location.search).get("lab");
  const Page = labOf(id) && PAGES[id];
  if (!Page) return <Gallery />;
  return <div className="lesson"><Suspense fallback={null}><Page /></Suspense></div>;
}
