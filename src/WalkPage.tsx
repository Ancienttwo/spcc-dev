import { useRef } from "react";
import { Credits, Destinations, Icon, Panel, useLanguage } from "./Campus";
import { siteCopy } from "./site";
import { useWalk } from "./walk/useWalk";
import { WALK_COPY } from "./walk/walkCopy";

function Controls({ en }: { en: boolean }) {
  return (
    <div className="hints">
      <div className="keys">
        <kbd>W A S D</kbd>
        {en ? "Move" : "移動"}
        <kbd>Shift</kbd>
        {en ? "Run" : "跑步"}
        <kbd>{en ? "Drag" : "拖動"}</kbd>
        {en ? "Look around" : "轉動視角"}
      </div>
      <div className="touch-help">
        {en
          ? "Left thumb to move · Drag on the right to look"
          : "左側滑動移動　·　右側拖動轉動視角"}
      </div>
    </div>
  );
}

export function WalkPage() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { lang, en } = useLanguage();
  const { stage, spots, start, teleport, current } = useWalk(canvas);
  const home = <a href={en ? "/?lang=en" : "/"}>{en ? "Back to home" : "返回首頁"}</a>;
  return (
    <main className="walk" lang={lang}>
      <canvas id="view" ref={canvas} aria-label={siteCopy(lang).title} />
      <div id="walk-ui">
        <div className="load-screen" hidden={stage !== "loading"} role="status">
          <h1>{siteCopy(lang).title}</h1>
          <p id="loading">{en ? "Loading campus…" : "正在載入校園…"}</p>
        </div>
        {stage === "failed" && (
          <div className="load-screen" role="alert">
            <p>{WALK_COPY.failed}</p>
            <button type="button" className="enter" onClick={() => location.reload()}>
              {en ? "Retry" : "重新載入"}
            </button>
            {home}
          </div>
        )}
        {stage === "choose" && (
          <div className="student-picker">
            <h1>{en ? "Choose a student" : "選一位學生"}</h1>
            <div>
              {(["boy", "girl"] as const).map((kind) => (
                <button key={kind} type="button" onClick={() => start(kind)}>
                  {WALK_COPY.kinds[kind]}
                </button>
              ))}
            </div>
            {home}
          </div>
        )}
        {stage === "walking" && current && (
          <>
            <div className="hud">
              <div className="landmark" aria-live="polite">
                <Icon name="pin" />
                <div>
                  <strong>{en ? current.en : current.zh}</strong>
                  <small>
                    {current.id === "front_gate" && (en ? "MacDonnell Road · " : "麥當勞道 · ")}
                    {en ? current.zh : current.en}
                  </small>
                </div>
              </div>
              <Destinations spots={spots} current={current.id} onGo={teleport} en={en} />
              <Panel
                label={en ? "Walk menu" : "漫遊選單"}
                className="hud-button"
                trigger={<Icon name="menu" />}
              >
                <p>{en ? WALK_COPY.helpEn : WALK_COPY.help}</p>
                {home}
              </Panel>
            </div>
            <Controls en={en} />
          </>
        )}
      </div>
      <Credits lang={lang} />
    </main>
  );
}
