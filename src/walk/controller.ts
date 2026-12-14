// The walk: a student on the walk grid, a follow camera, and a frame loop that drives the scene.
import { clampPitch, followView, type Orbit } from "./camera.ts";
import type { WalkGrid } from "./grid.ts";
import { WalkInput } from "./input.ts";
import {
  type Floor,
  LENGTH,
  type Passage,
  type Place,
  passageAt,
  plans,
  roomAt,
} from "./interior.ts";
import {
  approach,
  headingOf,
  type MoveInput,
  type Pos,
  RUN_SPEED,
  slide,
  travel,
  WALK_SPEED,
  wishVector,
} from "./move.ts";
import { type SceneApi, type SceneStudent, type StudentKind, toThreeZ } from "./sceneApi.ts";

const TURN_RATE = 10; // how fast the student turns to face where they walk
const ACCEL = 9; // how fast the speed closes on what the player asks for, per second
const BLEND = 14; // how fast the pose follows the speed, per second
const REST = 0.03; // metres a second; slower than this the student is standing
const FOV = 55;
const STILL: MoveInput = { forward: 0, right: 0, run: false };

/** turns `from` toward `to` (radians) by at most the share k of the gap, the short way round */
export function turnToward(from: number, to: number, k: number): number {
  const gap = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + gap * Math.min(1, k);
}

/** a blend this close to 0 or 1 is that end, so a still student is exactly still */
function settle(x: number): number {
  return x < 0.002 ? 0 : x > 0.998 ? 1 : x;
}

export type Location = {
  floor: Floor | null;
  room: Place | null;
  passage: Passage | null;
  outside: string;
};

export class Walk {
  private floor: Floor | null = null;
  private outside = "";
  private location?: Location;

  pos: Pos;
  facing: number;
  readonly orbit: Orbit;
  private phase = 0;
  private velocity: Pos = { X: 0, Y: 0 };
  private amount = 0;
  private run = 0;
  private readonly student: SceneStudent;
  private input: WalkInput | null = null;
  private frame = 0;
  private last = 0;

  constructor(
    private readonly scene: SceneApi,
    private readonly grid: WalkGrid,
    kind: StudentKind,
    private readonly onLocation?: (location: Location) => void,
  ) {
    this.student = scene.makeStudent(kind);
    this.pos = { X: 0, Y: 0 };
    this.facing = 0;
    this.orbit = { heading: 0, pitch: 0.28 };
    this.teleport(grid.header.start);
  }

  private ground = (X: number, Y: number) => this.scene.heightAt(X, toThreeZ(Y));

  private report() {
    const room = this.floor ? roomAt(this.floor, this.pos) : null;
    const passage = passageAt(this.floor, this.pos);
    if (
      this.location?.room === room &&
      this.location.passage === passage &&
      this.location.outside === this.outside
    )
      return;
    this.location = { room, passage, floor: this.floor, outside: this.outside };
    this.onLocation?.(this.location);
  }

  takePassage() {
    const door = this.location?.passage;
    if (!door) return;
    if (typeof door.destination === "string") {
      this.teleport(door.destination);
      return;
    }
    const stairs = this.floor !== null;
    this.floor = door.destination;
    this.student.hide();
    this.amount = this.run = 0;
    this.pos = { X: 0, Y: stairs ? LENGTH - 1.55 : 1.55 };
    this.velocity = { X: 0, Y: 0 };
    this.orbit.heading = this.facing = stairs ? Math.PI : 0;
    this.orbit.pitch = 0.04;
    this.orbit.arrival = 0;
    this.report();
  }

  teleport(id: string) {
    const s = this.grid.spot(id);
    this.floor = null;
    this.outside = id;
    this.pos = { X: s.at[0], Y: s.at[1] };
    this.facing = headingOf({ X: s.face[0], Y: s.face[1] });
    this.velocity = { X: 0, Y: 0 };
    this.orbit.pitch = 0.28;
    this.orbit.arrival = id === "front_gate" ? 1 : 0;
    this.orbit.heading = this.facing + this.orbit.arrival * 0.17;
    this.facing = this.orbit.heading;
    this.report();
  }

  /** one frame: read the player (or the move given), walk, pose, place the camera, draw */
  update(dt: number, ask?: MoveInput) {
    const turn = this.input?.takeTurn(dt);
    if (turn) {
      this.orbit.heading += turn.heading;
      this.orbit.pitch = clampPitch(this.orbit.pitch + turn.pitch);
    }
    const movement = ask ?? this.input?.read() ?? STILL;
    const active = movement.forward || movement.right || turn?.heading || turn?.pitch;
    const amount = this.orbit.arrival;
    if (amount && (active || amount < 1)) this.orbit.arrival = Math.max(0, amount - dt);
    this.walk(dt, movement);
    this.report();
    this.draw(dt);
  }

  private walk(dt: number, ask: MoveInput) {
    const wish = wishVector(ask, this.orbit.heading);
    const top = ask.run ? RUN_SPEED : WALK_SPEED;
    const v = this.velocity;
    const go = { X: wish.X * top, Y: wish.Y * top };
    const dX = travel(v.X, go.X, ACCEL, dt);
    const dY = travel(v.Y, go.Y, ACCEL, dt);
    this.velocity = { X: approach(v.X, go.X, ACCEL, dt), Y: approach(v.Y, go.Y, ACCEL, dt) };
    const still = Math.hypot(this.velocity.X, this.velocity.Y) < REST;
    if (still) this.velocity = { X: 0, Y: 0 };
    const next = still
      ? this.pos
      : slide(this.floor ? plans[this.floor] : this.grid, this.pos, dX, dY);
    const moved = Math.hypot(next.X - this.pos.X, next.Y - this.pos.Y);
    if (moved > 0) {
      const way = headingOf({ X: next.X - this.pos.X, Y: next.Y - this.pos.Y });
      this.facing = turnToward(this.facing, way, TURN_RATE * dt);
    }
    if (this.floor) {
      this.pos = next;
      return;
    }
    this.pose(moved / dt, dt);
    // one cycle per stride, the stride each person's clips are made for (tools/characters/rig_m2m.py)
    const { walk, run } = this.student.strides;
    this.phase += (moved / (walk + (run - walk) * this.run)) * Math.PI * 2;
    this.pos = next;
  }

  /** the pose follows how fast the student really goes, so a wall stops the legs too */
  private pose(speed: number, dt: number) {
    const share = (speed - WALK_SPEED) / (RUN_SPEED - WALK_SPEED);
    this.amount = settle(approach(this.amount, Math.min(1, speed / WALK_SPEED), BLEND, dt));
    this.run = settle(approach(this.run, Math.min(1, Math.max(0, share)), BLEND, dt));
  }

  private draw(dt: number) {
    if (this.floor) {
      this.scene.drawInside(
        this.floor,
        this.pos.X,
        this.pos.Y,
        this.orbit.heading,
        this.orbit.pitch,
      );
      return;
    }
    const h = this.ground(this.pos.X, this.pos.Y);
    this.student.place(this.pos.X, h, toThreeZ(this.pos.Y), this.facing);
    this.student.pose(this.phase, this.amount, this.run);
    const aspect = globalThis.innerHeight ? globalThis.innerWidth / globalThis.innerHeight : 1;
    const { eye, target } = followView({ ...this.pos, h }, this.orbit, this.ground, aspect);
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
      if (!document.querySelector("dialog[open]")) this.update(dt);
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
