import { useRef } from "react";
import { Credits, Destinations, Icon, Panel, useLanguage } from "./Campus";
import { Classroom } from "./Classroom";
import { siteCopy } from "./site";
import {
  bridgeAt,
  bridges,
  buildings,
  type Floor,
  hasGym,
  LENGTH,
  layoutAt,
  levelName,
  SPORTS,
  type Wing,
} from "./walk/interior";
import { nextView, stops, type TramStatus } from "./walk/tram";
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

function FloorGuide({
  floor,
  wing,
  current,
  en,
}: {
  floor: Floor;
  wing: Wing;
  current: string;
  en: boolean;
}) {
  const layout = layoutAt(wing, floor),
    b = buildings[wing];
  const stairs = [
    floor < b.max ? `↑ ${levelName(floor + 1)}` : "",
    floor > b.min ? `↓ ${levelName(floor - 1)}` : "",
  ].join("  ");
  const exit =
    wing === "east"
      ? ""
      : floor === 3
        ? en
          ? "Front gate"
          : "正門"
        : floor === 2
          ? en
            ? "Courtyard"
            : "庭院"
          : "";
  const link = bridgeAt(wing, floor);
  const directions = [
    hasGym(wing, floor) ? (en ? "← Sports hall" : "← 體育館") : "",
    link
      ? wing === "main"
        ? en
          ? "East Wing →"
          : "東翼 →"
        : en
          ? "← Main block"
          : "← 主樓"
      : "",
  ]
    .filter(Boolean)
    .join("　");
  return (
    <section className="floor-guide">
      <h3>
        {en ? b.en : b.zh} · {levelName(floor)}
      </h3>
      <div className="floor-plan">
        <span
          className="stair-end"
          aria-current={
            ["stairs", "landing", "bridge", "sports", "sports-link"].includes(current)
              ? "location"
              : undefined
          }
        >
          {en ? "Stairs" : "樓梯"} {stairs}　{directions}
        </span>
        {layout.rooms.map((room) => (
          <span
            key={room.id}
            aria-current={current === room.id ? "location" : undefined}
            style={{ gridRow: room.center > LENGTH / 2 ? 2 : 3, gridColumn: room.side < 0 ? 1 : 3 }}
          >
            {en ? room.en : room.zh}
          </span>
        ))}
        <span
          className="hallway"
          aria-current={current === layout.hall.id ? "location" : undefined}
        >
          {en ? "Hall" : "走廊"}
        </span>
        {exit && <span className="exit-end">{exit}</span>}
      </div>
      {bridges.map((b) => (
        <p key={b.main}>
          {en ? "Main" : "主樓"} {levelName(b.main)} ↔ {en ? "East Wing" : "東翼"}{" "}
          {levelName(b.east)}
        </p>
      ))}
      <p>
        {en ? "Sports hall" : "體育館"} · {en ? "Main" : "主樓"} {levelName(SPORTS)}
        <br />
        {en ? "Fitness & table tennis" : "健身、乒乓球"} · {en ? "East Wing" : "東翼"} G/F
      </p>
      <details>
        <summary>{en ? "All floors" : "各層房間"}</summary>
        {(["main", "east"] as const).map((key) => (
          <section key={key}>
            <h3>{en ? buildings[key].en : buildings[key].zh}</h3>
            {Array.from(
              { length: buildings[key].max - buildings[key].min + 1 },
              (_, i) => buildings[key].max - i,
            ).map((n) => (
              <p key={n}>
                <b>{levelName(n)}</b>　
                {layoutAt(key, n)
                  .rooms.map((r) => (en ? r.en : r.zh))
                  .join(en ? " · " : "、")}
              </p>
            ))}
          </section>
        ))}
      </details>
      <h3>{en ? "Outside" : "戶外地點"}</h3>
    </section>
  );
}

function TramControls({
  trip,
  en,
  action,
  teleport,
}: {
  trip: TramStatus;
  en: boolean;
  action: (to?: number) => void;
  teleport: (id: string) => void;
}) {
  const stop = stops[trip.destination];
  if (!stop) return null;
  const destination = en ? stop.en : stop.zh;
  if (trip.state === "platform") {
    const exit = stop.access;
    return (
      <section className="tram-platform">
        <strong>
          {destination} · {en ? "Choose destination" : "選擇目的地"}
        </strong>
        <div>
          {stops.map((s, i) =>
            i === trip.destination ? null : (
              <button key={s.id} type="button" onClick={() => action(i)}>
                {en ? s.en : s.zh}
              </button>
            ),
          )}
          <button type="button" onClick={() => teleport(exit ?? "back_gate")}>
            {exit ? (en ? "Walk from here" : "下車步行") : en ? "Back to school" : "返回校園"}
          </button>
        </div>
      </section>
    );
  }
  const riding = trip.state === "riding";
  const views = {
    inside: en ? "Inside" : "車廂視角",
    front: en ? "Front view" : "車頭視角",
    follow: en ? "Outside" : "車外視角",
  };
  return (
    <>
      {riding && (
        <div className="walk-route">
          {en ? "Peak Tram" : "山頂纜車"} → {destination} · {trip.seconds}s
        </div>
      )}
      <button type="button" className="door-action" data-riding={riding} onClick={() => action()}>
        <kbd>F</kbd>
        {riding
          ? views[nextView[trip.view]]
          : (en ? "Board at " : "乘車 · ") + destination + (en ? "" : "站")}
        <Icon name="next" />
      </button>
    </>
  );
}

export function WalkPage() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { lang, en } = useLanguage();
  const {
    stage,
    checkpoint,
    spots,
    start,
    teleport,
    current,
    place,
    takePassage,
    turnAround,
    nextSession,
    goToSession,
    goToClub,
    dialog,
    sound,
    toggle,
    weather,
    changeWeather,
  } = useWalk(canvas);
  const home = <a href={en ? "/?lang=en" : "/"}>{en ? "Back to home" : "返回首頁"}</a>;
  return (
    <main className="walk" lang={lang}>
      <canvas id="view" ref={canvas} aria-label={siteCopy(lang).title} />
      <div className="thumb-pad" aria-hidden="true">
        <i />
      </div>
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
            {checkpoint && checkpoint.elapsed > 0 && (
              <button
                type="button"
                className="resume-day"
                onClick={() => start(checkpoint.kind, true, checkpoint.elapsed)}
              >
                {en ? "Continue · " : "繼續遊戲 · "}
                {en ? checkpoint.session.en : checkpoint.session.zh}
              </button>
            )}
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
                  {place && place.floor !== null ? (
                    <small>
                      {en ? buildings[place.wing].en : buildings[place.wing].zh}{" "}
                      {levelName(place.floor)} · {en ? "Imagined interior" : "想像重建"}
                    </small>
                  ) : (
                    <small>
                      {current.id === "front_gate" && (en ? "MacDonnell Road · " : "麥當勞道 · ")}
                      {en ? current.zh : current.en}
                    </small>
                  )}
                </div>
              </div>
              <Destinations spots={spots} current={current.id} onGo={teleport} en={en}>
                {place && place.floor !== null && (
                  <FloorGuide wing={place.wing} floor={place.floor} en={en} current={current.id} />
                )}
              </Destinations>
              <Panel
                label={en ? "Walk menu" : "漫遊選單"}
                className="hud-button"
                trigger={<Icon name="menu" />}
              >
                <fieldset className="weather">
                  <legend>{en ? "Outdoor weather" : "戶外天氣"}</legend>
                  {(["sun", "rain", "mist"] as const).map((w, i) => (
                    <button
                      key={w}
                      type="button"
                      aria-pressed={weather === w}
                      onClick={() => changeWeather(w)}
                    >
                      {(en ? ["Clear", "Rain", "Mist"] : ["天晴", "下雨", "薄霧"])[i]}
                    </button>
                  ))}
                </fieldset>
                <button className="spot" type="button" aria-pressed={sound} onClick={toggle}>
                  {en ? "Sound" : "遊戲音效"}　{sound ? (en ? "On" : "開") : en ? "Off" : "關"}
                </button>
                <p>{en ? WALK_COPY.helpEn : WALK_COPY.help}</p>
                <p>
                  <a href="/audio/credits.txt" target="_blank" rel="noreferrer">
                    {en ? "Footstep credits" : "腳步聲素材"} · swuing / congusbongus · CC BY 3.0
                  </a>
                </p>
                {home}
              </Panel>
            </div>
            <Classroom
              period={place?.period ?? null}
              nextSession={nextSession}
              goToSession={goToSession}
              goToClub={goToClub}
              en={en}
              dialog={dialog}
              action={takePassage}
              sound={sound}
              toggle={toggle}
            />
            {place?.tram && (
              <TramControls teleport={teleport} trip={place.tram} en={en} action={takePassage} />
            )}
            {place?.passage && (
              <button type="button" className="door-action" onClick={() => takePassage()}>
                <kbd>F</kbd>
                {en ? place.passage.en : place.passage.zh}
                <Icon name="next" />
              </button>
            )}

            {place && place.floor !== null && (
              <button
                type="button"
                className="turn-back"
                aria-label={en ? "Turn around" : "向後轉"}
                onClick={turnAround}
              >
                ↶ <span>180°</span>
              </button>
            )}
            {current.id === "stairs" && (
              <div className="walk-route">
                {en ? "Cross the landing and turn back" : "在平台橫過扶手，再折返"}
              </div>
            )}
            {current.id === "landing" && (
              <div className="walk-route">
                {en ? "Facing stairs · Left up / Right down" : "面向樓梯　左上 · 右下"}
              </div>
            )}
            {current.id !== "tram" && <Controls en={en} />}
          </>
        )}
      </div>
      <Credits lang={lang} />
    </main>
  );
}
