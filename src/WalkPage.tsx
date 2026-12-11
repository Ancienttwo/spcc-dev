import { useEffect } from "react";
import { siteCopy } from "./site";

export const SCENE_CREDITS =
  "渲染基於 Painted Valley © 2026 Patch（MIT）· three.js（MIT）" +
  " · 三維數據 © 香港特別行政區政府 地政總署";

/** Loads the scene once, in the browser only; it draws into #view and reports into #loading. */
function useScene(): void {
  useEffect(() => {
    void import("../vendor/painted-valley/scene/main_spcc.js");
  }, []);
}

export function WalkPage() {
  useScene();
  return (
    <div className="walk">
      <canvas id="view" />
      <div id="loading">{siteCopy("zh-Hant").title}</div>
      <div id="credits">{SCENE_CREDITS}</div>
    </div>
  );
}
