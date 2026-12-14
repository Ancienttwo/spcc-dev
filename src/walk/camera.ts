// Third-person follow camera: orbits the student at a fixed distance, looking at their head.
import type { Pos } from "./move.ts";

export const EYE_HEIGHT = 1.45; // metres, what the camera looks at above the feet
export const DISTANCE = 4.2;
export const PITCH_MIN = -0.25; // radians; negative looks up from below the head
export const PITCH_MAX = 1.2;
const GROUND_CLEAR = 0.4;

export type Orbit = { heading: number; pitch: number; arrival?: number };

export function clampPitch(p: number): number {
  return Math.min(PITCH_MAX, Math.max(PITCH_MIN, p));
}

/** eye and target in site metres plus height; ground(X, Y) gives the scene height there */
export function followView(
  feet: Pos & { h: number },
  orbit: Orbit,
  ground: (X: number, Y: number) => number,
) {
  // At the gate the camera opens wide over one shoulder, then settles behind
  // the student as they move. Keep clearance under the whole transition.
  const amount = orbit.arrival ?? 0;
  const distance = DISTANCE + amount * 2.75;
  const target = {
    X: feet.X + 1.51 * amount * Math.cos(orbit.heading),
    Y: feet.Y - 1.51 * amount * Math.sin(orbit.heading),
    h: feet.h + EYE_HEIGHT + 0.78 * amount,
  };
  const pitch = orbit.pitch - 0.28 * amount;
  const back = Math.cos(pitch) * distance;
  const X = target.X - Math.sin(orbit.heading) * back;
  const Y = target.Y - Math.cos(orbit.heading) * back;
  const h = Math.max(target.h + Math.sin(pitch) * distance, ground(X, Y) + GROUND_CLEAR);
  return { eye: { X, Y, h }, target };
}
