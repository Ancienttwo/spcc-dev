// Brings up the walk once the scene and the walk grid are both in, and hands the page what it needs.
import { useCallback, useEffect, useRef, useState } from "react";
import { GATE } from "../site";
import type { Club } from "./activities";
import { SchoolBell } from "./bell";
import { type Location, Walk } from "./controller.ts";
import { loadWalk, type Spot, type WalkGrid } from "./grid.ts";
import type { MoveInput } from "./move.ts";
import { type SceneApi, type StudentKind, sceneApi, type Weather } from "./sceneApi.ts";
import { DAY, timetable } from "./schoolDay";
import { stops } from "./tram.ts";

export type WalkStage = "loading" | "choose" | "walking" | "failed";

/** for the capture script and tests: drive the walk without the frame loop */
export type WalkHandle = {
  start(kind: StudentKind, opts?: { loop?: boolean }): void;
  teleport(id: string): void;
  frame(dt: number, ask?: MoveInput): void;
  where(): { X: number; Y: number; facing: number };
};

declare global {
  interface Window {
    __walk?: WalkHandle;
  }
}

export function landingSpot(grid: WalkGrid, search: string) {
  const requested = new URLSearchParams(search).get("spot");
  return (
    grid.header.spots.find((s) => s.id === requested) ??
    grid.header.spots.find((s) => s.id === GATE) ??
    grid.spot(grid.header.start)
  );
}

const saveKey = "spcc.schoolday.v1";
function readCheckpoint() {
  try {
    const saved = JSON.parse(localStorage.getItem(saveKey) ?? "null");
    const session = timetable.find((s) => s.id === saved?.id);
    if (
      session &&
      Number.isSafeInteger(saved.day) &&
      saved.day >= 0 &&
      (saved.kind === "girl" || saved.kind === "boy")
    ) {
      let elapsed = Number(saved.day) * DAY;
      for (const s of timetable) {
        if (s === session) break;
        elapsed += s.duration;
      }
      return { session, elapsed, kind: saved.kind as StudentKind };
    }
  } catch {
    /* Optional local storage may be disabled. */
  }
}
export function useWalk(canvas: React.RefObject<HTMLCanvasElement | null>) {
  const [checkpoint, setCheckpoint] = useState<ReturnType<typeof readCheckpoint>>();
  const [stage, setStage] = useState<WalkStage>("loading");
  const [spots, setSpots] = useState<Spot[]>([]);
  const [place, setPlace] = useState<Location>();
  const current =
    place?.tram?.state === "board"
      ? stops[place.tram.destination]
      : place?.tram
        ? { id: "tram", zh: "山頂纜車", en: "Peak Tram" }
        : (place?.room ?? spots.find((s) => s.id === place?.outside));
  const parts = useRef<{ scene: SceneApi; grid: WalkGrid } | null>(null);
  const walk = useRef<Walk | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [bell] = useState(() => new SchoolBell());
  const [sound, setSound] = useState(false);
  const [weather, setWeather] = useState<Weather>("sun");
  const aboard = place?.tram?.state === "riding";
  const outside = place?.floor === null;
  useEffect(() => {
    if (!sound || !outside) return;
    function cue() {
      if (!document.hidden && !document.querySelector("dialog[open]"))
        bell.ambient(aboard, weather);
    }
    cue();
    const id = window.setInterval(cue, aboard ? 2100 : 8300);
    return () => window.clearInterval(id);
  }, [sound, outside, aboard, bell, weather]);

  const start = useCallback(
    (kind: StudentKind, loop = true, elapsed = 0) => {
      const p = parts.current;
      if (!p || walk.current) return;
      setSound(bell.enable());
      let savedPeriod: string | undefined;
      walk.current = new Walk(
        p.scene,
        p.grid,
        kind,
        (location) => {
          setPlace(location);
          const period = location.period;
          if (!period) return;
          const id = period.session.id;
          const key = period.day + id;
          if (savedPeriod === key) return;
          savedPeriod = key;
          try {
            localStorage.setItem(saveKey, JSON.stringify({ kind, day: period.day, id }));
          } catch {
            /* The walk still works without a checkpoint. */
          }
        },
        (teaching) => bell.ring(teaching),
        elapsed,
        (indoor, right) => bell.footfall(indoor, right),
      );
      const spot = landingSpot(p.grid, location.search);
      walk.current.teleport(elapsed ? "front_gate" : spot.id);
      if (elapsed) walk.current.goToSession();

      if (loop && canvas.current) walk.current.start(canvas.current);
      setStage("walking");
    },
    [canvas, bell],
  );

  useEffect(() => {
    let live = true;
    // The scene module awaits all its assets before installing the API.
    const ready = import("../../vendor/painted-valley/scene/main_spcc.js").then(sceneApi);
    Promise.all([ready, loadWalk("/scene/")])
      .then(([scene, grid]) => {
        if (!live) return;
        parts.current = { scene, grid };
        setSpots(grid.header.spots);
        setCheckpoint(readCheckpoint());
        setStage("choose");
      })
      .catch(() => live && setStage("failed"));
    return () => {
      live = false;
      walk.current?.stop();
      bell.close();
    };
  }, [bell]);

  const teleport = useCallback((id: string) => {
    if (!walk.current || !parts.current) return;
    walk.current.teleport(id);
  }, []);

  useEffect(() => {
    window.__walk = {
      start: (kind, opts) => start(kind, opts?.loop ?? true),
      teleport,
      frame: (dt, ask) => walk.current?.update(dt, ask),
      where: () => ({
        ...(walk.current?.pos ?? { X: 0, Y: 0 }),
        facing: walk.current?.facing ?? 0,
      }),
    };
    return () => {
      delete window.__walk;
    };
  }, [start, teleport]);

  const takePassage = useCallback((destination?: number) => {
    if (dialog.current) dialog.current.showModal();
    else walk.current?.takePassage(destination);
  }, []);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.code === "KeyF" &&
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !document.querySelector("dialog[open]")
      )
        takePassage();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [takePassage]);
  return {
    stage,
    checkpoint,
    spots,
    current,
    start,
    teleport,
    place,
    takePassage,
    dialog,
    sound,
    weather,
    changeWeather: (mode: Weather) => {
      parts.current?.scene.setWeather(mode);
      setWeather(mode);
    },
    toggle: () => {
      if (sound) {
        bell.mute();
        setSound(false);
      } else if (bell.enable()) {
        setSound(true);
        bell.ring(true);
      }
    },
    goToClub: (kind: Club) => walk.current?.goToClub(kind),
    goToSession: () => walk.current?.goToSession(),
    nextSession: () => walk.current?.nextSession(),
    turnAround: () => walk.current?.turnAround(),
  };
}
