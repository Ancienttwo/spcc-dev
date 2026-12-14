import grid from "../../data/walk/grid.json";
import type { Pos } from "./move.ts";

function stop(id: string, zh: string, en: string) {
  const spot = grid.spots.find((s) => s.id === id);
  if (!spot) throw new Error(`Missing tram stop ${id}`);
  return { id, zh, en, X: spot.at[0] as number, Y: spot.at[1] as number };
}
export const stops = [
  stop("back_gate", "後門站", "Back Gate"),
  stop("tram_side", "纜車徑站", "Tramway Path"),
] as const;
type End = 0 | 1;
export type TramView = "follow" | "front";
export type TramStatus = {
  destination: End;
  state: "board" | "waiting" | "riding";
  view: TramView;
  seconds: number;
};
export const TRIP_SECONDS = 12;

export class Tram {
  private time = 0;
  private from: End = 0;
  private to: End = 0;
  private aboard = false;
  private view: TramView = "follow";
  private status: TramStatus | null = null;

  get moving() {
    return this.time > 0;
  }
  get riding() {
    return this.aboard;
  }
  get position() {
    const t = 1 - this.time / TRIP_SECONDS;
    return this.from + (this.to - this.from) * t * t * (3 - 2 * t);
  }
  get destination() {
    return this.to;
  }
  get camera() {
    return this.aboard ? this.view : null;
  }

  arriveAt(id: string) {
    this.aboard = false;
    const end = stops.findIndex((s) => s.id === id);
    if (end !== -1) {
      this.to = this.from = end as End;
      this.time = 0;
    }
  }
  private depart(to: End) {
    this.from = this.to;
    this.to = to;
    this.time = TRIP_SECONDS;
  }
  action() {
    if (this.aboard) {
      this.view = this.view === "front" ? "follow" : "front";
    } else if (this.status?.state === "board" && !this.moving) {
      this.aboard = true;
      this.view = "follow";
      this.depart(this.status.destination);
    }
  }
  advance(dt: number) {
    if (!this.moving) return;
    this.time = Math.max(0, this.time - dt);
    if (!this.moving && this.aboard) return stops[this.to].id;
  }
  report(pos: Pos) {
    const near = stops.findIndex((s) => Math.hypot(s.X - pos.X, s.Y - pos.Y) < 3.25);
    if (!this.aboard && near < 0) {
      this.status = null;
      return null;
    }
    // Approaching on foot calls the car. Only an explicit action starts a passenger trip.
    if (!this.aboard && !this.moving && near !== this.to) this.depart(near as End);
    const state = this.aboard ? "riding" : this.moving ? "waiting" : "board";
    const destination = this.moving ? this.to : this.to === 0 ? 1 : 0;
    const seconds = Math.ceil(this.time);
    const old = this.status;
    if (
      old &&
      old.state === state &&
      old.seconds === seconds &&
      old.view === this.view &&
      old.destination === destination
    )
      return old;
    this.status = { destination, state, seconds, view: this.view };
    return this.status;
  }
}
