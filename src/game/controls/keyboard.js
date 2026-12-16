// Keyboard input source (see controller.js for the source interface
// contract). Hold-to-command movement keys plus one-shot action keys.
//
// e.code is the PHYSICAL key position, so one map covers QWERTY and AZERTY:
// arrows / WASD (ZQSD) run + turn. No strafe - vy stays 0.

const KEYMAP = {
  ArrowUp: "fwd", KeyW: "fwd",
  ArrowDown: "back", KeyS: "back",
  ArrowLeft: "turnl", KeyA: "turnl",
  ArrowRight: "turnr", KeyD: "turnr",
};

// One-shot keys -> controller actions. Physical Q/E (A/E on AZERTY) are the
// explicit left / right kicks, mirroring the pad's LB / RB; F alternates.
// R sits (crouch-glide in roller mode - the game decides, same way the
// roll action used to). Nothing dispatches "roll" any more.
const ACTION_KEYS = {
  KeyC: "chaseToggle",
  KeyG: "groundPick",
  KeyM: "locoToggle",
  KeyR: "sitToggle",
  KeyQ: "kickL",
  KeyE: "kickR",
  KeyF: "alternateKick",
};

export class KeyboardSource {
  id = "keyboard";
  connected = true; // a keyboard is always assumed present
  command = new Float32Array(3); // [vx, 0, wz], scaled to velocity limits
  axes = { jaw: 0, orbitX: 0, orbitY: 0 }; // keyboard drives none of these
  pressed = { fwd: false, back: false, turnl: false, turnr: false };
  onAction = () => {}; // assigned by the Controller at registration

  #held = new Set(); // physical keys
  #virtual = new Set(); // on-screen D-pad (lesson), merged with #held
  #lesson = false;
  #onHeldChange = null;
  #wasMoving = false;
  #getVelocityLimits;
  // Limits snapshot so poll() only re-maps held keys when they actually
  // change (the legs <-> rollers switch); event handlers do the live work.
  #lims = [NaN, NaN, NaN];
  #onKeyDown = null;
  #onKeyUp = null;
  #onBlur = null;

  constructor({ getVelocityLimits, lesson = false, onHeldChange = null }) {
    this.#getVelocityLimits = getVelocityLimits;
    this.#lesson = lesson;
    this.#onHeldChange = onHeldChange;
  }

  // On-screen D-pad (lesson): same hold-to-command semantics as a key.
  setHeld(move, down) {
    if (!(move in this.pressed)) return;
    if (down) this.#virtual.add(move);
    else this.#virtual.delete(move);
    this.#refresh();
  }

  // Drop everything held (Space in the lesson, blur, phase changes).
  clearHeld() {
    this.#held.clear();
    this.#virtual.clear();
    this.#refresh();
  }

  init() {
    this.#onKeyDown = (e) => {
      if (this.#lesson) {
        // Teaching mode: move keys, Space (stop now) and R (restart the
        // duck) only - every other shortcut (kicks, sit, rollers) is off.
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.code === "Space") {
          e.preventDefault();
          if (!e.repeat) this.clearHeld();
          return;
        }
        const m = KEYMAP[e.code];
        if (m) {
          e.preventDefault(); // arrows must never scroll the panel
          if (e.repeat) return;
          this.#held.add(m);
          this.#refresh();
          return;
        }
        if (e.code === "KeyR" && !e.repeat) this.onAction("reset");
        return;
      }
      if (e.repeat) return;
      // Space always resets, and must not scroll the page.
      if (e.code === "Space") {
        e.preventDefault();
        this.onAction("reset");
        return;
      }
      const action = ACTION_KEYS[e.code];
      if (action) {
        this.onAction(action);
        return;
      }
      const move = KEYMAP[e.code];
      if (!move) return;
      e.preventDefault();
      this.#held.add(move);
      this.#refresh();
    };
    this.#onKeyUp = (e) => {
      const move = KEYMAP[e.code];
      if (!move) return;
      this.#held.delete(move);
      this.#refresh();
    };
    // Losing window focus drops every held key (keyup events are missed).
    this.#onBlur = () => {
      this.#held.clear();
      this.#virtual.clear();
      this.#refresh();
    };
    window.addEventListener("keydown", this.#onKeyDown);
    window.addEventListener("keyup", this.#onKeyUp);
    window.addEventListener("blur", this.#onBlur);
  }

  dispose() {
    window.removeEventListener("keydown", this.#onKeyDown);
    window.removeEventListener("keyup", this.#onKeyUp);
    window.removeEventListener("blur", this.#onBlur);
  }

  // Claims twist authority while any movement key is held.
  isActive() {
    return this.#held.size + this.#virtual.size > 0;
  }

  // The command is event-driven (recomputed on keydown/keyup/blur, so a
  // press lands the same tick, not on the next frame); poll only re-maps
  // held keys onto fresh velocity limits after a locomotion switch.
  poll() {
    const [limF, limB, limA] = this.#getVelocityLimits();
    if (limF !== this.#lims[0] || limB !== this.#lims[1] || limA !== this.#lims[2]) {
      this.#refresh();
    }
  }

  #refresh() {
    const lims = this.#getVelocityLimits();
    const [limF, limB, limA] = lims;
    this.#lims = lims;
    const held = this.#virtual.size ? new Set([...this.#held, ...this.#virtual]) : this.#held;
    this.command[0] = held.has("fwd") ? limF : held.has("back") ? limB : 0;
    this.command[2] = held.has("turnl") ? limA : held.has("turnr") ? -limA : 0;
    this.pressed.fwd = held.has("fwd");
    this.pressed.back = held.has("back");
    this.pressed.turnl = held.has("turnl");
    this.pressed.turnr = held.has("turnr");
    if (this.#onHeldChange) {
      const moving = held.size > 0;
      this.#onHeldChange(this.pressed, moving && !this.#wasMoving);
      this.#wasMoving = moving;
    }
  }
}
