import { describe, expect, it } from "vitest";
import { Walk } from "../src/walk/controller";
import { WalkGrid } from "../src/walk/grid";
import type { SceneApi, SceneStudent } from "../src/walk/sceneApi";

/** a 10 m x 10 m grid at 0.5 m, open everywhere, with one spot in the middle facing north */
function openGrid(): WalkGrid {
  const cols = 21;
  const rows = 21;
  const bits = new Uint8Array(Math.ceil((cols * rows) / 8)).fill(255);
  const spot = {
    id: "mid",
    zh: "中",
    en: "Middle",
    at: [5, 5] as [number, number],
    face: [0, 1] as [number, number],
  };
  return new WalkGrid({ x0: 0, y1: 10, step: 0.5, cols, rows, start: "mid", spots: [spot] }, bits);
}

/** a scene that only records how the student was posed */
function recordingScene() {
  const poses: { amount: number; run: boolean }[] = [];
  const student: SceneStudent = {
    place: () => {},
    pose: (_phase, amount, run) => poses.push({ amount, run }),
    hide: () => {},
  };
  const scene: SceneApi = {
    ready: true,
    heightAt: () => 0,
    setEye: () => {},
    makeStudent: () => student,
    tick: () => {},
  };
  return { scene, poses };
}

describe("Given a student standing in the open", () => {
  it("When nothing is held, Then the student is posed standing and not running", () => {
    const { scene, poses } = recordingScene();
    new Walk(scene, openGrid(), "girl").update(1 / 60);
    expect(poses.at(-1)).toEqual({ amount: 0, run: false });
  });

  it("When forward is held with run, Then the student is posed running", () => {
    const { scene, poses } = recordingScene();
    const walk = new Walk(scene, openGrid(), "boy");
    for (let i = 0; i < 30; i++) walk.update(1 / 60, { forward: 1, right: 0, run: true });
    expect(poses.at(-1)?.run).toBe(true);
    expect(poses.at(-1)?.amount).toBeGreaterThan(0.9);
  });

  it("When forward is held without run, Then the student is posed walking", () => {
    const { scene, poses } = recordingScene();
    const walk = new Walk(scene, openGrid(), "boy");
    for (let i = 0; i < 30; i++) walk.update(1 / 60, { forward: 1, right: 0, run: false });
    expect(poses.at(-1)?.run).toBe(false);
  });

  it("When run is held but the student cannot move, Then the student is not posed running", () => {
    const { scene, poses } = recordingScene();
    const walk = new Walk(scene, openGrid(), "boy");
    walk.update(1 / 60, { forward: 0, right: 0, run: true });
    expect(poses.at(-1)?.run).toBe(false);
  });
});
