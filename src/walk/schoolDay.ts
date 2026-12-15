import {
  DESK_SEAT_OFFSET,
  type Floor,
  type Furniture,
  layoutAt,
  type Room,
  type Wing,
} from "./interior";

export const BREAK = 24;
export const CLASS = 60;
const CYCLE = BREAK + CLASS;

export function phaseAt(elapsed: number) {
  const t = elapsed % CYCLE;
  const teaching = t >= BREAK;
  return { teaching, time: teaching ? t - BREAK : t, duration: teaching ? CLASS : BREAK };
}

export type Period = {
  lesson: number;
  teaching: boolean;
  seconds: number;
  classroom?: Room;
};

export class SchoolDay {
  elapsed = 0;
  private previous?: Period;

  constructor(private readonly ring?: (teaching: boolean) => void) {}

  advance(dt: number) {
    const before = phaseAt(this.elapsed).teaching;
    this.elapsed += dt;
    const now = phaseAt(this.elapsed).teaching;
    if (before !== now) this.ring?.(now);
  }

  startLesson() {
    const t = this.elapsed % CYCLE;
    if (t < BREAK) this.advance(BREAK - t);
  }

  report(wing: Wing, floor: Floor, id: string) {
    const { time, teaching, duration } = phaseAt(this.elapsed);
    const seconds = Math.ceil(duration - time);
    const lesson = 1 + Math.floor(this.elapsed / CYCLE);
    const classroom = layoutAt(wing, floor).rooms.find((r) => r.use === "classroom" && r.id === id);
    const old = this.previous;
    if (
      old &&
      old.lesson === lesson &&
      old.seconds === seconds &&
      old.teaching === teaching &&
      old.classroom === classroom
    )
      return old;
    this.previous = { lesson, teaching, seconds, classroom };
    return this.previous;
  }
}

// Each pupil retraces the same aisle on the next bell. Distances are in metres,
// so the animator can use the stride stored on the rig even when walking back.
export function classroomGroup(room: Room, furniture: Furniture[]) {
  const desks = furniture.filter(
    (f) => f.kind === "desk" && Math.sign(f.x) === room.side && Math.abs(f.y - room.center) < 4,
  );
  return { desks, lanes: [classRoute(room, 0, desks), classRoute(room, 1, desks)] };
}
function classRoute(room: Room, lane: number, desks: Furniture[]) {
  const seat = desks[lane === 0 ? 5 : 2];
  if (!seat) throw new Error(`Missing desk in ${room.id}`);
  const sign = room.side;
  const y = room.center - 0.18;
  const hall = sign * (lane === 0 ? 0.84 : 1.15);
  const away = room.center < 9 ? 1 : -1;
  return {
    seatY: seat.y - DESK_SEAT_OFFSET,
    points: [
      { x: hall, y: y + away * (lane === 0 ? 9 : 13) },
      { x: hall, y },
      { x: seat.x, y },
    ],
  };
}

export function studentAt(route: ReturnType<typeof classRoute>, elapsed: number, lane: number) {
  const { time, teaching: entering } = phaseAt(elapsed);
  const delay = entering ? lane * 1.45 : (1 - lane) * 1.45;
  const points = route.points;
  const movingTime = time - delay - (entering ? 0 : 0.75);
  let d = Math.max(0, movingTime * 1.34);
  const travelled = d;
  for (let i = 1; i < points.length; i++) {
    const a = points[entering ? i - 1 : points.length - i],
      b = points[entering ? i : points.length - 1 - i];
    if (!a || !b) throw new Error("Missing class waypoint");
    const dx = b.x - a.x,
      dy = b.y - a.y,
      len = Math.hypot(dx, dy);
    if (d < len) {
      const sit = entering ? 0 : Math.min(1, Math.max(0, -movingTime / 0.75));
      let heading = Math.atan2(dx, dy);
      const next = points[entering ? i + 1 : points.length - 2 - i];
      if (next && len - d < 0.53) {
        const turn = Math.atan2(next.x - b.x, next.y - b.y) - heading;
        heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - (len - d) / 0.53);
      } else if (entering && !next) {
        heading *= Math.min(1, (len - d) / 0.47);
      } else if (!entering && i === 1) {
        heading *= Math.min(1, (1 - sit) * 1.8);
      }
      return {
        x: a.x + (dx * d) / len,
        y: a.y + (dy * d) / len + (route.seatY - a.y) * sit,
        heading,
        travelled,
        walking: travelled > 0,
        sit,
      };
    }
    d -= len;
  }
  const end = entering ? points.at(-1) : points[0];
  if (!end) throw new Error("Empty class route");
  const sit = entering ? Math.min(1, d / (1.34 * 0.75)) : 0;
  return {
    x: end.x,
    y: end.y + (route.seatY - end.y) * sit,
    heading: entering ? 0 : lane === 0 ? 0 : Math.PI,
    travelled: travelled - d,
    walking: false,
    sit,
  };
}
