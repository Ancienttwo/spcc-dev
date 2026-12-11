import { useRef } from "react";
import { siteCopy } from "./site";
import type { StudentKind } from "./walk/sceneApi";
import { useWalk } from "./walk/useWalk";
import { WALK_COPY } from "./walk/walkCopy";

export const SCENE_CREDITS =
  "渲染基於 Painted Valley © 2026 Patch（MIT）· three.js（MIT）" +
  " · 三維數據 © 香港特別行政區政府 地政總署";

const KINDS: readonly StudentKind[] = ["boy", "girl"];
const PANEL = "rounded bg-paper/90 px-4 py-3 text-ink shadow";

function Chooser({ onPick }: Readonly<{ onPick: (k: StudentKind) => void }>) {
  return (
    <div className="fixed inset-0 grid place-items-center">
      <div className={`${PANEL} text-center`}>
        <p className="m-0 mb-3">{WALK_COPY.choose}</p>
        <div className="flex gap-3">
          {KINDS.map((k) => (
            <button
              key={k}
              type="button"
              className="rounded border border-rule bg-paper px-5 py-2"
              onClick={() => onPick(k)}
            >
              {WALK_COPY.kinds[k]}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function SpotMenu({
  spots,
  onGo,
}: Readonly<{ spots: { id: string; zh: string; en: string }[]; onGo: (id: string) => void }>) {
  return (
    <div className={`fixed top-2 left-2 text-sm ${PANEL}`}>
      <label className="flex items-center gap-2">
        {WALK_COPY.goTo}
        <select
          className="rounded border border-rule bg-paper px-1 py-0.5"
          value=""
          onChange={(e) => e.target.value && onGo(e.target.value)}
        >
          <option value="">…</option>
          {spots.map((s) => (
            <option key={s.id} value={s.id}>
              {s.zh} · {s.en}
            </option>
          ))}
        </select>
      </label>
      <p className="m-0 mt-1 hidden text-xs text-ink-soft sm:block">{WALK_COPY.help}</p>
    </div>
  );
}

export function WalkPage() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { stage, spots, start, teleport } = useWalk(canvas);
  return (
    <div className="fixed inset-0 touch-none overflow-hidden bg-sky select-none">
      <canvas id="view" ref={canvas} className="block h-full w-full" />
      <div id="loading" className="fixed inset-0 grid place-items-center bg-sky">
        {siteCopy("zh-Hant").title}
      </div>
      <div id="walk-ui">
        {stage === "choose" && <Chooser onPick={(k) => start(k)} />}
        {stage === "walking" && <SpotMenu spots={spots} onGo={teleport} />}
        {stage === "failed" && (
          <div className={`fixed inset-x-2 top-2 ${PANEL}`}>{WALK_COPY.failed}</div>
        )}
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
