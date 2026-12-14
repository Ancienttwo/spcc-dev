// Imagined rooms in local metres. X goes right and Y runs down the corridor from the exit.
import type { Pos } from "./move.ts";

export type Floor = 2 | 3;
export type Place = { id: string; zh: string; en: string };
export type Passage = Place & { destination: Floor | "front_gate" | "courtyard" };
export type Block = { x: number; y: number; w: number; d: number };
export type Furniture = Block & {
  kind:
    | "desk"
    | "shelf"
    | "table"
    | "bench"
    | "piano"
    | "stage"
    | "lab"
    | "counter"
    | "plant"
    | "easel";
};
export type Room = Place & { side: number; center: number };

export const HALF_HALL = 2.4;
export const HALF_WIDTH = 10.4;
export const LENGTH = 18;
export const DOOR = 2.4;

function plan(floor: Floor, rooms: Place[]) {
  const walls: Block[] = [];
  const furniture: Furniture[] = [];
  const spaces: Room[] = [];
  for (const [i, place] of rooms.entries()) {
    const side = i % 2 === 0 ? -1 : 1;
    const center = ((i < 2 ? 1 : 3) * LENGTH) / 4;
    spaces.push({ ...place, side, center });
    const span = (LENGTH / 2 - DOOR) / 2;
    for (const end of [-1, 1]) {
      walls.push({ x: side * HALF_HALL, y: center + (end * (span + DOOR)) / 2, w: 0.18, d: span });
    }
    if (i < 2)
      walls.push({
        x: (side * (HALF_HALL + HALF_WIDTH)) / 2,
        y: LENGTH / 2,
        w: HALF_WIDTH - HALF_HALL,
        d: 0.18,
      });
    const add = (kind: Furniture["kind"], offset: number, dy: number, w: number, d: number) =>
      furniture.push({
        kind,
        x: side * ((HALF_WIDTH + HALF_HALL) / 2 + offset),
        y: center + dy,
        w,
        d,
      });
    switch (place.id) {
      case "classroom":
        for (const column of [-2.53, -0.85, 0.85, 2.53])
          for (const row of [-2.93, -1.1, 0.73]) add("desk", column, row, 0.91, 1.1);
        add("counter", 0, 2.8, 2.3, 0.78);
        break;
      case "library":
        for (const row of [-3.99, 3.99])
          for (const col of [-1.65, 1.65]) add("shelf", col, row, 3.1, 0.56);
        for (const row of [-1.51, 1.51]) add("table", 0.46, row, 3.6, 1.65);
        break;
      case "office":
        add("counter", -0.3, 0.4, 4, 0.85);
        add("shelf", 0, 3.95, 5, 0.6);
        add("bench", 0, -3.6, 3, 0.7);
        break;
      case "music":
        add("piano", 0.6, 2.96, 2.34, 1.08);
        for (const row of [-2.85, -1.5]) add("bench", 0, row, 4.2, 0.52);
        break;
      case "hall":
        add("stage", 0, 3.13, 7.55, 2.45);
        for (const row of [-2.95, -1.6, -0.25, 0.97])
          for (const col of [-1.62, 1.62]) add("bench", col, row, 2, 0.54);
        break;
      case "lab":
        for (const row of [-2.6, 0, 2.6]) add("lab", 0.3, row, 4.6, 1.22);
        break;
      case "art":
        for (const col of [-2.25, 0, 2.25]) add("easel", col, 2.6, 1.15, 0.85);
        add("table", 0, -1.8, 4.2, 1.65);
        break;
      case "common":
        for (const row of [-2.85, 2.85]) add("bench", 0, row, 4.5, 0.75);
        add("table", 0.23, 0, 2.5, 1.65);
        break;
    }
    add("plant", 3.29, -3.21, 0.58, 0.58);
  }
  for (const side of [-1, 1]) {
    furniture.push({ kind: "plant", x: side * 1.84, y: 1.04, w: 0.54, d: 0.54 });
    furniture.push({ kind: "bench", x: side * 1.87, y: 9, w: 0.68, d: 2.8 });
  }
  const columns: Block[] = [];
  for (let y = 0; y <= LENGTH; y += 3)
    for (const side of [-1, 1]) columns.push({ x: side * (HALF_HALL - 0.17), y, w: 0.44, d: 0.48 });
  const obstacles = [...walls, ...columns, ...furniture];
  return {
    floor,
    rooms: spaces,
    walls,
    columns,
    furniture,
    hall: {
      id: "corridor",
      zh: floor === 3 ? "主樓大堂" : "下層走廊",
      en: floor === 3 ? "Entrance hall" : "Lower corridor",
    },
    walkable(X: number, Y: number) {
      const r = 0.27;
      return (
        Math.abs(X) < HALF_WIDTH - r &&
        Y > r &&
        Y < LENGTH - r &&
        !obstacles.some((b) => Math.abs(X - b.x) < b.w / 2 + r && Math.abs(Y - b.y) < b.d / 2 + r)
      );
    },
  };
}

export const plans = {
  3: plan(3, [
    { id: "classroom", zh: "中三課室", en: "Form 3 classroom" },
    { id: "library", zh: "圖書館", en: "Library" },
    { id: "office", zh: "校務處", en: "School office" },
    { id: "music", zh: "音樂室", en: "Music room" },
  ]),
  2: plan(2, [
    { id: "hall", zh: "禮堂", en: "Assembly hall" },
    { id: "lab", zh: "科學實驗室", en: "Science lab" },
    { id: "art", zh: "美術室", en: "Art studio" },
    { id: "common", zh: "學生休息室", en: "Common room" },
  ]),
};

export function roomAt(floor: Floor, { X, Y }: Pos): Place {
  const p = plans[floor];
  return (
    p.rooms.find((r) => r.side * X > HALF_HALL && Math.abs(Y - r.center) < LENGTH / 4) ?? p.hall
  );
}

const fromGate: Passage = { id: "enter", zh: "進入主樓", en: "Enter main block", destination: 3 };
const fromCourt: Passage = {
  id: "return",
  zh: "從庭院進入主樓",
  en: "Enter from courtyard",
  destination: 2,
};
const toGate: Passage = {
  id: "gate",
  zh: "走出正門",
  en: "Exit to front gate",
  destination: "front_gate",
};
const toCourt: Passage = {
  id: "court",
  zh: "前往庭院",
  en: "Exit to courtyard",
  destination: "courtyard",
};
const up: Passage = { id: "up", zh: "上樓到 3 樓", en: "Up to 3/F", destination: 3 };
const down: Passage = { id: "down", zh: "下樓到 2 樓", en: "Down to 2/F", destination: 2 };
export function passageAt(floor: Floor | null, { X, Y }: Pos): Passage | null {
  if (floor === null) {
    // The exterior grid stops before the columns. Include the arrival square on either side.
    if (Math.hypot(X - 20.45, Y + 4.79) < 8 && Y < -4.4) return fromGate;
    if (Math.hypot(X + 5, Y - 2) < 6.4) return fromCourt;
  } else if (Math.abs(X) < 1.82) {
    if (Y < 2.45) return floor === 3 ? toGate : toCourt;
    if (Y > LENGTH - 2.45) return floor === 3 ? down : up;
  }
  return null;
}
