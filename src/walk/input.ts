// Keyboard, mouse and touch, turned into a move (forward, right) and camera turns.
// Phone: a thumb on the left 40% of the screen is a joystick; anywhere else, dragging turns the camera.
// Computer: WASD or the arrow keys walk, Shift runs, Q and E or dragging with the mouse turn the camera.
import type { MoveInput } from "./move.ts";

const STICK_RADIUS = 56; // pixels of thumb travel for a full push
const TURN_PER_PIXEL = 0.006; // radians
const RUN_PUSH = 0.92; // a joystick pushed this far runs
const KEY_TURN = 1.8; // radians a second while Q or E is held

export type Turn = { heading: number; pitch: number };

export class WalkInput {
  private keys = new Set<string>();
  private stick: { id: number; x0: number; y0: number; x: number; y: number } | null = null;
  private drag: { id: number; x: number; y: number } | null = null;
  private turn: Turn = { heading: 0, pitch: 0 };
  private readonly off: Array<() => void> = [];

  constructor(private readonly el: HTMLElement) {
    this.on(window, "keydown", (e) => {
      if (!(e.target instanceof Element && e.target.closest("dialog")))
        this.keys.add((e as KeyboardEvent).code);
    });
    this.on(window, "keyup", (e) => this.keys.delete((e as KeyboardEvent).code));
    this.on(window, "blur", () => this.keys.clear());
    this.on(el, "pointerdown", (e) => this.down(e as PointerEvent));
    this.on(window, "pointermove", (e) => this.move(e as PointerEvent));
    this.on(window, "pointerup", (e) => this.up(e as PointerEvent));
    this.on(window, "pointercancel", (e) => this.up(e as PointerEvent));
  }

  private on(t: EventTarget, type: string, fn: (e: Event) => void) {
    t.addEventListener(type, fn);
    this.off.push(() => t.removeEventListener(type, fn));
  }

  private down(e: PointerEvent) {
    const leftThumb = e.pointerType === "touch" && e.clientX < this.el.clientWidth * 0.4;
    if (leftThumb && !this.stick)
      this.stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
    else if (!this.drag) this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }

  private move(e: PointerEvent) {
    if (this.stick?.id === e.pointerId) {
      this.stick.x = e.clientX;
      this.stick.y = e.clientY;
    } else if (this.drag?.id === e.pointerId) {
      this.turn.heading += (e.clientX - this.drag.x) * TURN_PER_PIXEL;
      this.turn.pitch += (e.clientY - this.drag.y) * TURN_PER_PIXEL;
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
    }
  }

  private up(e: PointerEvent) {
    if (this.stick?.id === e.pointerId) this.stick = null;
    if (this.drag?.id === e.pointerId) this.drag = null;
  }

  private held(...codes: string[]) {
    return codes.some((c) => this.keys.has(c)) ? 1 : 0;
  }

  /** the move asked for this frame */
  read(): MoveInput {
    if (this.stick) {
      const dx = (this.stick.x - this.stick.x0) / STICK_RADIUS;
      const dy = (this.stick.y0 - this.stick.y) / STICK_RADIUS;
      const push = Math.min(1, Math.hypot(dx, dy));
      return { forward: dy, right: dx, run: push > RUN_PUSH };
    }
    const forward = this.held("KeyW", "ArrowUp") - this.held("KeyS", "ArrowDown");
    const right = this.held("KeyD", "ArrowRight") - this.held("KeyA", "ArrowLeft");
    return { forward, right, run: this.held("ShiftLeft", "ShiftRight") === 1 };
  }

  /** camera turns since the last call, in radians; dt is the frame time, for Q and E */
  takeTurn(dt = 1 / 60): Turn {
    const t = this.turn;
    t.heading += (this.held("KeyE") - this.held("KeyQ")) * KEY_TURN * dt;
    this.turn = { heading: 0, pitch: 0 };
    return t;
  }

  dispose() {
    for (const f of this.off) f();
  }
}
