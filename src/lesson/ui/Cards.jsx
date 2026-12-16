// Policy cards: what a training gives the student.
//
//   PolicyCard   one card, face up, its back (a card just won, face down), or
//                locked (still to be won). On top the name of the duck, below
//                it the duck, its stars (0 to 6, levelOf) and one line. The
//                frame, the ground and the colour of the stars depend on the
//                number of stars and on nothing else: the more, the flashier
//                (cards.css: .lv-0 to .lv-6);
//   CardReveal   the moment it is won: it lies there face down, the student
//                turns it over, and it celebrates - or falls flat on its face;
//   Deck         the student's hand under the sim: small cards in a row that
//                never move or overlap. The one under the pointer rises out of
//                the row, full size; a tap plays it: it flies onto the stage.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { DUCKS, CARDS, CARD, LOCKED, levelOf } from "../lessonData.js";
import { sfx } from "../sfx.js";
import ImageSlot, { duckImage } from "./ImageSlot.jsx";
import { useCutout } from "./cutout.js";
import { calm, EASE } from "./motion.js";
import { BigButton, Confetti } from "./Bits.jsx";
import { IconArrowRight, IconLock } from "./icons.jsx";

// A duck without its background (the plain picture if it cannot be cut out).
// `act`: it does its move (cards.css, .act-<duck>).
export function Duck({ duck, act = false }) {
  const path = duckImage(duck);
  const cut = useCutout(path);
  return (
    <span className={`duck${act ? ` act-${duck}` : ""}`}>
      {cut ? <img src={cut.url} alt="" draggable={false} style={{ aspectRatio: String(cut.ratio) }} />
        : cut === null ? <ImageSlot path={path} crop={1} /> : null}
    </span>
  );
}

function CardStars({ level }) {
  return (
    <span className="pcard-stars" role="img" aria-label={`${level} 星`}>
      {level === 0 ? <i className="pcard-star is-none" /> : Array.from({ length: level }, (_, i) => <i key={i} className="pcard-star" style={{ "--i": i }} />)}
    </span>
  );
}

// `duck`: whose card; null = its back. `level` with no duck: a card that is
// still locked - it shows the stars it will have, and `hint`, how to win it.
// `act`: the duck moves and the card's own lights are on (one or two cards at a
// time, not a whole row of them).
export function PolicyCard({ duck, level = null, hint = null, act = false }) {
  if (!duck && level === null) {
    return (
      <span className="pcard is-back">
        <span className="pcard-back"><span className="pcard-q">?</span></span>
      </span>
    );
  }
  if (!duck) {
    return (
      <span className={`pcard is-locked lv-${level}`}>
        <span className="pcard-in">
          <strong className="pcard-name">{LOCKED.title}</strong>
          <span className="pcard-art"><span className="pcard-lock"><IconLock size={24} sw={2.4} /></span></span>
          <CardStars level={level} />
          <span className="pcard-skill">{hint}</span>
        </span>
        <i className="pcard-gems" />
      </span>
    );
  }
  const lv = levelOf(duck);
  return (
    <span className={`pcard lv-${lv}${act ? " is-lit" : ""}`}>
      <span className="pcard-in">
        <strong className="pcard-name">{DUCKS[duck].name}</strong>
        <span className="pcard-art"><i className="pcard-sky" /><Duck duck={duck} act={act} /></span>
        <CardStars level={lv} />
        <span className="pcard-skill">{CARDS[duck]}</span>
      </span>
      <i className="pcard-gems" />
      <span className="pcard-shine" />
    </span>
  );
}

// ── the moment a card is won ───────────────────────────────────────────
const FLIP_MS = 720;
const PUFFS = [[-150, -60], [140, -90], [-110, 90], [150, 70], [0, -150], [10, 140]];
// The more stars, the more of everything.
const sparksFor = (level) => Array.from({ length: 6 + level * 5 }, (_, i, all = 6 + level * 5) => {
  const a = (i / all) * Math.PI * 2 + (i % 3) * 0.12;
  const r = 200 + (i % 4) * 46;
  return { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.86, s: 10 + (i % 3) * 7, d: (i % 5) * 30 };
});
const STAR_MS = 150; // from one star to the next (cards.css: star-in)

// `job.gift`: the card the duck brought along, the first one of all.
export function CardReveal({ job, playLabel, onCollect }) {
  const { duck, bad, again, gift } = job;
  const level = levelOf(duck);
  const [open, setOpen] = useState(false); // turned over
  const [shown, setShown] = useState(false); // ...and it has landed: the effects
  const back = gift ? CARD.giftBack : CARD.won;
  const said = gift ? CARD.gift : !bad ? CARD.good[duck] : again ? CARD.known : CARD.loophole;
  const sparks = useMemo(() => sparksFor(level), [level]);
  const card = useRef(null);
  const born = useRef(performance.now());
  const timers = useRef([]);
  useEffect(() => { sfx.land(); return () => timers.current.forEach(clearTimeout); }, []);
  const turn = () => {
    if (open || performance.now() - born.current < 500) return;
    setOpen(true);
    sfx.turn();
    const later = (ms, f) => timers.current.push(setTimeout(f, ms));
    const at = calm() ? 0 : FLIP_MS * 0.72;
    later(at, () => {
      setShown(true);
      if (bad) sfx.funny(); else sfx.gold(level);
    });
    for (let i = 0; i < level; i++) later(at + 420 + i * STAR_MS, () => sfx.ding(i));
  };
  // The card leans with the pointer, like one held in the hand: measured against
  // the card itself (not the window), so that moving across it is enough to feel
  // it; beyond its edges it levels off. The light on it and the duck follow too.
  const lean = (e) => {
    const el = card.current;
    if (!el || !shown || calm()) return;
    const r = el.parentElement.getBoundingClientRect(); // does not lean itself
    const x = Math.tanh((e.clientX - r.left - r.width / 2) / (r.width * 0.6)); // -1 to 1
    const y = Math.tanh((e.clientY - r.top - r.height / 2) / (r.height * 0.6));
    el.style.setProperty("--px", x.toFixed(3));
    el.style.setProperty("--py", y.toFixed(3));
    el.style.setProperty("--lit", 1);
  };
  const flatten = () => ["--px", "--py", "--lit"].forEach((p) => card.current?.style.removeProperty(p));
  const play = () => {
    sfx.go();
    onCollect(card.current.getBoundingClientRect());
  };
  const good = shown && !bad;
  return (
    <div className={`reveal${open ? " is-open" : ""}${shown ? ` is-shown ray-${level} ${bad ? "is-funny" : "is-good"}` : ""}`} onPointerMove={lean} onPointerLeave={flatten}>
      {good && <div className="reveal-rays" aria-hidden="true" />}
      {good && level > 0 && <Confetti count={18 + level * 16} />}
      <div className="reveal-words" role="status">
        {shown ? (
          <>
            <h2 className="reveal-title is-big">{said.title}</h2>
            <p className="reveal-text">{said.text}</p>
          </>
        ) : !open && (
          <>
            <h2 className="reveal-title">{back.title}</h2>
            <p className="reveal-text">{back.text}</p>
          </>
        )}
      </div>
      <div className="reveal-spot">
        {good && sparks.map((p, i) => (
          <i key={i} className="spark" aria-hidden="true" style={{ "--x": `${p.x}px`, "--y": `${p.y}px`, "--s": `${p.s}px`, "--i": i, animationDelay: `${p.d}ms` }} />
        ))}
        {shown && bad && PUFFS.map(([x, y], i) => (
          <i key={i} className="puff" aria-hidden="true" style={{ "--x": `${x}px`, "--y": `${y}px`, animationDelay: `${i * 45}ms` }} />
        ))}
        {shown && bad && <span className="reveal-oops" aria-hidden="true">哎呀</span>}
        {/* swings: drops in, shivers, later hangs crooked (funny); card: leans with the pointer */}
        <div className="reveal-swing">
          <button type="button" className="reveal-card" ref={card} onClick={turn} aria-label={open ? DUCKS[duck].name : back.next} disabled={open}>
            <span className="reveal-flip">
              <span className="reveal-side is-front">{open && <PolicyCard duck={duck} act={shown} />}</span>
              <span className="reveal-side is-rear"><PolicyCard duck={null} /></span>
            </span>
          </button>
        </div>
      </div>
      <div className="reveal-foot">
        {shown ? <BigButton onClick={play} pulse icon={<IconArrowRight />}>{playLabel ?? CARD.play}</BigButton>
          : !open && <BigButton onClick={turn} pulse>{back.next}</BigButton>}
      </div>
    </div>
  );
}

// ── the hand under the sim ─────────────────────────────────────────────
const CARD_W = 164; // a card at full size (cards.css: .deck-slot)
const SMALL_W = 60; // ...at rest, where there is room for it
const GAP = 7;

// Where the small cards lie: side by side, never on top of each other - with
// many of them they get smaller instead. px from the left edge of a hand
// `width` wide: `w` = width of a card, `xs` = the middle of each.
export function layHand(n, width) {
  const w = Math.max(18, Math.min(SMALL_W, (width - GAP * (n - 1)) / n));
  return { w, xs: Array.from({ length: n }, (_, i) => w / 2 + i * (w + GAP)) };
}

// A played card: from the hand up to the stage, turning, and into it.
function throwCard(el) {
  const to = document.querySelector(".simcard")?.getBoundingClientRect();
  const layer = document.querySelector(".lesson");
  if (!el || !to || !layer || calm()) return;
  const from = el.getBoundingClientRect();
  const g = el.cloneNode(true);
  g.setAttribute("aria-hidden", "true");
  Object.assign(g.style, {
    position: "fixed", left: `${from.left}px`, top: `${from.top}px`, zIndex: 8, pointerEvents: "none",
  });
  g.style.setProperty("--w", `${from.width}px`);
  layer.appendChild(g);
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height * 0.46 - (from.top + from.height / 2);
  const a = g.animate([
    { transform: "none", opacity: 1 },
    { transform: `translate(${dx * 0.7}px, ${dy * 0.8 - 30}px) scale(1.06) rotateY(180deg)`, opacity: 1, offset: 0.55 },
    { transform: `translate(${dx}px, ${dy}px) scale(0.12) rotateY(360deg)`, opacity: 0.2 },
  ], { duration: 460, easing: "cubic-bezier(0.4, 0, 0.5, 1)" });
  a.onfinish = () => g.remove();
  a.oncancel = () => g.remove();
}

// `cards`: deckFor(). `live`: the duck on stage now. `own`: the one this step
// of the lesson is about. `hint`: how a locked card can be won right now;
// `onWant`: the student would like to. `arrive`: { duck, rect } - a card just
// won, on its way here from where it was shown.
export function Deck({ cards, live, own, hint, arrive, onPlay, onWant }) {
  const box = useRef(null);
  const [width, setWidth] = useState(400);
  const [up, setUp] = useState(null); // the card that is raised
  const [bump, setBump] = useState(0);
  const played = useRef(null); // just played: stays down until the pointer moves on to another
  useLayoutEffect(() => {
    const el = box.current;
    const sync = () => setWidth(el.clientWidth);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const n = cards.length;
  const { w, xs } = useMemo(() => layHand(n, width), [n, width]);

  const raise = (i) => {
    if (i === up) return;
    setUp(i);
    if (i !== null) sfx.spin(0.5 + i * 0.05);
  };
  // The pointer runs along the row like a thumb over real cards: what counts is
  // how far along it is. On the raised card itself nothing changes.
  const follow = (e) => {
    if (e.target.closest(".deck-slot.is-up")) return;
    const x = e.clientX - box.current.getBoundingClientRect().left;
    const i = xs.findIndex((c) => Math.abs(c - x) <= (w + GAP) / 2);
    if (i !== played.current) played.current = null;
    raise(i < 0 || i === played.current ? null : i);
  };
  const leave = () => { played.current = null; raise(null); };
  const press = (i, el) => {
    const c = cards[i];
    if (!c) return;
    if (!c.duck) {
      sfx.deny();
      setUp(i);
      setBump((b) => b + 1);
      onWant();
    } else if (c.duck !== live) {
      sfx.play();
      throwCard(el.querySelector(".pcard"));
      played.current = i;
      setUp(null);
      onPlay(c.duck);
    }
  };

  useLayoutEffect(() => {
    if (!arrive || calm()) return;
    const el = box.current.querySelector(`[data-duck="${arrive.duck}"] .deck-card`);
    const to = el?.getBoundingClientRect();
    if (!to?.width) return;
    const s = to.width / el.offsetWidth; // the hand draws it smaller
    const dx = (arrive.rect.left + arrive.rect.width / 2 - (to.left + to.width / 2)) / s;
    const dy = (arrive.rect.top + arrive.rect.height / 2 - (to.top + to.height / 2)) / s;
    el.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(${arrive.rect.width / to.width})` },
      { transform: `translate(${dx * 0.35}px, ${dy * 0.2 - 60 / s}px) scale(${1 + (arrive.rect.width / to.width - 1) * 0.35}) rotate(-5deg)`, offset: 0.55 },
      { transform: "none" },
    ], { duration: 760, easing: EASE });
  }, [arrive]);

  const won = cards.filter((c) => c.duck).length;
  return (
    <section className="deck" aria-label="策略卡" style={{ "--small": w / CARD_W, "--row": `${w * 1.4}px` }}>
      <p className="deck-title"><strong>策略卡</strong><span>{won}/{n}</span></p>
      <div
        className="deck-hand" ref={box} onPointerMove={follow} onPointerLeave={leave}
        onClick={(e) => {
          const slot = e.target.closest(".deck-slot");
          const i = slot ? Number(slot.dataset.i) : up;
          if (i !== null) press(i, slot ?? box.current.querySelector(`[data-i="${i}"]`));
        }}
      >
        <i className={`deck-hole${up === null ? "" : " is-on"}`} style={{ width: w, "--x": `${xs[up ?? 0]}px` }} />
        {cards.map((c, i) => {
          const on = c.duck && c.duck === live;
          const raised = i === up;
          const near = up === null ? 0 : Math.max(0, 3 - Math.abs(i - up)); // its neighbours make a bow
          const half = CARD_W / 2;
          const x = raised ? Math.min(Math.max(xs[i], half - 6), Math.max(half, width - half + 6)) : xs[i];
          return (
            <div
              key={c.duck ?? `locked-${i - won}`} data-duck={c.duck ?? ""} data-i={i}
              className={`deck-slot${raised ? " is-up" : ""}${on ? " is-live" : ""}${c.duck ? "" : " is-locked"}`}
              style={{ "--x": `${x}px`, "--near": raised ? 0 : near, zIndex: raised ? 60 : 10 + i }}
            >
              <button
                type="button" className={`deck-card${raised && !c.duck && bump ? " is-shake" : ""}`} key={raised && !c.duck ? bump : 0}
                onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) raise(i); }} onBlur={() => raise(null)}
                aria-pressed={!!on}
                aria-label={c.duck ? `${DUCKS[c.duck].name}${on ? "，正在场上" : "，派它上场"}` : `${LOCKED.title}：${hint}`}
              >
                <PolicyCard duck={c.duck} level={c.duck ? null : c.level} hint={hint} act={raised} />
              </button>
              {raised && (
                <span className={`deck-tip${c.duck && !on ? " is-go" : ""}`}>{!c.duck ? LOCKED.tip : on ? "正在场上" : c.duck === own ? "点一下，换它回来" : "点一下，派它上场"}</span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
