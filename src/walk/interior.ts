// Imagined rooms in local metres. X goes right and Y runs down the corridor from the exit.
import type { Pos } from "./move.ts";

export type Floor = number;
export type Wing = "main" | "east";
export type Place = { id: string; zh: string; en: string };
export type Passage = Place & { destination: 2 | 3 | "front_gate" | "courtyard" };
export type Block = { x: number; y: number; w: number; d: number };
export type Furniture = Block & {
  kind:
    | "computers"
    | "lockers"
    | "mat"
    | "pingpong"
    | "weights"
    | "bed"
    | "desk"
    | "shelf"
    | "meal"
    | "serving"
    | "table"
    | "bench"
    | "piano"
    | "stage"
    | "lab"
    | "counter"
    | "plant"
    | "easel";
};
type Use =
  | "classroom"
  | "library"
  | "office"
  | "music"
  | "lab"
  | "art"
  | "dining"
  | "common"
  | "hall"
  | "computers"
  | "lockers"
  | "gym"
  | "pingpong"
  | "clinic";
type Space = Place & { use: Use };
export type Room = Space & { side: number; center: number };

export const DESK_SEAT_OFFSET = 0.32;
export const HALF_HALL = 2.4;
export const HALF_WIDTH = 10.4;
export const LENGTH = 18;
export const DOOR = 2.4;

export const EAST_X = 34;
export const STAIR_START = LENGTH + 4;
export const RUN = 3.96;
export const LANDING = STAIR_START + RUN;
export const BACK = LANDING + 2.65;
export const RADIUS = 0.27;
export const DIVIDER = 0.38;
export const COURT = { x: -34, y: 20, w: 34, d: 20 };
export const GYM_DOOR = COURT.x + COURT.w / 2;
export const bridges = [
  { main: 3, east: 5 },
  { main: 2, east: 4 },
];
export const SPORTS = 2;
export const buildings = {
  main: { min: -2, max: 5, rise: 3.9, ground: 9.2, x: 0, zh: "主樓", en: "Main" },
  east: { min: 0, max: 6, rise: 3.1, ground: 6.4, x: EAST_X, zh: "東翼", en: "East" },
};
export function levelName(floor: number) {
  return floor < 0 ? `B${-floor}` : floor === 0 ? "G/F" : `${floor}/F`;
}
export function elevation(wing: Wing, floor: number) {
  const b = buildings[wing];
  return b.ground + floor * b.rise;
}
export function wingAt(x: number): Wing {
  return x > EAST_X / 2 ? "east" : "main";
}
export function bridgeAt(wing: Wing, floor: Floor) {
  return bridges.find((link) => link[wing] === floor);
}
export function hasGym(wing: Wing, floor: Floor) {
  return wing === "main" && floor === SPORTS;
}
function plan(wing: Wing, floor: Floor, rooms: Space[]) {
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
    switch (place.use) {
      case "gym":
        for (const row of [-2.6, 0, 2.6]) {
          add("mat", 0.85, row, 2.2, 1.08);
          add("weights", -1.86, row, 1.45, 0.8);
        }
        break;
      case "lockers":
        for (const row of [-3.98, 3.98]) add("lockers", 0, row, 6.3, 0.68);
        for (const row of [-1.48, 1.48]) add("bench", 0, row, 4, 0.55);
        break;
      case "pingpong":
        for (const row of [-2.06, 2.06]) add("pingpong", 0, row, 2.74, 1.525);
        break;
      case "clinic":
        for (const row of [-2.4, 0, 2.4]) add("bed", 1.53, row, 2.1, 1.06);
        add("counter", -1.72, 2.55, 2.22, 0.81);
        break;
      case "computers":
        for (const row of [-2.52, -0.23, 2.06])
          for (const col of [-1.6, 1.6]) add("computers", col, row, 2.25, 1.31);
        break;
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
      case "dining":
        for (const side of [-1, 1]) {
          add("bench", 0.61, side * 2.85, 4, 0.55);
          add("meal", 0.61, side * 2.1, 4, 0.8);
        }
        add("serving", -2.84, 3.66, 1.68, 0.77);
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
  const structure = [
    ...walls,
    ...columns,
    ...furniture.filter((f) => ["shelf", "lockers", "easel"].includes(f.kind)),
  ];
  const obstacles = [...walls, ...columns, ...furniture];
  return {
    floor,
    wing,
    rooms: spaces,
    walls,
    columns,
    furniture,
    hall: {
      id: "corridor",
      zh: wing === "east" ? "東翼走廊" : floor === 3 ? "主樓大堂" : "主樓走廊",
      en: wing === "east" ? "East corridor" : floor === 3 ? "Entrance hall" : "Main corridor",
    },
    walkable(X: number, Y: number, camera = false) {
      // The window mullions and sills project 31 cm into the room.
      const r = camera ? 0.21 : RADIUS;
      return (
        Math.abs(X) < HALF_WIDTH - (camera ? 0.5 : 0.31 + RADIUS) &&
        Y > r &&
        (Y < LENGTH - r || Math.abs(X) < HALF_HALL - 0.6) &&
        !(camera ? structure : obstacles).some(
          (b) => Math.abs(X - b.x) < b.w / 2 + r && Math.abs(Y - b.y) < b.d / 2 + r,
        )
      );
    },
  };
}

type Schedule = Record<number, [Use, string, string][]>;
function floors(wing: Wing, schedule: Schedule): Record<number, ReturnType<typeof plan>> {
  return Object.fromEntries(
    Object.entries(schedule).map(([level, rooms]) => [
      level,
      plan(
        wing,
        Number(level),
        rooms.map(([use, zh, en], i) => ({ use, zh, en, id: `${wing}-${level}-${i}` })),
      ),
    ]),
  );
}
export const plans = floors("main", {
  [-2]: [
    ["lockers", "球隊更衣室", "Team lockers"],
    ["gym", "體適能室", "Fitness studio"],
    ["pingpong", "乒乓球室", "Table tennis"],
    ["office", "體育器材室", "Equipment room"],
  ],
  [-1]: [
    ["art", "工藝室", "Craft studio"],
    ["common", "童軍室", "Scout room"],
    ["music", "樂隊排練室", "Band room"],
    ["lockers", "儲物室", "Lockers"],
  ],
  0: [
    ["common", "小食部", "Tuck shop"],
    ["clinic", "醫療室", "Sick bay"],
    ["dining", "飯堂", "Dining room"],
    ["office", "校工室", "Caretakers"],
  ],
  1: [
    ["classroom", "中一課室", "Form 1"],
    ["classroom", "中二課室", "Form 2"],
    ["computers", "電腦室", "Computer room"],
    ["office", "教員室", "Staff room"],
  ],
  2: [
    ["hall", "禮堂", "Assembly hall"],
    ["lab", "科學實驗室", "Science lab"],
    ["art", "美術室", "Art studio"],
    ["common", "學生休息室", "Common room"],
  ],
  3: [
    ["classroom", "中三課室", "Form 3 classroom"],
    ["library", "圖書館", "Library"],
    ["office", "校務處", "School office"],
    ["music", "音樂室", "Music room"],
  ],
  4: [
    ["classroom", "中四課室", "Form 4"],
    ["classroom", "中五課室", "Form 5"],
    ["lab", "物理室", "Physics lab"],
    ["library", "自修室", "Study room"],
  ],
  5: [
    ["classroom", "中六課室", "Form 6"],
    ["classroom", "中七課室", "Form 7"],
    ["library", "校史室", "School archives"],
    ["common", "校友室", "Alumni room"],
  ],
});
export const eastPlans = floors("east", {
  0: [
    ["gym", "健身室", "Gym"],
    ["lockers", "更衣室", "Changing room"],
    ["pingpong", "乒乓球訓練室", "Table tennis"],
    ["office", "體育組", "Sports office"],
  ],
  1: [
    ["lab", "生物室", "Biology lab"],
    ["lab", "化學室", "Chemistry lab"],
    ["office", "預備室", "Prep room"],
    ["classroom", "科學課室", "Science classroom"],
  ],
  2: [
    ["computers", "語言實驗室", "Language lab"],
    ["library", "閱覽室", "Reading room"],
    ["classroom", "英文室", "English room"],
    ["classroom", "中文室", "Chinese room"],
  ],
  3: [
    ["art", "設計室", "Design studio"],
    ["computers", "多媒體室", "Media lab"],
    ["art", "素描室", "Drawing studio"],
    ["common", "攝影學會", "Photo club"],
  ],
  4: [
    ["music", "琴室", "Piano room"],
    ["hall", "演奏廳", "Recital hall"],
    ["music", "合唱室", "Choir room"],
    ["office", "音樂科辦公室", "Music office"],
  ],
  5: [
    ["common", "東翼大堂", "East lobby"],
    ["library", "資源中心", "Resource centre"],
    ["classroom", "研討室", "Seminar room"],
    ["office", "輔導室", "Guidance office"],
  ],
  6: [
    ["lab", "地理室", "Geography lab"],
    ["classroom", "數學室", "Maths room"],
    ["computers", "資訊科技室", "IT room"],
    ["common", "學生活動室", "Student clubs"],
  ],
});
export function layoutAt(wing: Wing, floor: Floor) {
  const layout = (wing === "main" ? plans : eastPlans)[floor];
  if (!layout) throw new RangeError(`Unknown ${wing} floor ${floor}`);
  return layout;
}
const stairs = { id: "stairs", zh: "樓梯", en: "Staircase" };
const bridge = { id: "bridge", zh: "東翼連廊", en: "East bridge" };
const sportsLink = { id: "sports-link", zh: "體育館通道", en: "Gym link" };
const sports = { id: "sports", zh: "體育館", en: "Sports hall" };
const landing = { id: "landing", zh: "樓梯大堂", en: "Landing" };

export function roomAt(floor: Floor, { X, Y }: Pos): Place {
  const wing = wingAt(X),
    x = X - buildings[wing].x;
  const p = layoutAt(wing, floor);
  if (sportsZone(floor, X)) return sports;
  if (X < -HALF_HALL && Y >= LENGTH) return sportsLink;
  if (Y >= STAIR_START && Math.abs(x) < HALF_HALL) return stairs;
  if (Y >= LENGTH) return Math.abs(x) > HALF_HALL ? bridge : landing;
  return (
    p.rooms.find((r) => r.side * x > HALF_HALL && Math.abs(Y - r.center) < LENGTH / 4) ?? p.hall
  );
}
function sportsZone(floor: Floor, X: number) {
  return floor === SPORTS && X < GYM_DOOR;
}
export const courtBlocks: Block[] = [
  ...[-1, 1].map((side) => ({ x: COURT.x + side * 15.2, y: COURT.y, w: 0.9, d: 1.55 })),
  ...[-1, 1].map((side) => ({ x: COURT.x, y: COURT.y + side * 9.05, w: 23, d: 1.9 })),
];

// Each side of a flight belongs to the floor it meets at the corridor.
// Crossing the centre on the half landing changes that reference, at identical world height.
export function nextLevel(floor: Floor, from: Pos, to: Pos): Floor {
  const wing = wingAt(from.X);
  if (wing !== wingAt(to.X)) {
    const link = bridgeAt(wing, floor);
    if (!link) throw new RangeError("No bridge on this level");
    return link[wingAt(to.X)];
  }
  const cx = buildings[wing].x;
  if (
    to.Y >= LANDING &&
    from.Y >= LANDING &&
    Math.max(Math.abs(to.X - cx), Math.abs(from.X - cx)) < HALF_HALL
  ) {
    if (from.X < cx && to.X >= cx) return floor + 1;
    if (from.X >= cx && to.X < cx) return floor - 1;
  }
  return floor;
}

export function insideHeight(floor: Floor, { X, Y }: Pos) {
  const wing = wingAt(X),
    b = buildings[wing],
    x = X - b.x;
  const link = bridgeAt(wing, floor);
  if (link && X >= HALF_HALL && X <= EAST_X - HALF_HALL && Y >= LENGTH) {
    const t = (X - HALF_HALL) / (EAST_X - 2 * HALF_HALL);
    return elevation("main", link.main) * (1 - t) + elevation("east", link.east) * t;
  }
  if (Math.abs(x) > HALF_HALL) return elevation(wing, floor);
  const t = Math.max(0, Math.min(1, (Y - STAIR_START) / RUN));
  return elevation(wing, floor) + ((x < 0 ? 1 : -1) * b.rise * t) / 2;
}

// The movement probe and the camera arm can cross a storey boundary before the player.
export function reachable(floor: Floor, from: Pos, X: number, Y: number, camera = false) {
  if (wingAt(X) !== wingAt(from.X) && !bridgeAt(wingAt(from.X), floor)) return false;
  return indoorOpen(nextLevel(floor, from, { X, Y }), X, Y, camera);
}

export function indoorOpen(floor: Floor, X: number, Y: number, camera = false) {
  const wing = wingAt(X),
    b = buildings[wing],
    x = X - b.x;
  if (sportsZone(floor, X)) {
    const courtEdge = Math.abs(Y - COURT.y);
    return (
      X > COURT.x - COURT.w / 2 + RADIUS &&
      courtEdge < COURT.d / 2 - RADIUS &&
      (X < GYM_DOOR - RADIUS || courtEdge < 1.65) &&
      !courtBlocks.some(
        (o) => Math.abs(X - o.x) < o.w / 2 + RADIUS && Math.abs(Y - o.y) < o.d / 2 + RADIUS,
      )
    );
  }
  if (Y > LENGTH + RADIUS && Y < STAIR_START - RADIUS) {
    const link = bridgeAt(wing, floor);
    if (link && X >= 0 && X <= EAST_X) return true;
    if (hasGym(wing, floor) && X >= GYM_DOOR && X <= 0) return true;
  }
  if (Y < LENGTH) {
    if (camera && Y < 0.54 && Math.abs(x) < 1.46) return false;
    return layoutAt(wing, floor).walkable(x, Y, camera);
  }
  if (Math.abs(x) > HALF_HALL - RADIUS || Y > BACK - RADIUS) return false;
  if (Y < LENGTH + RADIUS && Math.abs(x) > HALF_HALL - 0.6) return false;
  if (Y < STAIR_START - RADIUS) return true;
  if (Math.abs(x) < DIVIDER && Y < LANDING + DIVIDER) return false;
  if (Y >= LANDING + DIVIDER) return true;
  return x < 0 ? floor < b.max : floor > b.min;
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
export function passageAt(floor: Floor | null, { X, Y }: Pos): Passage | null {
  if (floor === null) {
    // The exterior grid stops before the columns. Include the arrival square on either side.
    if (Math.hypot(X - 20.45, Y + 4.79) < 8 && Y < -4.4) return fromGate;
    if (Math.hypot(X + 5, Y - 2) < 6.4) return fromCourt;
  } else if (Math.abs(X) < 1.82) {
    if (Y < 2.45 && floor === 3) return toGate;
    if (Y < 2.45 && floor === 2) return toCourt;
  }
  return null;
}
