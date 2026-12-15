import type { PracticeFrame, Venue } from "./activities";
// What the Painted Valley scene (vendor/painted-valley/scene/main_spcc.js) offers the walk page on window.__tsf.
// Three's frame: x = site X, y = scene height (mPD - 62), z = 140 - site Y.

import type { Crowd } from "./crowd";
import type { Floor } from "./interior.ts";
import type { Tram } from "./tram.ts";

export type Weather = "sun" | "rain" | "mist";
export type StudentKind = "boy" | "girl";

export type SceneStudent = {
  place(x: number, y: number, z: number, heading: number): void;
  /**
   * phase: radians of the walk cycle, moved on by the distance walked, so feet keep to the ground;
   * amount: 0 standing .. 1 walking or running; run: 0 walking .. 1 running, by the real speed
   */
  pose(phase: number, amount: number, run: number): void;
  hide(): void;
  /** metres one walk cycle and one run cycle (two steps each) cover; the clips are made for these */
  strides: { walk: number; run: number };
};

export type SceneApi = {
  practice(venue: Venue): { draw(state: PracticeFrame, dt: number): void; close(): void };
  crowd: Crowd;
  ready: boolean;
  heightAt(x: number, z: number): number;
  setEye(eye: [number, number, number], at: [number, number, number], fov?: number): void;
  makeStudent(kind: StudentKind): SceneStudent;
  drawInside(
    floor: Floor,
    x: number,
    y: number,
    heading: number,
    pitch: number,
    student: SceneStudent,
    dt: number,
    elapsed: number,
  ): void;
  setWeather(mode: Weather): void;
  setTram(frame: Tram["frame"]): void;
  tick(dt: number, elapsed: number): void;
};

declare global {
  interface Window {
    __tsf?: SceneApi;
  }
}

export const toThreeZ = (Y: number) => 140 - Y;

export function sceneApi(): SceneApi {
  const api = window.__tsf;
  if (!api?.ready) throw new Error("the scene is not ready");
  return api;
}
