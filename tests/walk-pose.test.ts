import { describe, expect, it } from "vitest";
import {
  advanceRound,
  clubIds,
  clubs,
  createRound,
  hit,
  phrases,
  playNote,
  shotSeconds,
  venueAt,
} from "../src/walk/activities";
import { type Location, Walk } from "../src/walk/controller";
import { Crowd } from "../src/walk/crowd";
import { WalkGrid } from "../src/walk/grid";
import {
  buildings,
  EAST_X,
  HALF_HALL,
  indoorOpen,
  insideHeight,
  LANDING,
  layoutAt,
  roomAt,
} from "../src/walk/interior";
import { RUN_SPEED, slide, WALK_SPEED } from "../src/walk/move";
import { pupilAt, pupilRoutes } from "../src/walk/pupilRoutes";
import type { SceneApi, SceneStudent } from "../src/walk/sceneApi";
import {
  BREAK,
  CLASS,
  classroomGroup,
  DAY,
  gathering,
  phaseAt,
  SchoolDay,
  studentAt,
  timetable,
} from "../src/walk/schoolDay";
import { connections, stops, Tram, tripSeconds } from "../src/walk/tram";

/** a 40 m x 40 m grid at 0.5 m, open everywhere, with one spot near the south edge facing north */
function openGrid(): WalkGrid {
  const cols = 81;
  const rows = 81;
  const bits = new Uint8Array(Math.ceil((cols * rows) / 8)).fill(255);
  const spot = {
    id: "mid",
    zh: "中",
    en: "Middle",
    at: [20, 5] as [number, number],
    face: [0, 1] as [number, number],
  };
  return new WalkGrid({ x0: 0, y1: 40, step: 0.5, cols, rows, start: "mid", spots: [spot] }, bits);
}

// the strides this student's clips are made for; the controller must move the cycle on by these
const STRIDES = { walk: 1.07, run: 2.65 };

type Pose = { phase: number; amount: number; run: number; z: number };

/** a scene that only records where the student stood and how they were posed */
function recordingScene() {
  const poses: Pose[] = [];
  let z = 0;
  const student: SceneStudent = {
    place: (_x, _y, at) => {
      z = at;
    },
    pose: (phase, amount, run) => poses.push({ phase, amount, run, z }),
    hide: () => {},
    strides: STRIDES,
  };
  const scene: SceneApi = {
    ready: true,
    practice: () => ({ draw() {}, close() {} }),
    crowd: new Crowd(),
    drawInside: () => {},
    setWeather: () => {},
    setTram: () => {},
    heightAt: () => 0,
    setEye: () => {},
    makeStudent: () => student,
    tick: () => {},
  };
  return { scene, poses };
}

const WALK = { forward: 1, right: 0, run: false };
const RUN = { forward: 1, right: 0, run: true };
const STILL = { forward: 0, right: 0, run: false };

/** runs the walk for `seconds` at `fps` holding `ask`, and returns every pose */
function hold(ask: typeof WALK, seconds: number, fps = 60, kind: "boy" | "girl" = "boy") {
  const { scene, poses } = recordingScene();
  const walk = new Walk(scene, openGrid(), kind);
  for (let i = 0; i < Math.round(seconds * fps); i++) walk.update(1 / fps, ask);
  return { walk, poses };
}

describe("Given a student standing in the open", () => {
  it("When nothing is held, Then the student is posed standing and not running", () => {
    const { poses } = hold(STILL, 1 / 60, 60, "girl");
    expect(poses.at(-1)).toMatchObject({ amount: 0, run: 0 });
  });

  it("When forward is held with run, Then the student is posed running", () => {
    const { poses } = hold(RUN, 1);
    expect(poses.at(-1)?.run).toBeGreaterThan(0.9);
    expect(poses.at(-1)?.amount).toBeGreaterThan(0.9);
  });

  it("When forward is held without run, Then the student is posed walking", () => {
    const { poses } = hold(WALK, 1);
    expect(poses.at(-1)?.run).toBe(0);
    expect(poses.at(-1)?.amount).toBeGreaterThan(0.9);
  });

  it("When run is held but the student cannot move, Then the student is not posed running", () => {
    const { poses } = hold({ forward: 0, right: 0, run: true }, 1 / 60);
    expect(poses.at(-1)?.run).toBe(0);
  });
});

describe("Given a student who starts, speeds up and stops", () => {
  it("When forward is first held, Then the student speeds up over a few frames instead of jumping to full speed", () => {
    const { poses } = hold(WALK, 3 / 60);
    const first = Math.abs((poses[1]?.z ?? 0) - (poses[0]?.z ?? 0)) * 60;
    expect(first).toBeLessThan(WALK_SPEED * 0.5);
    expect(poses[0]?.amount).toBeLessThan(0.5);
  });

  it("When run is pressed while walking, Then the walk turns into a run over several frames", () => {
    const { scene, poses } = recordingScene();
    const walk = new Walk(scene, openGrid(), "boy");
    for (let i = 0; i < 60; i++) walk.update(1 / 60, WALK);
    walk.update(1 / 60, RUN);
    expect(poses.at(-1)?.run).toBeLessThan(0.3);
    for (let i = 0; i < 60; i++) walk.update(1 / 60, RUN);
    expect(poses.at(-1)?.run).toBeGreaterThan(0.9);
  });

  it("When forward is let go, Then the student comes to rest within half a second and stays put", () => {
    const { scene, poses } = recordingScene();
    const walk = new Walk(scene, openGrid(), "boy");
    for (let i = 0; i < 60; i++) walk.update(1 / 60, WALK);
    for (let i = 0; i < 30; i++) walk.update(1 / 60, STILL);
    const z = poses.at(-1)?.z;
    expect(poses.at(-1)?.amount).toBeLessThan(0.05);
    for (let i = 0; i < 30; i++) walk.update(1 / 60, STILL);
    expect(poses.at(-1)?.z).toBe(z);
    expect(poses.at(-1)?.amount).toBe(0);
  });

  it("When the frame rate changes, Then the student goes as far and blends to a run as much", () => {
    const slow = hold(RUN, 0.5, 30).poses.at(-1);
    const fast = hold(RUN, 0.5, 120).poses.at(-1);
    expect(Math.abs((slow?.z ?? 0) - (fast?.z ?? 0))).toBeLessThan(0.03);
    expect(Math.abs((slow?.run ?? 0) - (fast?.run ?? 0))).toBeLessThan(0.03);
  });
});

describe("Given the legs follow the ground", () => {
  /** walk cycles per metre over the last second of a long hold */
  function cyclesPerMetre(ask: typeof WALK) {
    const { poses } = hold(ask, 3);
    const a = poses[poses.length - 61];
    const b = poses.at(-1);
    return (
      ((b?.phase ?? 0) - (a?.phase ?? 0)) / (2 * Math.PI) / Math.abs((b?.z ?? 0) - (a?.z ?? 0))
    );
  }

  it("When walking at full speed, Then one walk cycle covers one walking stride", () => {
    expect(cyclesPerMetre(WALK)).toBeCloseTo(1 / STRIDES.walk, 3);
  });

  it("When running at full speed, Then one cycle covers one running stride", () => {
    expect(cyclesPerMetre(RUN)).toBeCloseTo(1 / STRIDES.run, 3);
  });

  it("When running, Then the student reaches the running speed", () => {
    const { poses } = hold(RUN, 3);
    const a = poses[poses.length - 61];
    expect(Math.abs((poses.at(-1)?.z ?? 0) - (a?.z ?? 0))).toBeCloseTo(RUN_SPEED, 1);
  });
});

describe("The imagined main block", () => {
  function enter() {
    const { scene } = recordingScene();
    const grid = openGrid();
    grid.header.spots.push(
      { id: "front_gate", zh: "正門", en: "Front gate", at: [18, -12], face: [0, 1] },
      { id: "courtyard", zh: "庭院", en: "Courtyard", at: [-10, 2], face: [1, 0] },
    );
    const places: Location[] = [];
    const walk = new Walk(scene, grid, "girl", (place) => places.push(place));
    walk.teleport("front_gate");
    walk.takePassage();
    const current = () => places.at(-1) as Location;
    const heights: number[] = [];
    scene.drawInside = (level, X, Y) => {
      heights.push(insideHeight(level, { X, Y }));
    };
    function go(X: number, Y: number) {
      const dx = X - walk.pos.X,
        dy = Y - walk.pos.Y;
      walk.orbit.heading = Math.atan2(dx, dy);
      const frames = Math.round((Math.hypot(dx, dy) * 30) / WALK_SPEED);
      for (let i = 0; i < frames; i++) walk.update(1 / 30, WALK);
      for (let i = 0; i < 21; i++) walk.update(1 / 30, STILL);
      expect(
        Math.hypot(X - walk.pos.X, Y - walk.pos.Y),
        JSON.stringify({ X, Y, at: walk.pos }),
      ).toBeLessThan(0.08);
    }
    function climb(dir: number) {
      const x = buildings[current().wing].x;
      const before = current().floor as number;
      go(x - dir, 20);
      go(x - dir, LANDING + 1.2);
      expect(current().passage).toBeNull();
      go(x + dir, LANDING + 1.2);
      go(x + dir, 20);
      expect(current().floor).toBe(before + dir);
    }
    return { walk, go, climb, current, heights };
  }

  it("walks from the front gate via both flights to the courtyard and back", () => {
    const { walk, go, climb, current } = enter();
    expect(current().floor).toBe(3);
    for (const direction of [-1, 1]) {
      go(0, 20);
      climb(direction);
      go(0, 20);
      go(0, 1.55);
      expect(current().passage?.destination).toBe(direction === -1 ? "courtyard" : "front_gate");
      walk.takePassage();
      expect(current().floor).toBeNull();
      expect(current().period?.session.id).toBeDefined();
      if (direction === -1) walk.takePassage();
    }
    expect(current()).toMatchObject({ floor: null, outside: "front_gate" });
    expect(walk.pos).toEqual({ X: 18, Y: -12 });
  });

  it("crosses both bridges in both directions, visits the sports hall and climbs every storey without a height jump", () => {
    const { go, current, heights, climb } = enter();
    go(0, 20);
    for (const wing of ["main", "east"] as const) {
      const { min, max, x } = buildings[wing];
      if (wing === "east") go(x, 20);
      expect(current().wing).toBe(wing);
      const start = current().floor as number;
      for (const target of [min, max, start]) {
        while (current().floor !== target) climb(Math.sign(target - (current().floor as number)));
        expect(indoorOpen(target, x - 1, 23)).toBe(target !== max);
        expect(indoorOpen(target, x + 1, 23)).toBe(target !== min);
        expect(indoorOpen(target, x, 23)).toBe(false);
      }
      go(x, 20);
    }
    go(0, 20);
    expect(current().floor).toBe(3);
    climb(-1);
    go(EAST_X, 20);
    expect(current()).toMatchObject({ wing: "east", floor: 4 });
    go(0, 20);
    go(-17.7, 20);
    go(-17.7, 17);
    go(-34, 17);
    expect(current().room?.id).toBe("sports");
    expect(
      Math.max(...heights.slice(1).map((v, i) => Math.abs(v - (heights[i] as number)))),
    ).toBeLessThan(0.03);
  });

  it("can enter every room from its corridor, but cannot walk through walls or furniture", () => {
    for (const wing of ["main", "east"] as const) {
      const b = buildings[wing];
      for (let floor = b.min; floor <= b.max; floor++) {
        const plan = layoutAt(wing, floor);
        for (const room of plan.rooms) {
          let pos = { X: b.x, Y: room.center };
          const grid = { walkable: (x: number, y: number) => indoorOpen(floor, x, y) };
          for (let i = 0; i < 45; i++) pos = slide(grid, pos, 0.12 * room.side, 0);
          expect(roomAt(floor, pos).id).toBe(room.id);
          expect(grid.walkable(pos.X, pos.Y)).toBe(true);
          while (Math.abs(pos.X - b.x) > HALF_HALL) {
            const next = slide(grid, pos, -0.12 * room.side, 0);
            expect(next).not.toEqual(pos);
            pos = next;
          }
        }
        for (const block of [...plan.walls, ...plan.furniture])
          expect(indoorOpen(floor, block.x + b.x, block.y)).toBe(false);
      }
    }
  });
});

describe("The Peak Tram", () => {
  it("connects both walks via station platforms, suspends walking and restores it on exit", () => {
    const { scene, poses } = recordingScene();
    const grid = openGrid();
    grid.header.spots.push(
      ...connections.map((s) => ({
        ...s,
        zh: s.id,
        en: s.id,
        at: [s.X, s.Y] as [number, number],
        face: [0, 1] as [number, number],
      })),
    );
    const places: Location[] = [];
    const walk = new Walk(scene, grid, "boy", (p) => places.push(p));
    walk.teleport("kennedy_station");
    let progress = 0;
    scene.setTram = (frame) => {
      progress = frame.progress;
    };
    for (const stop of connections) {
      const before = poses.length;
      walk.takePassage();
      const origin = places.at(-1)?.tram;
      if (!origin) throw new Error("Missing platform");
      expect(origin.state).toBe("platform");
      const duration = tripSeconds(origin.destination, stop.station);
      walk.takePassage(stop.station);
      for (let i = 0; i < duration * 10; i++) walk.update(0.05, RUN);
      expect(progress).toBeCloseTo(0.5, 5);
      expect(poses).toHaveLength(before);
      for (const view of ["inside", "front", "follow"]) {
        walk.takePassage();
        expect(places.at(-1)?.tram).toMatchObject({ state: "riding", view });
      }
      for (let i = 0; i <= duration * 10; i++) walk.update(0.05, STILL);
      expect(places.at(-1)?.tram).toMatchObject({ state: "platform", destination: stop.station });
      walk.teleport(stop.id);
      walk.update(0.05, STILL);
      expect(walk.pos).toEqual({ X: stop.X, Y: stop.Y });
      expect(places.at(-1)?.tram?.state).toBe("board");
      expect(poses.length).toBeGreaterThan(before);
    }
    walk.takePassage();
    walk.takePassage();
    walk.teleport("mid");
    walk.update(0.05, STILL);
    expect(places.at(-1)?.tram).toBeNull();
  });
  it("keeps the passenger at each selected stop until the next departure", () => {
    const car = new Tram();
    const pos = connections[0];
    if (!pos) throw new Error("Missing connection");
    car.report(pos);
    car.action();
    for (const [to] of stops.entries()) {
      const from = car.report(pos)?.destination;
      car.action(to);
      expect(car.frame).toMatchObject({ from, to, progress: 0 });
      car.advance(60);
      expect(car.report(pos)).toMatchObject({ state: "platform", destination: to });
    }
  });
});

describe("Campus life", () => {
  it("rings once on each transition, including early class starts", () => {
    const bells: boolean[] = [];
    const day = new SchoolDay((teaching) => bells.push(teaching));
    day.advance(BREAK - 1);
    expect(day.report("main", 3, "main-3-0")).toMatchObject({
      teaching: false,
      seconds: 1,
      classroom: { zh: "中三課室" },
    });
    day.startLesson();
    day.startLesson();
    day.advance(CLASS);
    expect(day.report("main", 3, "corridor")).toMatchObject({
      teaching: false,
      lesson: 2,
      seconds: BREAK,
      classroom: undefined,
    });
    day.advance(BREAK);
    expect(bells).toEqual([true, false, true]);
  });
  it("takes both pupils through every classroom doorway and back to their own desks", () => {
    for (const wing of ["main", "east"] as const) {
      const building = buildings[wing];
      for (let n = building.min; n <= building.max; n++) {
        const plan = layoutAt(wing, n);
        for (const room of plan.rooms.filter((r) => r.use === "classroom")) {
          const { desks, lanes } = classroomGroup(room, plan.furniture);
          for (const lane of [0, 1]) {
            const route = lanes[lane];
            if (!route) throw new Error("Missing pupil");
            for (let t = 0; t < BREAK + 17; t += 0.1) {
              const p = studentAt(route, t, lane);
              if (p.walking && !indoorOpen(n, building.x + p.x, p.y))
                throw new Error(`Blocked route in ${room.id} at ${t}`);
            }
            const back = studentAt(route, BREAK + 18, lane);
            expect(back.sit).toBe(1);
            expect(
              desks.some(
                (d) => Math.abs(d.x - back.x) < 0.01 && Math.abs(d.y - 0.32 - back.y) < 0.01,
              ),
            ).toBe(true);
            expect(studentAt(route, BREAK - 0.1, lane).sit).toBe(0);
          }
        }
      }
    }
  });
});

it("keeps the day in sync across the gate, specialist rooms and the next morning", () => {
  const { scene } = recordingScene();
  const grid = openGrid();
  grid.header.spots.push({
    id: "front_gate",
    zh: "正門",
    en: "Gate",
    at: [18, -10],
    face: [18, -5],
  });
  const visits: Location[] = [];
  const walk = new Walk(scene, grid, "girl", (place) => visits.push(place));
  walk.teleport("front_gate");
  walk.update(BREAK);
  for (const session of timetable.slice(1)) {
    expect(visits.at(-1)?.period?.session).toBe(session);
    walk.goToSession();
    if (session.floor !== null) {
      for (let i = 0; i < 21; i++) walk.update(0.1, WALK);
      expect(visits.at(-1)?.room?.id).toBe(session.room);
      expect(Boolean(visits.at(-1)?.period?.classroom)).toBe(session.teaching);
    }
    expect(visits.at(-1)?.period?.here).toBe(true);
    walk.nextSession();
  }
  expect(visits.at(-1)?.period).toMatchObject({ lesson: 4, day: 1, session: { id: "arrival" } });
});
it("keeps activity groups clear of furniture and seats pupils only on benches", () => {
  let start = 0;
  for (const session of timetable) {
    if (session.floor !== null) {
      const plan = layoutAt("main", session.floor);
      for (let t = 0; t < session.duration; t += 0.25) {
        for (const p of gathering(start + t)) {
          const pos = { X: p.x, Y: p.y };
          if (roomAt(session.floor, pos).id !== session.room)
            throw Error(`${session.id} wrong room`);
          if (p.sit) {
            if (
              !plan.furniture.some(
                (f) =>
                  f.kind === "bench" &&
                  Math.abs(f.x - p.x) <= f.w / 2 &&
                  Math.abs(f.y - p.y) <= f.d / 2,
              )
            )
              throw Error(`${session.id} no bench`);
          } else if (!indoorOpen(session.floor, p.x, p.y))
            throw Error(`${session.id} blocked at ${p.x} ${p.y}`);
        }
      }
    }
    start += session.duration;
  }
  expect(phaseAt(start).day).toBe(1);
});

it("stops a run short of a person, permits retreat and clears contacts on a new frame", () => {
  const { scene } = recordingScene();
  const walk = new Walk(scene, openGrid(), "girl");
  scene.crowd.begin(null);
  scene.crowd.add(20, 7);
  for (let i = 0; i < 25; i++) walk.update(0.05, RUN);
  expect(walk.pos.Y).toBeGreaterThan(5.9);
  expect(walk.pos.Y).toBeLessThanOrEqual(7 - 0.62);
  const stop = walk.pos.Y;
  for (let i = 0; i < 7; i++) walk.update(0.05, { ...WALK, forward: -1 });
  expect(walk.pos.Y).toBeLessThan(stop);
  scene.crowd.begin(null);
  for (let i = 0; i < 18; i++) walk.update(0.05, RUN);
  expect(walk.pos.Y).toBeGreaterThan(7);
});

it("lets a passing walker go round the player on the open side", () => {
  const crowd = new Crowd();
  const lane = crowd.pass(0, 0, 0, 0, 0, (x) => x < 0);
  expect(lane.x).toBeLessThan(-0.62);
  expect(lane.y).toBe(0);
});

describe("Club practice", () => {
  it("lands at usable equipment in each club without changing the school clock", () => {
    const { scene } = recordingScene();
    const visits: Location[] = [];
    const walk = new Walk(scene, openGrid(), "boy", (p) => visits.push(p));
    for (const kind of clubIds) {
      walk.goToClub(kind);
      const place = visits.at(-1);
      expect(place?.period?.venue?.kind).toBe(kind);
      expect(place?.period?.seconds).toBe(BREAK);
      expect(indoorOpen(clubs[kind].floor, walk.pos.X, walk.pos.Y)).toBe(true);
    }
    expect(venueAt("east", 0, "east-0-2")?.kind).toBe("table");
    expect(venueAt("east", 4, "east-4-0")?.kind).toBe("piano");
    expect(venueAt("main", 3, "main-3-1")).toBeUndefined();
  });

  it("counts each basket once as it crosses the rim and stops after five shots", () => {
    const s = createRound("basketball");
    for (let i = 0; i < 5; i++) {
      if (i !== 1) advanceRound(s, 0.59);
      hit(s);
      hit(s);
      expect(s.attempts).toBe(i + 1);
      advanceRound(s, shotSeconds - 0.01);
      expect(s.score).toBe(i > 1 ? i - 1 : i);
      advanceRound(s, 0.02);
      advanceRound(s, 0.72);
    }
    expect(s).toMatchObject({ phase: "over", score: 4, attempts: 5 });
  });
  it("ends an early or missed return and allows eight timed exchanges", () => {
    const early = createRound("table");
    hit(early);
    hit(early);
    expect(early.phase).toBe("over");
    const late = createRound("table");
    hit(late);
    advanceRound(late, 1.1);
    expect(late.phase).toBe("over");
    const s = createRound("table");
    hit(s);
    for (let n = 0; n < 8; n++) {
      advanceRound(s, 0.93);
      hit(s);
      hit(s);
      advanceRound(s, 1.2);
    }
    expect(s).toMatchObject({ phase: "over", score: 8 });
  });
  it("starts over after a wrong piano note and accepts each unlocked phrase", () => {
    for (const phrase of phrases) {
      const s = createRound("piano");
      playNote(s, phrase, phrase[0]);
      playNote(s, phrase, 1);
      expect(s.score).toBe(0);
      for (const note of phrase) playNote(s, phrase, note);
      expect(s).toMatchObject({ phase: "over", score: phrase.length });
    }
  });
});

it("sounds only running foot contacts and stops at a wall", () => {
  for (const fps of [30, 60]) {
    const { scene, poses } = recordingScene();
    const contacts: boolean[] = [];
    const walk = new Walk(scene, openGrid(), "boy", undefined, undefined, 0, (indoor, right) => {
      expect(indoor).toBe(false);
      contacts.push(right);
    });
    for (let i = 0; i < fps; i++) walk.update(1 / fps, WALK);
    expect(contacts).toHaveLength(0);
    for (let i = 0; i < fps * 2; i++) walk.update(1 / fps, RUN);
    const phase = poses.at(-1)?.phase ?? 0;
    expect(contacts.length).toBeGreaterThanOrEqual(5);
    expect(contacts.at(-1)).toBe(Math.floor(phase / Math.PI + 0.5) % 2 === 0);
    expect(contacts.every((right, i) => !i || contacts[i - 1] !== right)).toBe(true);
    const count = contacts.length;
    scene.crowd.add(walk.pos.X, walk.pos.Y + 0.68);
    for (let i = 0; i < fps; i++) walk.update(1 / fps, RUN);
    for (let i = 0; i < fps; i++) walk.update(1 / fps, STILL);
    expect(contacts).toHaveLength(count);
  }
});

it("keeps classmates on connected floors and out of each other's path all day", () => {
  const previous = new Map<number, number>();
  for (let frame = 0; frame < DAY * 10; frame++) {
    const poses = pupilRoutes.map((route) => pupilAt(route, frame / 10));
    for (const [i, p] of poses.entries()) {
      if (!p) continue;
      const h = insideHeight(p.floor, { X: p.x, Y: p.y });
      if (!p.sit && !indoorOpen(p.floor, p.x, p.y))
        throw Error(`Blocked pupil ${i} at ${frame / 10}`);
      if (Math.abs(h - (previous.get(i) ?? h)) > 0.08)
        throw Error(`Step discontinuity at ${frame / 10}`);
      previous.set(i, h);
      for (const other of poses.slice(i + 1)) {
        if (other && p.floor === other.floor && Math.hypot(p.x - other.x, p.y - other.y) < 0.62)
          throw Error(`Overlapping pupils at ${frame / 10}`);
      }
    }
  }
  for (const [t, room] of [
    [48, "main-3-0"],
    [140, "main-2-1"],
    [242, "main-0-2"],
    [335, "main-2-2"],
    [409, "main-3-3"],
  ] as const) {
    for (const route of pupilRoutes.slice(0, 2)) {
      const pose = pupilAt(route, t);
      if (!pose) throw Error("Missing classmate");
      expect(roomAt(pose.floor, { X: pose.x, Y: pose.y }).id).toBe(room);
    }
  }
});

it("passes another pupil without steering into the player on the opposite side", () => {
  const crowd = new Crowd();
  crowd.begin(3);
  crowd.add(0, 8);
  const lane = crowd.pass(0, 8, 0, 0.7, 8, (x, y) => indoorOpen(3, x, y));
  expect(lane.x).toBeLessThan(-0.62);
});
