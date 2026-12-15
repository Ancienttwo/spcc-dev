import { buildings, COURT, elevation, layoutAt, type Wing } from "./interior";

export const friends = {
  ching: ["子晴", "Ching"],
  kaLong: ["家朗", "Ka Long"],
} as const;
export const clubs = {
  basketball: {
    label: ["籃球投籃", "Basketball"],
    friend: "kaLong",
    floor: 2,
    room: "sports",
    location: ["體育館", "Sports hall"],
  },
  table: {
    label: ["乒乓球", "Table tennis"],
    friend: "kaLong",
    floor: -2,
    room: "main--2-2",
    location: ["乒乓球室", "Table tennis room"],
  },
  piano: {
    label: ["鋼琴", "Piano"],
    friend: "ching",
    floor: 3,
    room: "main-3-3",
    location: ["音樂室", "Music room"],
  },
} as const;
export type Club = keyof typeof clubs;
export const clubIds = Object.keys(clubs) as Club[];
export type Venue = { kind: Club; x: number; y: number; ground: number };
export function venueAt(wing: Wing, floor: number, id: string): Venue | undefined {
  const ground = elevation(wing, floor);
  if (id === clubs.basketball.room && floor === clubs.basketball.floor && wing === "main")
    return { kind: "basketball", x: COURT.x, y: COURT.y, ground };
  const plan = layoutAt(wing, floor);
  const room = plan.rooms.find((r) => r.id === id);
  if (!room || (room.use !== "pingpong" && room.use !== "music")) return;
  const kind = room.use === "music" ? "piano" : "table";
  const item = plan.furniture.find(
    (f) =>
      f.kind === (kind === "piano" ? "piano" : "pingpong") &&
      Math.sign(f.x) === room.side &&
      Math.abs(f.y - room.center) < 4,
  );
  if (!item) throw new Error(`Missing equipment in ${id}`);
  return { kind, x: buildings[wing].x + item.x, y: item.y, ground };
}

export const pianoSlots = [0, 0.5, 1, 1.5, 2, 3, 3.5, 4, 4.5, 5, 5.5, 6, 7];
export const pianoX = (slot: number) => (slot - 20.5) * 0.05;
export const keys = ["A", "W", "S", "E", "D", "F", "T", "G", "Y", "H", "U", "J", "K"];
export const notes = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B", "C′"];
export const phrases = [
  [0, 4, 7, 9, 7, 4, 2, 0],
  [7, 9, 11, 12, 7, 4, 5, 2, 0],
  [0, 2, 3, 7, 10, 9, 7, 5, 3, 2, 0],
] as const;
export type PracticeFrame = {
  kind: Club;
  phase: "ready" | "shot" | "incoming" | "return" | "over";
  time: number;
  score: number;
  attempts: number;
  error: number;
  note: number;
};
export const shotSeconds = 1.05;
export const hoop = { offset: 12.41, height: 3.05, radius: 0.237 };
export const ballRadius = 0.12;
export const shotSpread = 0.63;
export const shotTolerance = (hoop.radius - ballRadius) / shotSpread;
export const rallyGoal = 8;
export const power = (time: number) => Math.sin(time * 2.65 - Math.PI / 2);
export const returnStart = 0.8;
export const returnEnd = 1.06;
export const canReturn = (t: number) => t >= returnStart && t <= returnEnd;
export function createRound(kind: Club): PracticeFrame {
  return { kind, phase: "ready", time: 0, score: 0, attempts: 0, error: 0, note: -1 };
}
export function hit(s: PracticeFrame) {
  if (s.kind === "basketball" && s.phase === "ready") {
    s.error = power(s.time);
    s.attempts++;
    s.phase = "shot";
  } else if (s.kind === "table") {
    if (s.phase === "ready") s.phase = "incoming";
    else if (s.phase === "incoming") {
      if (!canReturn(s.time)) {
        s.error = s.time - (returnStart + returnEnd) / 2;
        s.phase = "over";
        return;
      }
      s.score++;
      s.phase = "return";
      // A timely tap starts the swing. Finish the inbound arc before reversing.
      s.time = Math.min(0, s.time - 1);
      return;
    } else return;
  } else return;
  s.time = 0;
}
export function advanceRound(s: PracticeFrame, dt: number) {
  if (s.phase === "over") return;
  const prev = s.time;
  s.time += dt;
  if (s.phase === "shot") {
    if (prev < shotSeconds && s.time >= shotSeconds && Math.abs(s.error) <= shotTolerance)
      s.score++;
    if (s.time >= 1.68) {
      s.phase = s.attempts === 5 ? "over" : "ready";
      s.time = 0;
    }
  } else if (s.phase === "incoming" && s.time > returnEnd) {
    s.error = 1;
    s.phase = "over";
  } else if (s.phase === "return" && s.time >= 1) {
    s.phase = s.score === rallyGoal ? "over" : "incoming";
    s.time = 0;
  }
}
export function playNote(s: PracticeFrame, phrase: readonly number[], note: number) {
  if (s.phase === "over") return;
  s.note = note;
  s.attempts++;
  if (phrase[s.score] === note) {
    s.score++;
    if (s.score === phrase.length) s.phase = "over";
  } else s.score = note === phrase[0] ? 1 : 0;
}
