import stops from "../../data/tram.json";
import grid from "../../data/walk/grid.json";
import type { Pos } from "./move.ts";

export { stops };
export const connections = stops.flatMap(({ access }, station) => {
  if (!access) return [];
  const spot = grid.spots.find((s) => s.id === access);
  if (!spot) throw new Error(`Missing tram connection ${access}`);
  return [{ id: access, station, X: spot.at[0] as number, Y: spot.at[1] as number }];
});
export type TramView = "follow" | "front" | "inside";
export const nextView = { follow: "inside", inside: "front", front: "follow" } as const;
export type TramStatus = {
  destination: number;
  state: "board" | "platform" | "riding";
  view: TramView;
  seconds: number;
};
export function tripSeconds(from: number, to: number) {
  const a = stops[from],
    b = stops[to];
  if (!a || !b) throw new Error("Unknown station");
  return 4 + Math.round(Math.hypot(a.X - b.X, a.Y - b.Y) / 26);
}

export class Tram {
  private time = 0;
  private duration = 1;
  private from = stops.findIndex((s) => s.access !== undefined);
  private to = this.from;
  private aboard = false;
  private view: TramView = "follow";
  private status: TramStatus | null = null;

  get riding() {
    return this.aboard;
  }
  get frame() {
    const t = 1 - this.time / this.duration;
    return {
      from: this.from,
      to: this.to,
      progress: t * t * (3 - 2 * t),
      view: this.aboard ? this.view : null,
    };
  }
  arriveAt(id: string) {
    this.aboard = false;
    this.time = 0;
    this.to = this.from = connections.find((c) => c.id === id)?.station ?? this.to;
  }
  action(destination?: number) {
    if (!this.status) return;
    if (this.time > 0) {
      this.view = nextView[this.view];
    } else if (!this.aboard) {
      this.aboard = true;
      this.view = "follow";
    } else {
      const to = destination ?? (this.to === 0 ? stops.length - 1 : 0);
      if (!stops[to] || this.to === to) return;
      this.from = this.to;
      this.to = to;
      this.time = this.duration = tripSeconds(this.from, to);
      this.view = "follow";
    }
  }
  advance(dt: number) {
    this.time = Math.max(0, this.time - dt);
    if (!this.time) this.view = "follow";
  }
  report(pos: Pos) {
    if (!this.aboard) {
      const near = connections.find((s) => Math.hypot(s.X - pos.X, s.Y - pos.Y) < 38);
      // Bring the train into view on approach. Boarding is only offered on the landing.
      if (near) this.from = this.to = near.station;
      if (!near || Math.hypot(near.X - pos.X, near.Y - pos.Y) > 1.7) {
        this.status = null;
        return null;
      }
    }
    const state = !this.aboard ? "board" : this.time ? "riding" : "platform";
    const seconds = Math.ceil(this.time);
    const old = this.status;
    if (
      old &&
      old.state === state &&
      old.seconds === seconds &&
      old.view === this.view &&
      old.destination === this.to
    )
      return old;
    this.status = { destination: this.to, state, seconds, view: this.view };
    return this.status;
  }
}
