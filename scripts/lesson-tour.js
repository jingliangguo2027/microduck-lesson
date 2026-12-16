// Layout check for the lesson, run in the browser against the dev server.
// It plays all three rounds the way a student does, with one wrong rule in
// each (so the loophole steps are covered) and one more training "to see", then
// the report, and tells for every step, at the current window size:
//   scroll  how far the lesson column has to scroll (0 = it fits);
//   btn     where the primary button sits (OUT = not on screen);
//   WIDE    elements sticking out sideways;  SMALL  text under 16 px;
//   CUT     text wider than its box;  OVER  content taller than its box;
//   guide   what the guide card says at that moment.
//
// Usage (dev server only - it drives the lesson through window.__lesson):
//   1. npm run dev, open /?stage=walk at the window size to check, wait for it to load;
//   2. in the console:  await import("/scripts/lesson-tour.js"); await __tour(); console.log(__report());
// About a minute, with the browser tab in front. Reload before a second run.
(() => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const q = (s) => document.querySelector(s);
  const qa = (s) => [...document.querySelectorAll(s)];
  const fin = () => { for (const a of document.getAnimations()) { try { a.finish(); } catch (e) { /* infinite */ } } };
  const locked = () => window.__store.getState().lessonInputLocked;
  const cls = () => q(".lesson").className;
  const L = () => window.__lesson;
  const pump = async (ms, until) => {
    const t0 = performance.now();
    while (performance.now() - t0 < ms) {
      window.__gameApi.frame(1 / 60);
      if (until && until()) break;
      await sleep(16);
    }
    window.rl.render();
  };
  const settle = async () => { await sleep(350); await pump(5000, () => !locked()); fin(); };
  const drive = async (m = "fwd", ms = 300) => {
    window.__gameApi.setMove(m, true); await pump(ms); window.__gameApi.setMove(m, false); await sleep(250); fin();
  };
  const waitPhase = async (p) => { for (let i = 0; i < 150; i++) { if (L().state.phase === p) return; await sleep(100); } throw new Error("phase " + p); };
  const out = [];
  const snap = (name) => {
    fin();
    const W = innerWidth, H = innerHeight;
    const gym = q(".gym:not(.is-leaving), .drill:not(.is-leaving)");
    const sheet = q(".sheet:not(.is-away)");
    const dlg = q("dialog.peek");
    const scroller = gym ? gym : dlg ? dlg.querySelector(".peek-card") : sheet ? (sheet.querySelector(".sheet-main") || sheet.querySelector(".meet-text")) : q(".panel-body");
    const btn = gym ? gym.querySelector(".reveal .bigbtn") || gym.querySelector(".bigbtn") : dlg ? dlg.querySelector(".bigbtn") : sheet ? sheet.querySelector(".bigbtn") : q(".panel .bigbtn");
    const r = btn && btn.getBoundingClientRect();
    const root = gym || dlg || sheet || q(".simui");
    const wide = [...root.querySelectorAll("*")].filter((e) => {
      if (e.closest(".confetti, .reveal-rays, .reveal-spot, .toss") || e.matches(".reveal, .reveal *:empty")) return false;
      if (e.closest(".simcard") && !e.closest(".simcard-top, .simcard-bottom")) return false;
      if (e.tagName === "IMG") return false; // bigger than its slot on purpose, and clipped by it
      const b = e.getBoundingClientRect();
      return b.width > 0 && b.height > 0 && (b.right > W + 1 || b.left < -1);
    }).slice(0, 4).map((e) => (typeof e.className === "string" && e.className) || e.tagName);
    const small = [...root.querySelectorAll("*")].filter((e) => {
      if (!e.childNodes.length || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return false;
      if (e.closest(".confetti, .pcard") || getComputedStyle(e).visibility === "hidden") return false; // a card is a picture: it is read when it is big
      return parseFloat(getComputedStyle(e).fontSize) < 16;
    }).slice(0, 4).map((e) => (typeof e.className === "string" && e.className) || e.tagName);
    const cut = [...root.querySelectorAll(".guide-title, .guide-text, .prob-name, .prob-desc, .chip-label, .chip-text, .opt-text, .bubble, .bad-words, .bigbtn, .rule-text, .rule-for, .rule-btn, .solved-one, .solved-name, .rules-title, .judge p, .pen-name, .gym-title, .gym-text, .beat, .drill-rule span, .drill-words, .reveal .pcard-name, .reveal .pcard-skill, .deck-slot.is-up .pcard-name, .deck-slot.is-up .pcard-skill")]
      .filter((e) => getComputedStyle(e).display !== "inline" && e.scrollWidth > e.clientWidth + 1)
      .slice(0, 4).map((e) => e.className);
    const over = gym ? [...gym.querySelectorAll(".gym-main, .judge, .judges, .field, .gym-say")]
      .filter((e) => e.scrollHeight > e.clientHeight + 1 || (e.matches(".judge") && e.scrollWidth > e.clientWidth + 1))
      .map((e) => `${e.className}+${e.scrollHeight - e.clientHeight}`) : [];
    const under = (sel, box, room) => { // nothing sticks out of the top of its box
      const b = gym?.querySelector(box)?.getBoundingClientRect();
      const tops = [...(gym?.querySelectorAll(sel) ?? [])].map((e) => e.getBoundingClientRect().top);
      if (b && tops.length && Math.min(...tops) < b.top + room) over.push(`${sel} ${Math.round(Math.min(...tops) - b.top)}`);
    };
    if (gym && !q(".reveal")) { under(".lane-duck", ".field", 0); under(".drill-move", ".drill-stage", 24); }
    out.push({
      name,
      guide: (gym ? q(".reveal-title") || q(".gym-title, .drill-words") : q(".guide-title"))?.innerText,
      scroll: scroller ? scroller.scrollHeight - scroller.clientHeight : null,
      btn: r ? `${Math.round(r.top)}-${Math.round(r.bottom)}/${H}${r.bottom <= H && r.top >= 0 ? "" : " OUT"}` : null,
      ...(wide.length ? { wide } : {}),
      ...(small.length ? { small } : {}),
      ...(cut.length ? { cut } : {}),
      ...(over.length ? { over } : {}),
    });
  };
  // Waits until the page takes taps again (it ignores the second half of a
  // double click), then taps.
  const tap = async (el, ms = 750) => {
    if (!el) throw new Error("nothing to tap");
    fin(); await sleep(430); el.click(); await sleep(ms); fin(); await sleep(60); fin();
  };
  const next = (ms) => tap(q(".next .bigbtn"), ms);
  const nth = (sel, id) => qa(sel)[L().state.spotted.indexOf(id)];
  const module = (id) => nth(".prob", id);
  // The hand: a card that is there, a card that is still locked.
  const hand = async (name) => {
    const box = q(".deck-hand").getBoundingClientRect();
    const over = (el) => {
      const b = el.getBoundingClientRect();
      q(".deck-hand").dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: b.left + b.width / 2, clientY: box.top + 40 }));
    };
    const slots = qa(".deck-slot");
    const rects = slots.map((x) => x.querySelector(".pcard").getBoundingClientRect());
    rects.forEach((r, i) => { if (i && r.left < rects[i - 1].right - 1) throw new Error(`cards ${i - 1} and ${i} overlap`); });
    for (const [what, el] of [["card", slots[0]], ["locked card", q(".deck-slot.is-locked")]]) {
      if (!el) continue;
      over(el); await sleep(500); fin(); snap(`${name}, ${what} raised`);
      const up = q(".deck-slot.is-up .pcard").getBoundingClientRect();
      if (up.left < 0 || up.top < 0) throw new Error("raised card off screen");
    }
    q(".deck-hand").dispatchEvent(new PointerEvent("pointerout", { bubbles: true, relatedTarget: document.body })); await sleep(350);
  };
  // The card on the table: turned over, then taken.
  const takeCard = async (name) => {
    await sleep(700); snap(`${name}, face down`);
    await tap(q(".reveal .bigbtn"), 1500); await sleep(400); snap(name);
    await tap(q(".reveal .bigbtn"), 500); await settle();
  };

  // Straight to the rules of round `r` (0..2), all picked; `wrong`: the ids of
  // the questions that get the rule with the loophole.
  const jump = async (r = 0, wrong = []) => {
    const { OPTIMIZATIONS } = await import("/src/lesson/lessonData.js");
    for (let i = 0; i < 200; i++) { if (L() && q(".bigbtn") && !q(".bigbtn").className.includes("is-blocked")) break; await sleep(150); }
    if (!window.__gameApi.frame) throw new Error("the sim has not started: reload");
    L().dispatch({ type: "START", stateIdx: r });
    await sleep(60);
    L().dispatch({ type: "SEE_RESULT" }); // the first card
    await sleep(400); await settle();
    for (const x of OPTIMIZATIONS[r].questions) L().dispatch({ type: "SPOT", questionId: x.id });
    L().dispatch({ type: "FIX" });
    for (const x of OPTIMIZATIONS[r].questions) {
      const right = x.options.a.correct ? "a" : "b";
      L().dispatch({ type: "PICK", questionId: x.id, optionKey: wrong.includes(x.id) ? (right === "a" ? "b" : "a") : right });
    }
    await sleep(300); fin();
  };

  // Every training is cut short with its own "跳过" button, except the very first
  // one, which is watched to the end. The training ground (from the report) is
  // gone through beat by beat.
  async function tour({ rounds = 3 } = {}) {
    out.length = 0;
    const { OPTIMIZATIONS, bubblesFor } = await import("/src/lesson/lessonData.js");
    const skip = async () => {
      q(".drill-skip").click(); await sleep(150);
      if (!q(".reveal")) throw new Error("no card");
    };
    const train = async (name, card) => {
      const first = L().state.trains === 0;
      await next(700); fin(); snap(`${name}, starts`);
      if (first) {
        let was = "";
        for (let i = 0; i < 260 && !q(".reveal"); i++) {
          const now = q(".drill-words")?.innerText;
          if (now && now !== was) { was = now; await sleep(350); if (!q(".reveal")) snap(`${name}: ${now}`); }
          await sleep(100);
        }
        if (!q(".reveal")) throw new Error("no card");
      } else await skip();
      await takeCard(card);
    };
    for (let i = 0; i < 200; i++) { if (q(".bigbtn") && !q(".bigbtn").className.includes("is-blocked")) break; await sleep(150); }
    fin(); snap("welcome");
    q(".bigbtn").click(); await sleep(300); await takeCard("first card");
    for (let r = 0; r < rounds; r++) {
      const right = (x) => (x.options.a.correct ? "a" : "b");
      const opt = OPTIMIZATIONS[r];
      const name = (step) => `${r + 1} ${step}`;
      if (r === 0) {
        await waitPhase("explore"); await settle(); snap(name("meet"));
        await hand(name("hand"));
        await drive(); await settle();
      }
      snap(name("bubbles"));
      const all = bubblesFor(r);
      const bubble = (text) => qa(".probs-wrap .bubble").find((b) => b.innerText.trim() === text);
      await tap(bubble(all.find((b) => !b.correct).text)); snap(name("decoy"));
      for (const b of all.filter((x) => x.correct)) { await tap(bubble(b.text)); snap(name(`found ${b.text}`)); }
      await next(); snap(name("rules"));
      // the last problem gets the wrong rule
      const bad = L().state.spotted[2];
      for (const id of [...L().state.spotted]) {
        const x = opt.questions.find((y) => y.id === id);
        const key = (right(x) === "a") === (id !== bad) ? "a" : "b";
        await tap(module(id).querySelectorAll(".opt")[key === "a" ? 0 : 1], 1100);
        snap(name(`rule ${id}`));
      }
      await tap(module(bad).querySelector("button.chip")); snap(name("change a rule"));
      await tap(module(bad).querySelector(".opt.is-selected")); // the same one again: it closes
      await train(name("training"), name("card, loophole")); await sleep(500); snap(name("loophole"));
      const pointAt = (id) => tap(nth(".rule-card", id));
      await pointAt(L().state.spotted[0]); snap(name("wrong guess"));
      await pointAt(bad); snap(name("found it"));
      await next(); snap(name("retry"));
      await tap(module(bad).querySelector(".opt:not(.is-tried)"), 1100);
      await train(name("training again"), name("card, all right")); await sleep(500); snap(name("solved"));
      // ...and once more with another rule, to see
      const rule = nth(".rule", L().state.spotted[0]);
      await tap(rule.querySelector(".is-front .rule-btn"), 900); snap(name("other rule"));
      await tap(rule.querySelector(".is-rear .rule-btn"), 900);
      await skip(); await takeCard(name("lab card")); await sleep(500); snap(name("other duck"));
      await tap(q(".backchip"), 300); await settle();
      // no button here: driving the new duck is what moves the page on
      if (q(".next .bigbtn")) throw new Error("a button on the solved page");
      const round = L().state.round;
      await drive(); await waitPhase("explore"); await sleep(900); fin();
      if (L().state.round !== round) throw new Error("the duck was put back");
      if (r < 2) {
        await tap(q(".solved .solved-look"), 800); snap(name("solved, opened again"));
        await tap(q(".rules-head .solved-look"), 800);
      }
    }
    if (rounds < 3) return out;
    await settle(); snap("last duck");
    await drive("fwd", 300); await drive("turnl", 300); snap("last duck, played");
    await next(1400); snap("report");
    q(".nextup-go").click(); await sleep(700);
    for (const what of ["try", "score", "compare", "learn"]) {
      for (let i = 0; i < 80 && !q(".gym-go.is-armed"); i++) await sleep(100);
      fin(); await sleep(50); snap(`ground, ${what}`);
      q(".gym-go .bigbtn").click(); await sleep(300);
    }
    await sleep(3000); snap("ground, 500 rounds");
    for (let i = 0; i < 100 && !q(".step-done"); i++) await sleep(100);
    await sleep(700); fin(); snap("ground, done");
    q(".gym-go .bigbtn").click(); await sleep(700);
    if (q(".gym")) throw new Error("the ground does not close");
    const locked1 = () => qa(".album-card.is-locked")[0];
    locked1().click(); await sleep(600); fin(); snap("report, a card to win");
    q("dialog.peek .bigbtn").click(); await sleep(900);
    await skip(); await takeCard("report card"); await sleep(600); fin(); snap("report, its story");
    q("dialog.peek .bigbtn").click(); await settle(); snap("back to a duck");
    return out;
  }
  // One line per step, for the console.
  const report = () => out.map((x) => `${x.name}: scroll=${x.scroll} btn=${x.btn}${x.wide ? ` WIDE=${x.wide.join(",")}` : ""}${x.small ? ` SMALL=${x.small.join(",")}` : ""}${x.cut ? ` CUT=${x.cut.join(",")}` : ""}${x.over ? ` OVER=${x.over.join(",")}` : ""}${x.guide ? ` | ${x.guide}` : ""}`).join("\n");
  Object.assign(window, { __report: report, __sleep: sleep, __q: q, __qa: qa, __fin: fin, __pump: pump, __settle: settle, __drive: drive, __cls: cls, __tour: tour, __snap: snap, __out: out, __locked: locked, __jump: jump });
  return "tour ready";
})();
