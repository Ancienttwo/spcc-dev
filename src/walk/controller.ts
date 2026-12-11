// The walk: a student on the walk grid, a follow camera, and a frame loop that drives the scene.
import { clampPitch, followView, type Orbit } from "./camera.ts";
import type { WalkGrid } from "./grid.ts";
import { WalkInput } from "./input.ts";
import { headingOf, type MoveInput, type Pos, step, wishVector } from "./move.ts";
import { type SceneApi, type SceneStudent, type StudentKind, toThreeZ } from "./sceneApi.ts";

const STRIDE = 1.3; // metres a full walk cycle
const TURN_RATE = 10; // how fast the student turns to face where they walk
const SWING_RATE = 6; // how fast arms and legs start and stop swinging
const FOV = 55;
const STILL: MoveInput = { forward: 0, right: 0, run: false };

/** turns `from` toward `to` (radians) by at most the share k of the gap, the short way round */
export function turnToward(from: number, to: number, k: number): number {
  const gap = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + gap * Math.min(1, k);
}

export class Walk {
  pos: Pos;
  facing: number;
  readonly orbit: Orbit;
  private phase = 0;
  private swing = 0;
  private running = false;
  private readonly student: SceneStudent;
  private input: WalkInput | null = null;
  private frame = 0;
  private last = 0;

  constructor(
    private readonly scene: SceneApi,
    private readonly grid: WalkGrid,
    kind: StudentKind,
  ) {
    this.student = scene.makeStudent(kind);
    this.pos = { X: 0, Y: 0 };
    this.facing = 0;
    this.orbit = { heading: 0, pitch: 0.28 };
    this.teleport(grid.header.start);
  }

  private ground = (X: number, Y: number) => this.scene.heightAt(X, toThreeZ(Y));

  teleport(id: string) {
    const s = this.grid.spot(id);
    this.pos = { X: s.at[0], Y: s.at[1] };
    this.facing = headingOf({ X: s.face[0], Y: s.face[1] });
    this.orbit.heading = this.facing;
  }

  /** one frame: read the player (or the move given), walk, pose, place the camera, draw */
  update(dt: number, ask?: MoveInput) {
    const turn = this.input?.takeTurn(dt);
    if (turn) {
      this.orbit.heading += turn.heading;
      this.orbit.pitch = clampPitch(this.orbit.pitch + turn.pitch);
    }
    this.walk(dt, ask ?? this.input?.read() ?? STILL);
    this.draw(dt);
  }

  private walk(dt: number, ask: MoveInput) {
    const next = step(this.grid, this.pos, wishVector(ask, this.orbit.heading), ask.run, dt);
    const moved = Math.hypot(next.X - this.pos.X, next.Y - this.pos.Y);
    if (moved > 1e-4) {
      const way = headingOf({ X: next.X - this.pos.X, Y: next.Y - this.pos.Y });
      this.facing = turnToward(this.facing, way, TURN_RATE * dt);
      this.phase += (moved / STRIDE) * Math.PI * 2;
    }
    const target = moved > 1e-4 ? 1 : 0;
    this.running = ask.run && target === 1;
    this.swing +=
      Math.sign(target - this.swing) * Math.min(Math.abs(target - this.swing), SWING_RATE * dt);
    this.pos = next;
  }

  private draw(dt: number) {
    const h = this.ground(this.pos.X, this.pos.Y);
    this.student.place(this.pos.X, h, toThreeZ(this.pos.Y), this.facing);
    this.student.pose(this.phase, this.swing, this.running);
    const { eye, target } = followView({ ...this.pos, h }, this.orbit, this.ground);
    this.scene.setEye(
      [eye.X, eye.h, toThreeZ(eye.Y)],
      [target.X, target.h, toThreeZ(target.Y)],
      FOV,
    );
    this.scene.tick(dt);
  }

  /** listens to the player on `el` and runs a frame loop until stop() */
  start(el: HTMLElement) {
    this.input = new WalkInput(el);
    const loop = (now: number) => {
      const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 1 / 60;
      this.last = now;
      this.update(dt);
      this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.frame);
    this.input?.dispose();
    this.input = null;
    this.student.hide();
  }
}
