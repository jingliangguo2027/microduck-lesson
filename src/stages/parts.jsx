// What the two stations share: the shell of a level (stage on the left, lesson
// on the right, one guide, one big button), the card that ends it, the welcome
// and report pages. Looks come from the walking lesson's own css files, so the
// three stations are one family; stages.css only adds what is new.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ImageSlot, { mascotImage } from "../lesson/ui/ImageSlot.jsx";
import { Stars, MuteButton, DuckChip } from "../lesson/ui/StageHud.jsx";
import { BigButton, Confetti } from "../lesson/ui/Bits.jsx";
import { IconArrowRight, IconCheck, IconStar, IconUndo, IconReset } from "../lesson/ui/icons.jsx";
import { calm } from "../lesson/ui/motion.js";
import { sfx } from "../lesson/sfx.js";
import { ORDER, REVEAL, STATIONS } from "./stations.js";

export const POSES = ["stand", "step", "happy", "fall", "walk"];
export const DuckPic = ({ pose = "stand", ...rest }) => <img className="sduck" src={`./stages/duck-${pose}.webp`} alt="" draggable={false} {...rest} />;

// ── top bar ────────────────────────────────────────────────────────────
export function StationTop({ onMap, earned, justWon, total = 3, again }) {
  return (
    <header className="sheet-top">
      {earned === undefined ? <span /> : <Stars earned={earned} total={total} fresh={justWon} />}
      <div className="sheet-tools">
        {again && <button type="button" className="toolbtn" onClick={again}><span className="stagebtn-ico"><IconReset size={22} /></span>这关重来</button>}
        {onMap && <button type="button" className="toolbtn" onClick={onMap}><span className="stagebtn-ico"><IconUndo size={22} /></span>选关</button>}
        <MuteButton className="toolbtn" />
      </div>
    </header>
  );
}

// ── the guide ──────────────────────────────────────────────────────────
const FACE = { ask: "think", ok: "success", no: "retry", warn: "huh" };
export function Guide({ guide, face, n = 0 }) {
  const path = mascotImage(face ?? FACE[guide.tone]);
  return (
    <header className={`guide tone-${guide.tone} at-${guide.at}`}>
      <div className="guide-face" key={path}><ImageSlot path={path} crop={1} /></div>
      <div className={`guide-words${guide.tone === "no" ? " is-shake" : ""}`} key={`${guide.title}${guide.text}${n}`} role="status">
        <h1 className="guide-title">{guide.title}</h1>
        <p className="guide-text">{guide.text}</p>
      </div>
    </header>
  );
}

// ── a level ────────────────────────────────────────────────────────────
// `next`: the one primary button, { label, onClick, blocked, icon, pulse }.
export function Level({ scene, chip, warn, guide, face, n, next, bottom, children }) {
  return (
    <div className="meet smeet">
      <div className="stagecol">
        <div className={`simcard${guide.at === "sim" ? " is-asked" : ""}`}>
          <div className="scene">{scene}</div>
          <div className="simcard-top"><DuckChip text={chip} tone={warn ? "warn" : "normal"} /></div>
          {bottom && <div className="simcard-bottom">{bottom}</div>}
        </div>
      </div>
      <div className="meet-text">
        <div className="board">
          <Guide guide={guide} face={face} n={n} />
          {children}
          {next && (
            <footer className="next" key={next.label}>
              <BigButton onClick={next.onClick} blocked={next.blocked} pulse={next.pulse ?? !next.blocked} icon={next.icon === undefined ? <IconArrowRight /> : next.icon}>{next.label}</BigButton>
            </footer>
          )}
        </div>
      </div>
    </div>
  );
}

export const Panel = ({ title, note, children, className = "" }) => (
  <section className={`spanel ${className}`}>
    {title && <h2 className="spanel-title">{title}{note && <span>{note}</span>}</h2>}
    {children}
  </section>
);

export function Goals({ items }) {
  return (
    <ul className="lap sgoals">
      {items.map(([text, done]) => (
        <li key={text} className={done ? "is-done" : ""}><span className="lap-mark">{done && <IconCheck size={18} sw={4} />}</span>{text}</li>
      ))}
    </ul>
  );
}

export function Lever({ label, value, onChange, color = "var(--orange)", words, show, disabled = false }) {
  const change = (e) => { const v = Number(e.target.value); if (v !== value) { sfx.tick(); onChange(v); } };
  return (
    <label className={`slever${disabled ? " is-off" : ""}`} style={{ "--c": color, "--p": value / 10 }}>
      <span className="slever-top"><b>{label}</b><output>{show ?? value}</output></span>
      <span className="slever-rail">
        <i className="slever-fill" />
        <span className="slever-dots" aria-hidden="true">{Array.from({ length: 11 }, (_, i) => <i key={i} />)}</span>
        <input type="range" min={0} max={10} step={1} value={value} onChange={change} disabled={disabled} aria-label={label} />
        <i className="slever-knob" aria-hidden="true" />
      </span>
      {words && <span className="slever-words"><span>{words[0]}</span><span>{words[1]}</span></span>}
    </label>
  );
}

// Plays `count` frames, `ms` each: step(i) for every one that is due (none is
// left out), then done(). Starting again, or leaving, stops the one before.
export function usePlayer() {
  const timer = useRef(0);
  const stop = useCallback(() => clearInterval(timer.current), []);
  const play = useCallback((count, ms, step, done) => {
    clearInterval(timer.current);
    const t0 = performance.now();
    let next = 0;
    timer.current = setInterval(() => {
      const due = Math.min(count, Math.floor((performance.now() - t0) / ms) + 1);
      while (next < due) step(next++);
      if (performance.now() - t0 >= count * ms) { clearInterval(timer.current); done?.(); }
    }, Math.min(ms, 40));
  }, []);
  useEffect(() => stop, [stop]);
  return useMemo(() => ({ play, stop }), [play, stop]);
}

// ── the card of a level ────────────────────────────────────────────────
export function StationCard({ card, act = false }) {
  if (!card) return <span className="pcard is-back"><span className="pcard-back"><span className="pcard-q">?</span></span></span>;
  return (
    <span className={`pcard lv-${card.lv}${act ? " is-lit" : ""}`}>
      <span className="pcard-in">
        <strong className="pcard-name">{card.name}</strong>
        <span className="pcard-art"><i className="pcard-sky" /><span className="duck"><DuckPic pose={card.pose} /></span></span>
        <span className="pcard-stars" role="img" aria-label={`${card.lv} 星`}>{Array.from({ length: card.lv }, (_, i) => <i key={i} className="pcard-star" style={{ "--i": i }} />)}</span>
        <span className="pcard-skill">{card.skill}</span>
      </span>
      <i className="pcard-gems" />
      <span className="pcard-shine" />
    </span>
  );
}

export function Reveal({ card, last, onNext }) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(false);
  const timers = useRef([]);
  const born = useRef(performance.now());
  useEffect(() => { sfx.land(); return () => timers.current.forEach(clearTimeout); }, []);
  const turn = () => {
    if (open || performance.now() - born.current < 400) return; // (a double click on the button before)
    setOpen(true);
    sfx.turn();
    const at = calm() ? 0 : 520;
    timers.current.push(setTimeout(() => { setShown(true); sfx.gold(card.lv); }, at));
    for (let i = 0; i < card.lv; i++) timers.current.push(setTimeout(() => sfx.ding(i), at + 420 + i * 150));
  };
  return (
    <div className={`reveal${open ? " is-open" : ""}${shown ? ` is-shown is-good ray-${card.lv}` : ""}`}>
      {shown && <div className="reveal-rays" aria-hidden="true" />}
      {shown && <Confetti count={30 + card.lv * 12} />}
      <div className="reveal-words" role="status">
        {shown ? <><h2 className="reveal-title is-big">{card.title}</h2><p className="reveal-text">{card.text}</p></>
          : !open && <><h2 className="reveal-title">{REVEAL.title}</h2><p className="reveal-text">{REVEAL.text}</p></>}
      </div>
      <div className="reveal-spot">
        <div className="reveal-swing">
          <button type="button" className="reveal-card" onClick={turn} disabled={open} aria-label={open ? card.name : REVEAL.turn}>
            <span className="reveal-flip">
              <span className="reveal-side is-front">{open && <StationCard card={card} act={shown} />}</span>
              <span className="reveal-side is-rear"><StationCard /></span>
            </span>
          </button>
        </div>
      </div>
      <div className="reveal-foot">
        {shown ? <BigButton onClick={onNext} pulse icon={<IconArrowRight />}>{last ? REVEAL.last : REVEAL.next}</BigButton>
          : !open && <BigButton onClick={turn} pulse>{REVEAL.turn}</BigButton>}
      </div>
    </div>
  );
}

// ── pages around the levels ────────────────────────────────────────────
// What a station is about: the same questions all the way through, so that what
// changes from one to the next can be seen at a glance.
export function Brain({ station }) {
  const st = STATIONS[station];
  return (
    <dl className="brain">
      <div className="is-learn"><dt>你会学到</dt><dd>{st.learn}</dd></div>
      <div><dt>看到什么</dt><dd>{st.sees}</dd></div>
      <div><dt>决定什么</dt><dd>{st.does}</dd></div>
      <div><dt>靠什么记住</dt><dd>{st.keeps}</dd></div>
    </dl>
  );
}

export function Welcome({ station, onStart }) {
  const st = STATIONS[station];
  return (
    <section className="page has-art">
      <div className="page-main">
        <div className="page-art"><div className="swelcome-art" style={{ background: st.tint }}><DuckPic pose={st.pose} />{station === "ball" && <i className="swelcome-ball" />}</div></div>
        <div className="page-text">
          <div className="kicker"><span className="badge">第 {ORDER.indexOf(station) + 1} 站 · {st.name}</span><span className="kicker-meta">{st.meta}</span></div>
          <h1 className="page-title">{st.title}</h1>
          <p className="page-sub">{st.sub[0]}<br />{st.sub[1]}</p>
          <div className="page-body"><p className="note">{st.note}</p></div>
        </div>
      </div>
      <footer className="page-foot"><BigButton onClick={onStart} pulse icon={<IconArrowRight />}>{st.start}</BigButton></footer>
    </section>
  );
}

export function Report({ station, onNext, onAgain }) {
  const { report, cards } = STATIONS[station];
  return (
    <section className="page tone-good report">
      <header className="report-head">
        <div className="page-art"><ImageSlot path={mascotImage("champion")} /></div>
        <div className="page-text">
          <div className="kicker"><span className="badge">成绩单</span><Stars earned={3} size={30} /></div>
          <h1 className="page-title">{report.title}</h1>
        </div>
      </header>
      <div className="slearnt">
        {cards.map((c, i) => (
          <article key={c.name} style={{ "--i": i }}>
            <StationCard card={c} />
            <div><h2><IconStar size={20} />{report.learnt[i][0]}</h2><p>{report.learnt[i][1]}</p></div>
          </article>
        ))}
      </div>
      <footer className="page-foot has-nextup">
        <aside className="nextup">
          <span className="snext-pic" style={{ background: STATIONS[report.next.to].tint }}><DuckPic pose={STATIONS[report.next.to].pose} /></span>
          <div><h2>{report.next.title}</h2><p>{report.next.text}</p></div>
          <button type="button" className="nextup-go" onClick={onAgain}>再玩一遍</button>
        </aside>
        <BigButton onClick={onNext} pulse icon={<IconArrowRight />}>{report.next.button}</BigButton>
      </footer>
    </section>
  );
}
