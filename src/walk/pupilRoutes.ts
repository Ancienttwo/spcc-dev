import {
  buildings,
  COURT,
  GYM_DOOR,
  HALF_HALL,
  LANDING,
  layoutAt,
  nextLevel,
  STAIR_START,
} from "./interior";
import { classroomGroup, DAY, type Session, timetable } from "./schoolDay";

type Stop = {
  x: number;
  y: number;
  floor: number;
  at: number;
  distance: number;
  sit: number;
  heading: number;
};
const bells = new Map<Session["id"], number>();
let clock = 0;
for (const session of timetable) {
  bells.set(session.id, clock);
  clock += session.duration;
}

// Compile once in school time, so revisiting a floor or skipping a period
// samples the same journey as following a pupil all the way there.
function journey(floor: number, x: number, y: number, delay: number) {
  let stagger = delay;
  let last: Stop = { floor, x, y, at: delay, distance: 0, sit: 0, heading: 0 };
  const stops = [last];
  function append(stop: Stop) {
    if (stop.at < last.at) throw new Error("Pupil cannot reach the next bell");
    stops.push(stop);
    last = stop;
  }
  function walk(x: number, y: number) {
    const dx = x - last.x,
      dy = y - last.y;
    const distance = Math.hypot(dx, dy);
    if (!distance) return;
    const stairs = Math.max(last.y, y) > STAIR_START && Math.abs(x) < HALF_HALL;
    const floor = nextLevel(last.floor, { X: last.x, Y: last.y }, { X: x, Y: y });
    append({
      floor,
      x,
      y,
      heading: Math.atan2(dx, dy),
      distance: last.distance + distance,
      at: last.at + distance / (stairs ? 1.05 : 1.45),
      sit: 0,
    });
  }
  function wait(id: Session["id"], heading: number, seatY?: number) {
    // In a single-file aisle the last pupil in is the first to leave.
    stagger = stagger === first ? second : first;
    const at = (bells.get(id) as number) + stagger;
    const aisle = last.y;
    if (seatY !== undefined) append({ ...last, heading, y: seatY, sit: 1, at: last.at + 0.75 });
    append({ ...last, heading, at });
    if (seatY !== undefined) append({ ...last, y: aisle, sit: 0, at: at + 0.75 });
  }
  function changeFloor(target: number) {
    const side = target > last.floor ? -1 : 1;
    while (last.floor !== target) {
      walk(side * 1.2, STAIR_START - 1.6);
      walk(side * 1.2, LANDING + 1.24);
      walk(-side * 1.2, LANDING + 1.24);
      walk(-side * 1.2, STAIR_START - 1.6);
    }
  }
  return { walk, wait, changeFloor, stops };
}

const first = 2,
  second = 4.4;
function schoolRoute(i: number) {
  const plan = layoutAt("main", 3);
  const room = plan.rooms.find((r) => r.id === "main-3-0");
  if (!room) throw new Error("Missing form room");
  const lane = classroomGroup(room, plan.furniture).lanes[i];
  const seat = lane?.points.at(-1);
  if (!lane || !seat) throw new Error("Missing form seat");
  const { walk, wait, changeFloor, stops } = journey(3, -0.86, 0.4, i ? second : first);
  walk(-0.86, seat.y);
  walk(seat.x, seat.y);
  wait("recess", 0, lane.seatY);
  walk(1.2, seat.y);
  changeFloor(2);
  walk(-1.2, 4.5);
  walk(3.55, 4.5);
  walk(3.55, 5.8);
  walk(i ? 7.45 : 5.95, 5.8);
  wait("lunch", Math.PI);
  walk(3.55, 5.8);
  walk(3.55, 4.5);
  walk(1.2, 4.5);
  changeFloor(0);
  walk(-1.2, 13.5);
  walk(i ? -5.65 : -8, 13.5);
  wait("art", i ? -1.6 : 1.6);
  walk(-1.2, 13.5);
  changeFloor(2);
  walk(1.2, 13.5);
  walk(i ? -7.35 : -5.45, 13.5);
  wait("club", Math.PI);
  walk(-1.2, 13.5);
  changeFloor(3);
  walk(1.2, 13.5);
  walk(i ? 4.65 : 5.65, 13.5);
  wait("home", 1.2);
  walk(0.9, 13.5);
  walk(0.9, 0.4);
  return stops;
}

function teamRoute(i: number) {
  const x = buildings.east.x;
  const { walk, stops } = journey(4, x - 0.9, 0.4, (bells.get("club") as number) + i * 2.5);
  walk(x - 0.9, COURT.y);
  walk(GYM_DOOR - 0.5, COURT.y);
  walk(GYM_DOOR - 0.5, COURT.y + 2);
  walk(COURT.x - 3, COURT.y + 2);
  walk(COURT.x - 3, COURT.y + 5);
  walk(COURT.x + 7, COURT.y + 5);
  walk(COURT.x + 7, COURT.y - 5);
  walk(COURT.x - 3, COURT.y - 5);
  walk(COURT.x - 3, COURT.y);
  walk(GYM_DOOR - 0.5, COURT.y - 2);
  walk(GYM_DOOR - 0.5, COURT.y);
  walk(1.1, COURT.y);
  walk(1.1, 0.4);
  return stops;
}

export const pupilRoutes = [schoolRoute(0), schoolRoute(1), teamRoute(0), teamRoute(1)];

export function pupilAt(stops: Stop[], elapsed: number) {
  const time = elapsed % DAY;
  const index = stops.findIndex((p) => p.at > time);
  if (index < 1) return;
  const a = stops[index - 1],
    b = stops[index];
  if (!a || !b) return;
  const t = (time - a.at) / (b.at - a.at);
  const x = a.x + (b.x - a.x) * t,
    y = a.y + (b.y - a.y) * t;
  const floor = nextLevel(a.floor, { X: a.x, Y: a.y }, { X: x, Y: y });
  const next = stops[index + 1];
  const turn = (to: number, from: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
  const blend = (seconds: number) => Math.max(0, 0.5 - seconds / 0.46);
  const heading =
    b.heading +
    turn(a.heading, b.heading) * blend(time - a.at) +
    (next ? turn(next.heading, b.heading) * blend(b.at - time) : 0);
  return {
    x,
    y,
    floor,
    heading,
    sit: a.sit + (b.sit - a.sit) * t,
    walking: b.distance > a.distance,
    travelled: a.distance + (b.distance - a.distance) * t,
  };
}
