// Brings up the walk once the scene and the walk grid are both in, and hands the page what it needs.
import { useCallback, useEffect, useRef, useState } from "react";
import { Walk } from "./controller.ts";
import { loadWalk, type Spot, type WalkGrid } from "./grid.ts";
import type { MoveInput } from "./move.ts";
import { type SceneApi, type StudentKind, sceneApi } from "./sceneApi.ts";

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

const SCENE_POLL_MS = 250;

function waitForScene(): Promise<SceneApi> {
  return new Promise((resolve) => {
    const poll = () =>
      window.__tsf?.ready ? resolve(sceneApi()) : setTimeout(poll, SCENE_POLL_MS);
    poll();
  });
}

export function useWalk(canvas: React.RefObject<HTMLCanvasElement | null>) {
  const [stage, setStage] = useState<WalkStage>("loading");
  const [spots, setSpots] = useState<Spot[]>([]);
  const parts = useRef<{ scene: SceneApi; grid: WalkGrid } | null>(null);
  const walk = useRef<Walk | null>(null);

  const start = useCallback(
    (kind: StudentKind, loop = true) => {
      const p = parts.current;
      if (!p || walk.current) return;
      walk.current = new Walk(p.scene, p.grid, kind);
      if (loop && canvas.current) walk.current.start(canvas.current);
      setStage("walking");
    },
    [canvas],
  );

  useEffect(() => {
    let live = true;
    void import("../../vendor/painted-valley/scene/main_spcc.js");
    Promise.all([waitForScene(), loadWalk("/scene/")])
      .then(([scene, grid]) => {
        if (!live) return;
        parts.current = { scene, grid };
        setSpots(grid.header.spots);
        setStage("choose");
      })
      .catch(() => live && setStage("failed"));
    return () => {
      live = false;
      walk.current?.stop();
    };
  }, []);

  useEffect(() => {
    window.__walk = {
      start: (kind, opts) => start(kind, opts?.loop ?? true),
      teleport: (id) => walk.current?.teleport(id),
      frame: (dt, ask) => walk.current?.update(dt, ask),
      where: () => ({
        ...(walk.current?.pos ?? { X: 0, Y: 0 }),
        facing: walk.current?.facing ?? 0,
      }),
    };
  }, [start]);

  const teleport = useCallback((id: string) => walk.current?.teleport(id), []);
  return { stage, spots, start, teleport };
}
