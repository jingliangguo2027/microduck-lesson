// The lesson outside its rounds (those live in Round.jsx):
//   - *Page  : the full-screen pages before and after them (welcome, report);
//   - TryCard: the small card beside the full-screen sim, when the report page
//              sends the student back to a duck;
// (the big button is in Bits.jsx).
// A page / card has at most ONE primary button, at the bottom.
import { Fragment, useEffect, useRef } from "react";
import { DUCKS, STATES, OPTIMIZATIONS, BAD_DUCKS, SAY, TAKEAWAY, SHOW_OTHER_DUCKS, NEXT_STAGE, LOCKED, levelOf } from "../lessonData.js";
import { sfx } from "../sfx.js";
import ImageSlot, { optionImage, mascotImage, stateImage } from "./ImageSlot.jsx";
import { Stars } from "./StageHud.jsx";
import {
  IconCheck, IconArrowRight, IconUndo, IconLock, IconClose, IconHand, IconPlay,
} from "./icons.jsx";
import { BigButton } from "./Bits.jsx";
import { PolicyCard } from "./Cards.jsx";

// ── Shared pieces ──────────────────────────────────────────────────────
function Page({ tone = "normal", badge, meta, title, sub, art, children, footer }) {
  return (
    <section className={`page tone-${tone}${art ? " has-art" : ""}`}>
      <div className="page-main">
        {art && <div className="page-art">{art}</div>}
        <div className="page-text">
          <header className="page-head">
            {(badge || meta) && (
              <div className="kicker">
                {badge && <span className="badge">{badge}</span>}
                {meta && <span className="kicker-meta">{meta}</span>}
              </div>
            )}
            <h1 className="page-title">{title}</h1>
            {sub && <p className="page-sub">{sub}</p>}
          </header>
          {children && <div className="page-body">{children}</div>}
        </div>
      </div>
      {footer && <footer className="page-foot">{footer}</footer>}
    </section>
  );
}

function Card({ tone = "normal", badge, meta, title, sub, children, footer }) {
  return (
    <section className={`panel-inner tone-${tone}`}>
      <header className="panel-head">
        <div className="kicker">
          {badge && <span className="badge">{badge}</span>}
          {meta && <span className="kicker-meta">{meta}</span>}
        </div>
        <h1 className="panel-title">{title}</h1>
        {sub && <p className="panel-sub">{sub}</p>}
      </header>
      {children && <div className="panel-body">{children}</div>}
      <footer className="panel-foot">{footer}</footer>
    </section>
  );
}

const correctKey = (q) => (q.options.a.correct ? "a" : "b");

// ── welcome ────────────────────────────────────────────────────────────
export function WelcomePage({ ready, failed, progress, onStart }) {
  // The mascot is "getting up" while the sim loads, then greets.
  const up = ready || failed;
  return (
    <Page
      art={<ImageSlot key={up ? "hello" : "loading"} path={mascotImage(up ? "hello" : "loading")} />}
      badge="小鸭子闯关"
      meta="大约 15 分钟 · 一共 3 关"
      title="教小鸭子学走路"
      sub={<>这只小鸭子刚出厂，还不会走路。<br />你来当教练：定规则，给它打分，把它教会！</>}
      footer={failed ? (
        <BigButton onClick={() => location.reload()} icon={<IconUndo />}>加载失败，点我重试</BigButton>
      ) : (
        <BigButton
          onClick={onStart} blocked={!ready} progress={ready ? null : progress} pulse
          icon={ready ? <IconArrowRight /> : <IconLock />}
        >
          {ready ? "我来训练它" : `正在叫醒小鸭子 ${Math.round(progress * 100)}%`}
        </BigButton>
      )}
    >
      <p className="note">选错了也没关系，可以撤销重选。</p>
    </Page>
  );
}

// ── "what would the other rule have bred?" ─────────────────────────────
// The nine cards of the report page, one for every rule with a loophole. The ones the student has are face
// up; the others can only be won like any card: by training with the rule that
// breeds them. The dialog tells the rule, and for a card that is won the story.
function PeekDialog({ entry, known, onClose, onTry, onLab }) {
  const ref = useRef(null);
  const bad = DUCKS[entry.duck];
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  const close = () => ref.current?.close();
  return (
    <dialog
      ref={ref}
      className="peek"
      aria-labelledby="peek-ask"
      onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) close(); }}
    >
      <div className="peek-card">
        <button type="button" className="peek-x" aria-label="关掉" onClick={close}><IconClose size={22} /></button>
        <p className="peek-ask" id="peek-ask">{entry.ask}</p>
        <div className="peek-pair">
          <figure className="peek-side">
            <figcaption>如果选这一条</figcaption>
            <ImageSlot path={optionImage(entry.optId, entry.questionId, entry.optionKey)} caption={entry.rule} />
          </figure>
          <span className="peek-arrow"><IconArrowRight size={24} /></span>
          <figure className="peek-side is-duck">
            <figcaption>{known ? "就会练出" : "会练出什么？"}</figcaption>
            <PolicyCard duck={known ? entry.duck : null} level={known ? null : levelOf(entry.duck)} hint={LOCKED.tip} act={known} />
          </figure>
        </div>
        {known && <p className="peek-why">{bad.why}</p>}
        <div className="peek-foot">
          {known ? <BigButton onClick={onTry} icon={<IconHand />}>派它上场看看</BigButton>
            : <BigButton onClick={onLab} pulse icon={<IconPlay />}>换上这条，训练看看</BigButton>}
        </div>
      </div>
    </dialog>
  );
}

// ── finished: the report ───────────────────────────────────────────────
// How the duck got here (4 portraits, the 3 rules between each two), the nine
// cards of the other rules (won ones face up), one sentence to take home, and the door to
// what comes next. `open`: the bad duck whose dialog is open.
export function FinishedPage({ state, dispatch, open, onOpen, onPeek, onLab, onGround }) {
  const entry = open && BAD_DUCKS.find((b) => b.duck === open);
  const again = () => { sfx.go(); dispatch({ type: "RESTART" }); };
  const met = BAD_DUCKS.filter((b) => state.seen.includes(b.duck)).length;
  // Three trainings is a clean sweep (only said of a full playthrough).
  const least = OPTIMIZATIONS.length;
  const full = state.history.length === least;
  const stat = full && state.trains === least ? `${least} 次训练就通关，一条规则都没选错！`
    : full ? `一共训练了 ${state.trains} 次（最少只要 ${least} 次）`
    : `一共训练了 ${state.trains} 次`;
  return (
    <section className="page tone-good report">
      <header className="report-head">
        <div className="page-art"><ImageSlot path={mascotImage("champion")} /></div>
        <div className="page-text">
          <div className="kicker">
            <span className="badge">成绩单</span>
            <Stars earned={3} size={30} />
            <span className="kicker-meta">{stat}</span>
          </div>
          <h1 className="page-title">恭喜！小鸭子学会走路啦</h1>
          {TAKEAWAY && <p className="page-sub">{TAKEAWAY}</p>}
        </div>
      </header>

      <h2 className="section-title">它是照着你的 9 条规则，一步步学会的</h2>
      <ol className="journey">
        {STATES.map((st, i) => (
          <Fragment key={st.id}>
            <li className="journey-duck" style={{ "--k": i, "--col": i * 2 + 1 }}>
              <ImageSlot path={stateImage(st.id)} crop={1} />
              <span className="journey-name">{DUCKS[st.id].name}</span>
            </li>
            {i < OPTIMIZATIONS.length && (
              <li className="journey-step" style={{ "--k": i, "--col": i * 2 + 2 }}>
                <span className="journey-arrow"><IconArrowRight size={22} /></span>
                <ul className="journey-rules">
                  {OPTIMIZATIONS[i].questions.map((q) => (
                    <li key={q.id}><IconCheck size={16} sw={3.6} />{q.options[correctKey(q)].text}</li>
                  ))}
                </ul>
              </li>
            )}
          </Fragment>
        ))}
      </ol>

      {SHOW_OTHER_DUCKS && (
        <>
          <h2 className="section-title">
            更多策略卡
            <span className="section-count">收集了 {met}/{BAD_DUCKS.length}</span>
          </h2>
          <p className="note is-flush">每一条有漏洞的规则，都会练出一只不一样的小鸭子。还没翻开的，换上那条规则训练一次就知道了。</p>
          <div className="album">
            {BAD_DUCKS.map((b) => {
              const won = state.seen.includes(b.duck);
              return (
                <button
                  key={b.duck} type="button" className={`album-card${won ? "" : " is-locked"}`}
                  aria-label={won ? `${DUCKS[b.duck].name}，点开再看看` : "还没解锁的策略卡，点开看看"}
                  onClick={() => { sfx.flip(); onOpen(b.duck); }}
                >
                  <PolicyCard duck={won ? b.duck : null} level={won ? null : levelOf(b.duck)} />
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* always on screen, like the button beside it, however long the page */}
      <footer className={`page-foot${NEXT_STAGE ? " has-nextup" : ""}`}>
        {NEXT_STAGE && (
          <aside className="nextup">
            <ImageSlot path={mascotImage("coming-soon")} crop={1.25} />
            <div>
              <h2>{NEXT_STAGE.title}</h2>
              <p>{NEXT_STAGE.text}</p>
            </div>
            <button type="button" className="nextup-go" onClick={onGround}>{NEXT_STAGE.button}<IconArrowRight size={22} /></button>
          </aside>
        )}
        <BigButton onClick={again} icon={<IconUndo />}>再玩一次</BigButton>
      </footer>
      {entry && (
        <PeekDialog
          key={entry.duck}
          entry={entry} known={state.seen.includes(entry.duck)}
          onClose={() => onOpen(null)}
          onTry={() => { sfx.go(); onOpen(null); onPeek(entry.duck); }}
          onLab={() => onLab(entry.duck)}
        />
      )}
    </section>
  );
}

// ── the card beside the full-screen sim ────────────────────────────────
// Which duck this is (where it comes from), and the one way back, always open.
// `peek` = a bad duck the student asked to see (id), else the finished duck.
export function TryCard({ peek, fallen, onBack }) {
  if (peek) {
    const bad = DUCKS[peek];
    const entry = BAD_DUCKS.find((b) => b.duck === peek);
    return (
      <Card
        tone="warn" badge="另一条规则" title={bad.name}
        sub={`这只小鸭子是照“${entry.rule}”训练出来的。`}
        footer={<BigButton onClick={onBack} icon={<IconArrowRight />}>回到成绩单</BigButton>}
      >
        <p className="panel-why">{bad.why}</p>
      </Card>
    );
  }
  const st = STATES[STATES.length - 1];
  return (
    <Card
      tone="good" badge="试一试" title={fallen ? SAY.fell.title : st.title} sub={fallen ? SAY.fell.text : st.tryText}
      footer={<BigButton onClick={onBack} icon={<IconArrowRight />}>玩好了，回到成绩单</BigButton>}
    />
  );
}
