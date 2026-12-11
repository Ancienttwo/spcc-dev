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
    <div className="fixed inset-0 overflow-hidden bg-sky">
      <canvas id="view" className="block h-full w-full" />
      <div id="loading" className="fixed inset-0 grid place-items-center bg-sky">
        {siteCopy("zh-Hant").title}
      </div>
      <div
        id="credits"
        className="pointer-events-none fixed right-2 bottom-1.5 text-right font-sans text-[10px] leading-snug text-white/85 [text-shadow:0_0_3px_rgb(0_0_0/0.55)]"
      >
        {SCENE_CREDITS}
      </div>
    </div>
  );
}
