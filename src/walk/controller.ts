// The walk: a student on the walk grid, a follow camera, and a frame loop that drives the scene.
import { type Club, clubs } from "./activities";
import { clampPitch, followView, type Orbit } from "./camera.ts";
import type { WalkGrid } from "./grid.ts";
import { WalkInput } from "./input.ts";
import {
  buildings,
  type Floor,
  HALF_HALL,
  insideHeight,
  layoutAt,
  nextLevel,
  type Passage,
  type Place,
  passageAt,
  reachable,
  roomAt,
  STAIR_START,
  type Wing,
  wingAt,
} from "./interior.ts";
import {
  approach,
  continuousGround,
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
import { type Period, SchoolDay } from "./schoolDay.ts";
import { clearsRail, streetHeight } from "./streets.ts";
import { Tram, type TramStatus } from "./tram.ts";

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
  wing: Wing;
  room: Place | null;
  passage: Passage | null;
  outside: string;
  tram: TramStatus | null;
  period: Period | null;
};

export class Walk {
  private readonly tram = new Tram();
  private readonly day: SchoolDay;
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
    ring?: (teaching: boolean) => void,
    elapsed = 0,
    private readonly onFootfall?: (indoor: boolean, right: boolean) => void,
  ) {
    this.day = new SchoolDay(ring);
    this.day.elapsed = elapsed;
    this.student = scene.makeStudent(kind);
    this.pos = { X: 0, Y: 0 };
    this.facing = 0;
    this.orbit = { heading: 0, pitch: 0.28 };
    this.teleport(grid.header.start);
  }

  private ground = (X: number, Y: number) =>
    streetHeight(X, Y) ?? this.scene.heightAt(X, toThreeZ(Y));

  private report() {
    const room = this.floor !== null ? roomAt(this.floor, this.pos) : null;
    const tram = this.floor === null ? this.tram.report(this.pos) : null;
    const gate = Math.hypot(this.pos.X - 18, this.pos.Y + 10) < 28;
    const courtyard = Math.hypot(this.pos.X + 10, this.pos.Y - 2) < 7;
    const period =
      this.floor !== null || ((gate || courtyard) && !tram)
        ? this.day.report(
            wingAt(this.pos.X),
            this.floor,
            room?.id ?? (courtyard ? "courtyard" : "front_gate"),
          )
        : null;
    const passage = passageAt(this.floor, this.pos);
    if (
      this.location?.room === room &&
      this.location.floor === this.floor &&
      this.location.tram === tram &&
      this.location.period === period &&
      this.location.passage === passage &&
      this.location.outside === this.outside
    )
      return;
    this.location = {
      wing: wingAt(this.pos.X),
      room,
      passage,
      floor: this.floor,
      outside: this.outside,
      tram,
      period,
    };
    this.onLocation?.(this.location);
  }

  goToSession() {
    const session = this.location?.period?.session;
    if (!session) return;
    if (session.floor === null) {
      this.teleport("front_gate");
      return;
    }
    this.visit(session.floor, session.room);
  }

  goToClub(kind: Club) {
    const { floor, room } = clubs[kind];
    this.visit(floor, room, true);
  }

  private visit(floor: number, id: string, inside = false) {
    const sport = id === clubs.basketball.room;
    const room = layoutAt("main", floor).rooms.find((r) => r.id === id);
    if (!sport && !room) throw new Error(id);
    this.floor = floor;
    if (room) {
      this.pos = { X: inside ? room.side * 3.12 : 0, Y: room.center };
      this.orbit.heading = this.facing = (room.side * Math.PI) / 2;
    } else {
      this.pos = { X: -27, Y: 14.5 };
      this.orbit.heading = this.facing = -Math.PI / 2;
    }
    this.orbit.pitch = 0.08;
    this.orbit.arrival = this.amount = this.run = 0;
    this.velocity = { X: 0, Y: 0 };
    this.report();
  }

  nextSession() {
    this.day.next();
    this.report();
  }

  turnAround() {
    this.orbit.heading += Math.PI;
    this.facing = this.orbit.heading;
    this.orbit.pitch = 0.04;
    this.velocity = { X: 0, Y: 0 };
  }

  takePassage(destination?: number) {
    if (this.location?.period?.classroom) {
      this.day.startLesson();
      this.report();
      return;
    }
    if (this.location?.tram) {
      this.tram.action(destination);
      if (this.tram.riding) this.student.hide();
      this.report();
      return;
    }
    const door = this.location?.passage;
    if (!door) return;
    if (typeof door.destination === "string") {
      this.teleport(door.destination);
      return;
    }

    this.floor = door.destination;
    this.amount = this.run = 0;
    this.pos = { X: 0, Y: 3.3 };
    this.velocity = { X: 0, Y: 0 };
    this.orbit.heading = this.facing = 0;
    this.orbit.pitch = 0.04;
    this.orbit.arrival = 0;
    this.report();
  }

  teleport(id: string) {
    const s = this.grid.spot(id);
    this.tram.arriveAt(id);
    this.floor = null;
    this.outside = id;
    this.pos = { X: s.at[0], Y: s.at[1] };
    this.facing = headingOf({ X: s.face[0], Y: s.face[1] });
    this.velocity = { X: 0, Y: 0 };
    this.orbit.pitch = id === "waterfall" || id === "aviary" ? 0.1 : 0.28;
    this.orbit.arrival = id === "front_gate" ? 1 : 0;
    this.orbit.heading = this.facing + this.orbit.arrival * 0.17;
    this.facing = this.orbit.heading;
    this.report();
  }

  /** one frame: read the player (or the move given), walk, pose, place the camera, draw */
  update(dt: number, ask?: MoveInput) {
    this.day.advance(dt);
    const turn = this.input?.takeTurn(dt);
    this.tram.advance(dt);
    this.scene.setTram(this.tram.frame);
    if (this.tram.riding) {
      this.report();
      this.scene.tick(dt, this.day.elapsed);
      return;
    }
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
    const onSteps =
      this.floor !== null &&
      this.pos.Y > STAIR_START - 0.6 &&
      Math.abs(this.pos.X - buildings[wingAt(this.pos.X)].x) < HALF_HALL;
    const top = ask.run ? (onSteps ? 2.05 : RUN_SPEED) : WALK_SPEED;
    const v = this.velocity;
    const go = { X: wish.X * top, Y: wish.Y * top };
    const dX = travel(v.X, go.X, ACCEL, dt);
    const dY = travel(v.Y, go.Y, ACCEL, dt);
    this.velocity = { X: approach(v.X, go.X, ACCEL, dt), Y: approach(v.Y, go.Y, ACCEL, dt) };
    const still = Math.hypot(this.velocity.X, this.velocity.Y) < REST;
    if (still) this.velocity = { X: 0, Y: 0 };
    const level = this.floor;
    const next = still
      ? this.pos
      : slide(
          {
            walkable: (x, y) =>
              this.scene.crowd.clear(level, this.pos, x, y) &&
              (level === null
                ? this.grid.walkable(x, y) &&
                  clearsRail(x, y) &&
                  continuousGround(this.pos, x, y, this.ground)
                : reachable(level, this.pos, x, y)),
          },
          this.pos,
          dX,
          dY,
        );
    const moved = Math.hypot(next.X - this.pos.X, next.Y - this.pos.Y);
    if (moved > 0) {
      const way = headingOf({ X: next.X - this.pos.X, Y: next.Y - this.pos.Y });
      this.facing = turnToward(this.facing, way, TURN_RATE * dt);
    }
    if (level !== null) this.floor = nextLevel(level, this.pos, next);
    this.pose(moved / dt, dt);
    // one cycle per stride, the stride each person's clips are made for (tools/characters/rig_m2m.py)
    const { walk, run } = this.student.strides;
    // The exported clips plant a foot at 1/4 and 3/4 of every stride.
    const previous = Math.floor(this.phase / Math.PI + 0.5);
    this.phase += (moved / (walk + (run - walk) * this.run)) * Math.PI * 2;
    const contact = Math.floor(this.phase / Math.PI + 0.5);
    if (ask.run && moved > WALK_SPEED * dt && contact > previous)
      this.onFootfall?.(level !== null, contact % 2 === 0);
    this.pos = next;
  }

  /** the pose follows how fast the student really goes, so a wall stops the legs too */
  private pose(speed: number, dt: number) {
    const share = (speed - WALK_SPEED) / (RUN_SPEED - WALK_SPEED);
    this.amount = settle(approach(this.amount, Math.min(1, speed / WALK_SPEED), BLEND, dt));
    this.run = settle(approach(this.run, Math.min(1, Math.max(0, share)), BLEND, dt));
  }

  private draw(dt: number) {
    if (this.floor !== null) {
      const h = insideHeight(this.floor, this.pos);
      this.student.place(this.pos.X, h, -this.pos.Y, this.facing);
      this.student.pose(this.phase, this.amount, this.run);
      this.scene.drawInside(
        this.floor,
        this.pos.X,
        this.pos.Y,
        this.orbit.heading,
        this.orbit.pitch,
        this.student,
        dt,
        this.day.elapsed,
      );
      return;
    }
    const h = this.ground(this.pos.X, this.pos.Y);
    this.student.place(this.pos.X, h, toThreeZ(this.pos.Y), this.facing);
    this.student.pose(this.phase, this.amount, this.run);
    const aspect = globalThis.innerHeight ? globalThis.innerWidth / globalThis.innerHeight : 1;
    const { eye, target } = followView({ ...this.pos, h }, this.orbit, this.ground, aspect);
    // When looking across a bend, the flight behind the player can rise
    // above the camera. Clear its handrail along the entire line of sight.
    const onPath = streetHeight(this.pos.X, this.pos.Y) !== undefined;
    if (onPath) {
      for (let i = 1; i <= 8; i++) {
        const t = i / 8;
        const deck = streetHeight(
          target.X + (eye.X - target.X) * t,
          target.Y + (eye.Y - target.Y) * t,
        );
        if (deck !== undefined) {
          const aim = h + 0.8;
          eye.h = Math.max(eye.h, Math.min(h + 4.8, aim + (deck + 1.28 - aim) / Math.max(t, 0.4)));
        }
      }
    }
    this.scene.setEye(
      [eye.X, eye.h, toThreeZ(eye.Y)],
      [target.X, target.h, toThreeZ(target.Y)],
      onPath ? (aspect < 0.75 ? 74 : 62) : FOV,
    );
    this.scene.tick(dt, this.day.elapsed);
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
