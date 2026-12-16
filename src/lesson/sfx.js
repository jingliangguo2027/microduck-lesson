// Tiny synthesized UI sounds for the lesson (zero assets, works offline).
// Every tap answers with a sound + a visual change; this is the sound half.
// Independent from game/audio.js, whose mix is disabled in this build.
const MUTE_KEY = "duck-lesson-muted";
let ctx = null;
let out = null;
let muted = false;
try { muted = localStorage.getItem(MUTE_KEY) === "1"; } catch { /* private mode */ }

function ac() {
  if (muted) return null;
  try {
    if (!ctx) {
      ctx = new (window.AudioContext ?? window.webkitAudioContext)();
      out = ctx.createGain();
      out.gain.value = 0.9;
      out.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

// One enveloped oscillator note. `to` glides the pitch (for boings / slides).
function note(freq, { at = 0, dur = 0.12, type = "sine", gain = 0.14, to = null } = {}) {
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime + 0.005 + at;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(out);
  osc.start(t0);
  osc.stop(t0 + dur + 0.03);
  osc.onended = () => g.disconnect();
}

export const sfx = {
  // Generic press (D-pad, small buttons).
  tap: () => note(520, { dur: 0.06, type: "triangle", gain: 0.1 }),
  // Picking an option card: bright two-note "pop".
  pick: () => { note(660, { dur: 0.08, type: "triangle" }); note(990, { at: 0.07, dur: 0.12, type: "triangle" }); },
  // Pressed something that can't be used right now.
  deny: () => { note(196, { dur: 0.1, type: "square", gain: 0.06 }); note(165, { at: 0.09, dur: 0.14, type: "square", gain: 0.06 }); },
  // Primary button: forward motion.
  go: () => { note(523, { dur: 0.09, type: "triangle" }); note(784, { at: 0.08, dur: 0.16, type: "triangle" }); },
  // Fold / unfold, back, undo.
  flip: () => note(440, { dur: 0.09, type: "sine", gain: 0.1, to: 620 }),
  undo: () => note(620, { dur: 0.16, type: "sine", gain: 0.11, to: 330 }),
  // Training finished: it worked.
  success: () => [523, 659, 784, 1047].forEach((f, i) =>
    note(f, { at: i * 0.1, dur: i === 3 ? 0.4 : 0.14, type: "triangle", gain: 0.15 })),
  // Training finished: something is off ("uh-oh").
  oops: () => { note(392, { dur: 0.16, type: "sine", gain: 0.15, to: 370 }); note(262, { at: 0.18, dur: 0.3, type: "sine", gain: 0.15, to: 233 }); },
  // Explanation revealed / new hint appears.
  reveal: () => { note(587, { dur: 0.1, type: "sine", gain: 0.1 }); note(880, { at: 0.09, dur: 0.18, type: "sine", gain: 0.1 }); },
  // A star is won (one per passed round).
  star: () => { note(1047, { dur: 0.09, type: "triangle", gain: 0.12 }); note(1568, { at: 0.08, dur: 0.26, type: "triangle", gain: 0.12 }); },
  // The duck hit the floor.
  thud: () => { note(150, { dur: 0.2, type: "sine", gain: 0.22, to: 52 }); note(90, { dur: 0.07, type: "triangle", gain: 0.1 }); },
  // Small step forward inside an animation (training lines, checklist).
  tick: () => note(740, { dur: 0.05, type: "sine", gain: 0.07 }),
  // Training ground. A rule hands out its points (one rule after the other,
  // a step higher each); it takes some away; the thousand rounds go by (`p` =
  // how far, 0..1: the pitch climbs with the points).
  points: (i = 0) => { note(660 + i * 110, { dur: 0.07, type: "triangle", gain: 0.1 }); note(990 + i * 165, { at: 0.06, dur: 0.1, type: "triangle", gain: 0.08 }); },
  minus: () => note(330, { dur: 0.2, type: "triangle", gain: 0.1, to: 180 }),
  learn: () => [440, 554, 659].forEach((f, i) => note(f, { at: i * 0.07, dur: 0.12, type: "sine", gain: 0.09 })),
  spin: (p = 0) => note(280 + p * 620, { dur: 0.045, type: "square", gain: 0.028 }),
  // The policy card: it lands, it is turned over, and what is on it.
  land: () => { note(180, { dur: 0.16, type: "sine", gain: 0.2, to: 90 }); note(1200, { at: 0.02, dur: 0.05, type: "triangle", gain: 0.05 }); },
  turn: () => note(260, { dur: 0.42, type: "triangle", gain: 0.1, to: 1100 }),
  // (a good one: the more stars, the longer the climb)
  gold: (level = 4) => {
    const up = [523, 659, 784, 1047, 1319, 1568, 2093].slice(0, 3 + Math.round(level * 0.67));
    up.forEach((f, i) => note(f, { at: i * 0.075, dur: i === up.length - 1 ? 0.7 : 0.16, type: "triangle", gain: 0.15 }));
    if (level >= 4) [2093, 2637, 3136].forEach((f, i) => note(f, { at: 0.55 + i * 0.09, dur: 0.25, type: "sine", gain: 0.05 }));
  },
  // its stars light up one by one
  ding: (i = 0) => note(1047 * 2 ** (i / 6), { dur: 0.16, type: "triangle", gain: 0.09 }),
  // a card leaves the hand for the stage
  play: () => { note(330, { dur: 0.22, type: "triangle", gain: 0.1, to: 990 }); note(120, { at: 0.26, dur: 0.22, type: "sine", gain: 0.2, to: 60 }); },
  // the show: the three rules melt into the duck
  change: () => { note(220, { dur: 1.05, type: "sawtooth", gain: 0.035, to: 880 }); note(330, { dur: 1.05, type: "sine", gain: 0.08, to: 1320 }); },
  // "wah, wah, wah, waaah" and a boing
  funny: () => {
    [[392, 370], [370, 349], [349, 330], [330, 233]].forEach(([f, to], i) =>
      note(f, { at: 0.1 + i * 0.22, dur: i === 3 ? 0.62 : 0.2, type: "sawtooth", gain: 0.06, to }));
    note(140, { at: 1.15, dur: 0.28, type: "sine", gain: 0.16, to: 420 });
  },
  // Finished the whole game.
  fanfare: () => [523, 659, 784, 659, 784, 1047, 1319].forEach((f, i) =>
    note(f, { at: i * 0.11, dur: i === 6 ? 0.6 : 0.13, type: "triangle", gain: 0.15 })),
};

export const isMuted = () => muted;

export function setMuted(next) {
  muted = !!next;
  try { localStorage.setItem(MUTE_KEY, muted ? "1" : "0"); } catch { /* private mode */ }
  if (!muted) sfx.pick(); // unmuting answers audibly
}
