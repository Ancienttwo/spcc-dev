import { type Venue, venueAt } from "./activities";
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

// A compressed fictional timetable. The same boundaries drive the scene, bell and UI.
export const timetable = [
  {
    id: "arrival",
    zh: "返學",
    en: "Arrival",
    hour: 7.75,
    duration: BREAK,
    lesson: 1,
    teaching: false,
    room: "main-3-0",
    floor: 3,
  },
  {
    id: "math",
    zh: "數學",
    en: "Maths",
    hour: 8.25,
    duration: CLASS,
    lesson: 1,
    teaching: true,
    room: "main-3-0",
    floor: 3,
  },
  {
    id: "recess",
    zh: "小息",
    en: "Recess",
    hour: 10,
    duration: BREAK,
    lesson: 2,
    teaching: false,
    room: "main-3-1",
    floor: 3,
  },
  {
    id: "science",
    zh: "科學",
    en: "Science",
    hour: 10.5,
    duration: CLASS,
    lesson: 2,
    teaching: true,
    room: "main-2-1",
    floor: 2,
  },
  {
    id: "lunch",
    zh: "午膳",
    en: "Lunch",
    hour: 12.5,
    duration: 105,
    lesson: 3,
    teaching: false,
    room: "main-0-2",
    floor: 0,
  },
  {
    id: "art",
    zh: "美術",
    en: "Art",
    hour: 13.75,
    duration: 90,
    lesson: 3,
    teaching: true,
    room: "main-2-2",
    floor: 2,
  },
  {
    id: "club",
    zh: "課外活動",
    en: "Clubs",
    hour: 15.5,
    duration: 90,
    lesson: 3,
    teaching: false,
    room: "main-3-3",
    floor: 3,
  },
  {
    id: "home",
    zh: "放學",
    en: "Dismissal",
    hour: 17,
    duration: 120,
    lesson: 3,
    teaching: false,
    room: "front_gate",
    floor: null,
  },
] as const;
export type Session = (typeof timetable)[number];
export const DAY = timetable.reduce((sum, s) => sum + s.duration, 0);

export function phaseAt(elapsed: number) {
  let time = elapsed % DAY;
  const day = Math.floor(elapsed / DAY);
  for (const session of timetable) {
    if (time < session.duration) {
      return {
        session,
        time,
        day,
        lesson: day * 3 + session.lesson,
        teaching: session.teaching,
        duration: session.duration,
      };
    }
    time -= session.duration;
  }
  throw new RangeError("Invalid school time");
}

export type Period = {
  lesson: number;
  teaching: boolean;
  seconds: number;
  classroom?: Room;
  venue?: Venue;
  session: Session;
  day: number;
  here: boolean;
};

export class SchoolDay {
  elapsed = 0;
  private previous?: Period;
  private roomId?: string;

  constructor(private readonly ring?: (teaching: boolean) => void) {}

  advance(dt: number) {
    const before = phaseAt(this.elapsed).teaching;
    this.elapsed += dt;
    const now = phaseAt(this.elapsed).teaching;
    if (before !== now) this.ring?.(now);
  }

  next() {
    const { duration, time } = phaseAt(this.elapsed);
    this.advance(duration - time);
  }

  startLesson() {
    const { session } = phaseAt(this.elapsed);
    if (session.id === "arrival" || session.id === "recess") this.next();
  }

  report(wing: Wing, floor: Floor | null, id: string) {
    const { time, teaching, duration, lesson, session, day } = phaseAt(this.elapsed);
    const seconds = Math.ceil(duration - time);
    const here = session.room === id;
    const classroom =
      floor === null
        ? undefined
        : layoutAt(wing, floor).rooms.find(
            (r) =>
              r.id === id &&
              ((here && teaching) ||
                (r.use === "classroom" && (session.id === "arrival" || session.id === "math"))),
          );
    const old = this.previous;
    if (
      old &&
      this.roomId === id &&
      old.lesson === lesson &&
      old.seconds === seconds &&
      old.session === session &&
      old.here === here &&
      old.classroom === classroom
    )
      return old;
    this.roomId = id;
    const venue = floor === null ? undefined : venueAt(wing, floor, id);
    this.previous = { lesson, teaching, seconds, classroom, session, day, here, venue };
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

// Local room coordinates, kept clear of the player path through the doorway.
export function gathering(elapsed: number) {
  const { session, time } = phaseAt(elapsed);
  const standing = (x: number, y: number, heading: number, sit = 0) => ({
    x,
    y,
    heading,
    sit,
    walking: false,
    travelled: 0,
  });
  switch (session.id) {
    case "lunch": {
      const queue = [0, 1, 2].map((i) => {
        const distance = Math.min(1.55, Math.max(0, time - (2 - i) * 0.65) * 0.95);
        return {
          ...standing(-3.68, 12.45 + i * 0.91 + distance, 0),
          walking: distance > 0 && distance < 1.55,
          travelled: distance,
        };
      });
      return [
        ...queue,
        standing(-6.51, 16.3, Math.PI, 1),
        standing(-7.51, 16.3, Math.PI, 1),
        standing(-6.51, 10.7, 0, 1),
      ];
    }
    case "recess":
      return [standing(5.2, 4.3, 1.4), standing(6.2, 4.5, -1.7)];
    case "science":
      return [standing(5, 5.8, 1.45), standing(7.3, 3.2, -0.3)];
    case "art":
      return [standing(-8.45, 14.9, 0), standing(-4.65, 14.8, 0)];
    case "club":
      return [standing(6.4, 14.5, 0.48), standing(7.42, 14.3, -0.4), standing(7.95, 13.05, -0.7)];
    default:
      return [];
  }
}
