// The robot simulation as a prototype uses it. game.js is not touched: the lab
// goes through gameApi and the handles game.js leaves on window.rl.
import { useEffect, useRef, useState } from "react";
import GameCanvas from "../scene/GameCanvas.jsx";
import { useGame, gameApi } from "../store.js";

const CANVAS_STYLE = { position: "absolute", inset: 0 };
const DUCK_VH = 0.4; // same as LessonApp.jsx
export const WALKER = "./levels/dw_5999.onnx"; // the duck that walks (s3)
export const DEFAULT_POSE = [0, -0.08726646, -0.457924, -0.00494, 0.452984, 0.34906585, 0.34906585, 0, 0, 0, 0.08726646, 0.457924, 0.00494, -0.452984];

// What the walker's servos and body do once it has come to rest. Measured in
// this page's physics (2026-12-16): after 5 s without a command, then 5 s with
// the servo targets held. The default pose is no use as a start: held still, it
// falls over within a second.
const REST_CTRL = [-0.0093, -0.2748, -0.4053, -0.1255, 0.4879, 0.2732, 0.3137, -0.0142, -0.0058, 0.0091, 0.284, 0.4112, 0.0957, -0.4616];
const REST_QPOS = [-0.5967, -0.0005, 0.1168, 1, 0.0004, 0.0097, 0.0019, -0.0115, -0.1042, -0.4357, 0.022, 0.44, 0.2607, 0.3835, -0.0141, -0.0017, 0.0115, 0.1128, 0.4228, -0.0363, -0.4323];
export const REST_HEIGHT = REST_QPOS[2];
const KNEE = [3, 12];
const HIP = [2, 11];
const ANKLE = [4, 13];

// Levers -> servo targets. hip + = thigh forwards, knee + = bent; radians. The
// ankle follows so that the sole stays level. The right leg is mirrored.
export function poseFrom({ hipL, kneeL, hipR, kneeR }) {
  const c = [...REST_CTRL];
  [[hipL, kneeL, -1], [hipR, kneeR, 1]].forEach(([hip, knee, s], leg) => {
    c[HIP[leg]] += s * hip;
    c[KNEE[leg]] -= s * knee;
    c[ANKLE[leg]] -= s * (hip - knee);
  });
  return c;
}
// ...and back: where the levers would be for these servo targets.
export function leversFrom(c) {
  return {
    hipL: -(c[2] - REST_CTRL[2]), kneeL: c[3] - REST_CTRL[3],
    hipR: c[11] - REST_CTRL[11], kneeR: -(c[12] - REST_CTRL[12]),
  };
}

// Where the feet are along the way ahead (metres): the trunk also moves when
// the duck only crouches, the feet do not.
export const feetX = () => (window.rl.data.xpos[6 * 3] + window.rl.data.xpos[15 * 3]) / 2;

const quat = () => Array.from(window.rl.data.qpos.slice(3, 7));
export function tiltDeg() {
  const [, x, y] = quat();
  return Math.acos(Math.max(-1, Math.min(1, 1 - 2 * (x * x + y * y)))) * (180 / Math.PI);
}

// The safety rope: a soft hand that turns the trunk upright and straight
// ahead. It carries no weight and does not push the duck along.
const ROPE = { k: 4, d: 0.1, yaw: 0.8 };
export function holdRope(on) {
  const { data } = window.rl;
  const f = data.xfrc_applied;
  const o = 6; // body 1 = the trunk
  if (!on) { f[o + 3] = 0; f[o + 4] = 0; f[o + 5] = 0; return; }
  const [w, x, y, z] = quat();
  const up = [2 * (x * z + w * y), 2 * (y * z - w * x)]; // the trunk's up, seen from above
  const v = Array.from(data.qvel.slice(3, 6)); // turning speed, trunk frame -> world
  const t = [2 * (y * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - y * v[0])];
  const turn = [v[0] + w * t[0] + y * t[2] - z * t[1], v[1] + w * t[1] + z * t[0] - x * t[2], v[2] + w * t[2] + x * t[1] - y * t[0]];
  const yaw = Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z));
  f[o + 3] = ROPE.k * up[1] - ROPE.d * turn[0];
  f[o + 4] = -ROPE.k * up[0] - ROPE.d * turn[1];
  f[o + 5] = -ROPE.yaw * yaw - ROPE.d * turn[2];
}

// A "policy" for game.js that is no network but a function: called 50 times a
// second, it returns the 14 servo targets. After every reset the duck starts
// from its rest pose.
export function handBrain(targets, onStart) {
  return {
    inputNames: ["obs"], outputNames: ["actions"],
    run: async () => {
      const { data, model, mujoco } = window.rl;
      if (data.time === 0) {
        REST_QPOS.forEach((q, i) => { data.qpos[i] = q; });
        mujoco.mj_forward(model, data);
        onStart?.();
      }
      const c = targets();
      return { actions: { data: Float32Array.from(c, (v, i) => v - DEFAULT_POSE[i]) } };
    },
  };
}

// Seen from the side (and a little from behind) instead of from the back: the
// legs swing across the picture. Every reset puts the camera back behind the
// duck and hooks it on again, so this keeps taking it over.
const SIDE = { out: 0.78, back: 0.2, up: 0.2 };
function useSideView(on) {
  useEffect(() => {
    if (!on) return undefined;
    let raf = 0;
    const look = () => {
      raf = requestAnimationFrame(look);
      const { rl } = window;
      if (!rl?.chaseCam || rl.respawnActive === undefined) return;
      rl.chaseCam = false;
      const t = rl.controls.target;
      rl.camera.position.set(t.x - SIDE.back, t.y + SIDE.up, t.z + SIDE.out);
      rl.camera.lookAt(t);
    };
    look();
    return () => cancelAnimationFrame(raf);
  }, [on]);
}

// The 3D stage. `onReady` runs once, when the duck is standing there.
export function SimStage({ policy = WALKER, side = false, onReady, children }) {
  const bootDone = useGame((s) => s.bootDone);
  const bootFailed = useGame((s) => s.bootFailed);
  const locked = useGame((s) => s.lessonInputLocked);
  const [entered, setEntered] = useState(false);
  const [ready, setReady] = useState(false);
  const box = useRef(null);
  const told = useRef(onReady);
  told.current = onReady;
  useSideView(side && entered);

  useEffect(() => {
    if (!bootDone) return undefined;
    const el = box.current;
    const sync = () => {
      const r = el.getBoundingClientRect();
      const H = window.innerHeight;
      gameApi.setStageCenter?.(r.left + r.width * 0.5, r.top + r.height * 0.5, window.innerWidth, H, Math.min(1, (0.6 * r.height) / (DUCK_VH * H)));
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    window.addEventListener("resize", sync);
    return () => { ro.disconnect(); window.removeEventListener("resize", sync); };
  }, [bootDone]);

  useEffect(() => {
    if (!bootDone) return undefined;
    let live = true;
    gameApi.setDuck(policy, { quick: true }).then((ok) => {
      if (!ok || !live) return;
      gameApi.setLessonLock(false);
      if (!useGame.getState().entered) {
        useGame.setState({ entered: true });
        gameApi.startEntrance();
      }
      setEntered(true);
    });
    return () => { live = false; };
  }, [bootDone, policy]);

  useEffect(() => {
    if (!entered || locked || ready) return;
    setReady(true);
    told.current?.();
  }, [entered, locked, ready]);

  return (
    <>
      <div className="sim-canvas"><GameCanvas style={CANVAS_STYLE} crt={false} paused={false} /></div>
      <div className="sim-box" ref={box}>
        {!ready && <p className="sim-wait">{bootFailed ? "小鸭子没有加载出来，刷新页面再试一次。" : "正在叫醒小鸭子……"}</p>}
        {ready && children}
      </div>
    </>
  );
}
