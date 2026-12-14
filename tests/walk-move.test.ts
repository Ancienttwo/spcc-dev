import { describe, expect, it } from "vitest";
import { DISTANCE, EYE_HEIGHT, followView, PITCH_MAX } from "../src/walk/camera";
import { turnToward } from "../src/walk/controller";
import { WalkGrid } from "../src/walk/grid";
import { headingOf, RUN_SPEED, step, WALK_SPEED, wishVector } from "../src/walk/move";

/** a 10 m x 10 m grid at 0.5 m, open everywhere except a wall along X = 5 (columns 10 and up) */
function walledGrid(): WalkGrid {
  const cols = 21;
  const rows = 21;
  const bits = new Uint8Array(Math.ceil((cols * rows) / 8));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < 10; c++) {
      const i = r * cols + c;
      bits[i >> 3] = (bits[i >> 3] ?? 0) | (1 << (i & 7));
    }
  return new WalkGrid({ x0: 0, y1: 10, step: 0.5, cols, rows, start: "a", spots: [] }, bits);
}

describe("Given a student and a camera heading", () => {
  it("When forward is held with the camera facing north, Then the student heads north", () => {
    const w = wishVector({ forward: 1, right: 0, run: false }, 0);
    expect(w.X).toBeCloseTo(0);
    expect(w.Y).toBeCloseTo(1);
  });

  it("When right is held with the camera facing north, Then the student heads east", () => {
    const w = wishVector({ forward: 0, right: 1, run: false }, 0);
    expect(w.X).toBeCloseTo(1);
    expect(w.Y).toBeCloseTo(0);
  });

  it("When forward is held with the camera facing east, Then the student heads east", () => {
    const w = wishVector({ forward: 1, right: 0, run: false }, Math.PI / 2);
    expect(w.X).toBeCloseTo(1);
    expect(w.Y).toBeCloseTo(0);
  });

  it("When two keys are held at once, Then the student is no faster than with one", () => {
    const w = wishVector({ forward: 1, right: 1, run: false }, 0);
    expect(Math.hypot(w.X, w.Y)).toBeCloseTo(1);
  });

  it("When the student faces along a direction, Then headingOf turns it back into the heading", () => {
    expect(headingOf(wishVector({ forward: 1, right: 0, run: false }, 1.1))).toBeCloseTo(1.1);
  });
});

describe("Given the student walks on the walk grid", () => {
  const grid = walledGrid();

  it("When the way ahead is open, Then one second of walking covers the walking speed", () => {
    const p = step(grid, { X: 2, Y: 2 }, { X: 0, Y: 1 }, false, 1);
    expect(p.Y - 2).toBeCloseTo(WALK_SPEED);
  });

  it("When Shift is held, Then the student covers the running speed", () => {
    const p = step(grid, { X: 2, Y: 2 }, { X: 0, Y: 1 }, true, 1);
    expect(p.Y - 2).toBeCloseTo(RUN_SPEED);
  });

  it("When the student walks straight at the wall, Then they stop short of it", () => {
    let p = { X: 3, Y: 5 };
    for (let i = 0; i < 100; i++) p = step(grid, p, { X: 1, Y: 0 }, false, 0.05);
    expect(grid.walkable(p.X, p.Y)).toBe(true);
    expect(p.X).toBeLessThan(4.75);
  });

  it("When the student walks into the wall at an angle, Then they slide along it", () => {
    let p = { X: 4.4, Y: 2 };
    for (let i = 0; i < 20; i++)
      p = step(grid, p, { X: Math.SQRT1_2, Y: Math.SQRT1_2 }, false, 0.05);
    expect(p.Y).toBeGreaterThan(2.9);
    expect(grid.walkable(p.X, p.Y)).toBe(true);
  });

  it("When nothing is held, Then the student stays where they are", () => {
    expect(step(grid, { X: 2, Y: 2 }, { X: 0, Y: 0 }, false, 1)).toEqual({ X: 2, Y: 2 });
  });
});

describe("Given the follow camera behind the student", () => {
  const flat = () => 0;

  it("When the camera looks north and level, Then it sits south of the student at head height", () => {
    const { eye, target } = followView({ X: 0, Y: 0, h: 0 }, { heading: 0, pitch: 0 }, flat);
    expect(target.h).toBeCloseTo(EYE_HEIGHT);
    expect(eye.Y).toBeCloseTo(-DISTANCE);
    expect(eye.h).toBeCloseTo(EYE_HEIGHT);
  });

  it("keeps the student in view when the gate is framed in portrait", () => {
    const aspect = 390 / 844;
    const feet = { X: 0, Y: 0, h: 0 };
    const orbit = { heading: 0, pitch: 0.28, arrival: 1 };
    const { eye, target } = followView(feet, orbit, flat, aspect);
    const halfWidth = Math.abs(eye.Y) * Math.tan((55 * Math.PI) / 360) * aspect;
    expect(Math.abs(target.X) + 0.3).toBeLessThan(halfWidth);
    expect(target.X).toBeLessThan(followView(feet, orbit, flat).target.X);
  });

  it("When the camera is tilted down, Then it rises above the student", () => {
    const { eye } = followView({ X: 0, Y: 0, h: 0 }, { heading: 0, pitch: PITCH_MAX }, flat);
    expect(eye.h).toBeGreaterThan(EYE_HEIGHT + 3);
  });

  it("When a bank rises behind the student, Then the camera stays above the ground", () => {
    const bank = (_X: number, Y: number) => (Y < -1 ? 5 : 0);
    const { eye } = followView({ X: 0, Y: 0, h: 0 }, { heading: 0, pitch: 0 }, bank);
    expect(eye.h).toBeGreaterThan(5);
  });

  it("When the student turns to face a new way, Then they turn the short way round", () => {
    const turned = turnToward(3, -3, 0.5);
    expect(turned).toBeGreaterThan(3);
  });
});
