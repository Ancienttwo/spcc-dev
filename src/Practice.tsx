import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "./Campus";
import {
  advanceRound,
  canReturn,
  clubs,
  createRound,
  friends,
  hit,
  keys,
  notes,
  type PracticeFrame,
  phrases,
  playNote,
  power,
  rallyGoal,
  returnEnd,
  returnStart,
  shotSeconds,
  shotTolerance,
  type Venue,
} from "./walk/activities";
import { sceneApi } from "./walk/sceneApi";

type Props = {
  venue: Venue;
  en: boolean;
  sound: boolean;
  hearts: number;
  best: number;
  finish: (score: number) => void;
};
export function Practice({
  dialog,
  alternative,
  ...props
}: Props & { dialog: RefObject<HTMLDialogElement | null>; alternative: boolean }) {
  const own = useRef<HTMLDialogElement>(null);
  const target = alternative ? own : dialog;
  const [open, setOpen] = useState(false);
  const { kind } = props.venue;
  return (
    <>
      {alternative && (
        <button type="button" className="practice-extra" onClick={() => own.current?.showModal()}>
          {props.en ? "Play piano" : "彈鋼琴"}
        </button>
      )}
      <dialog
        ref={target}
        className="practice"
        aria-label={clubs[kind].label[props.en ? 1 : 0]}
        onToggle={(e) => setOpen(e.currentTarget.open)}
        onClose={() => setOpen(false)}
      >
        {open && <Session {...props} close={() => target.current?.close()} />}
      </dialog>
    </>
  );
}

function Session({ venue, en, sound, hearts, best, finish, close }: Props & { close: () => void }) {
  const { kind } = venue;
  const lang = en ? 1 : 0;
  const friend = friends[clubs[kind].friend][lang];
  const tier = Math.min(2, Math.floor(hearts / 3));
  const [challenge, setChallenge] = useState(0);
  const [free, setFree] = useState(false);
  const [muted, setMuted] = useState(!sound);
  const phrase = phrases[challenge] ?? phrases[0];
  const model = useRef(createRound(kind));
  const [view, setView] = useState({ ...model.current });
  const marker = useRef<HTMLSpanElement>(null);
  const audio = useRef<AudioContext | null>(null);
  const done = useRef(finish);
  done.current = finish;
  const speed = 1 + 0.12 * challenge;
  const piano = kind === "piano",
    basket = kind === "basketball";
  const goal = piano ? phrase.length : basket ? 5 : rallyGoal;
  const over = view.phase === "over";
  const impact = useCallback(
    (hz: number) => {
      if (!sound || !globalThis.AudioContext) return;
      audio.current ??= new AudioContext();
      const ctx = audio.current;
      if (ctx.state === "suspended") void ctx.resume();
      const t = ctx.currentTime,
        wave = ctx.createOscillator(),
        gain = ctx.createGain();
      wave.type = "triangle";
      wave.frequency.setValueAtTime(hz, t);
      wave.frequency.exponentialRampToValueAtTime(hz * 0.4, t + 0.08);
      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      wave.connect(gain).connect(ctx.destination);
      wave.start(t);
      wave.stop(t + 0.14);
    },
    [sound],
  );
  const press = useRef<(note?: number) => void>(() => {});
  const clearKey = useRef(0);
  const publish = useCallback(() => {
    const s = model.current;
    setView({ ...s });
    if (s.phase === "over" && s.score > 0 && (!piano || s.score === goal)) done.current(s.score);
  }, [goal, piano]);
  function reset() {
    window.clearTimeout(clearKey.current);
    model.current = createRound(kind);
    setView({ ...model.current });
  }
  function tone(note: number) {
    if (muted || !globalThis.AudioContext) return;
    audio.current ??= new AudioContext();
    const ctx = audio.current;
    if (ctx.state === "suspended") void ctx.resume();
    const base = 261.625565 * 2 ** (note / 12);
    for (const ratio of [1, 2, 3, 4]) {
      const wave = ctx.createOscillator(),
        gain = ctx.createGain(),
        now = ctx.currentTime;
      wave.frequency.value = base * ratio;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.14 / (ratio * ratio), now + 0.009);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.75 / Math.sqrt(ratio));
      wave.connect(gain).connect(ctx.destination);
      wave.start(now);
      wave.stop(now + 1.8);
    }
  }
  press.current = (note) => {
    const s = model.current;
    if (s.phase === "over") return;
    if (piano) {
      if (note === undefined) return;
      tone(note);
      if (free) s.note = note;
      else playNote(s, phrase, note);
      window.clearTimeout(clearKey.current);
      clearKey.current = window.setTimeout(() => {
        s.note = -1;
        setView({ ...s });
      }, 190);
    } else {
      const strike = s.phase === "ready" || (s.phase === "incoming" && canReturn(s.time));
      hit(s);
      if (strike) impact(basket ? 130 : 950);
    }
    publish();
  };
  useEffect(() => {
    const stage = sceneApi().practice(venue);
    let last = performance.now(),
      raf = 0,
      previous: PracticeFrame | undefined;
    let w = 0,
      h = 0;
    function frame(now: number) {
      const s = model.current;
      const dt = Math.max(0, Math.min(0.075, (now - last) / 1000));
      last = now;
      const phase = s.phase,
        score = s.score,
        beforeBounce = s.time < 0.72,
        wasReady = canReturn(s.time),
        beforeRim = s.time < shotSeconds;
      if (!document.hidden) advanceRound(s, dt * speed);
      if (phase === "shot" && beforeRim && s.time >= shotSeconds)
        impact(score === s.score ? 225 : 610);
      if ((phase === "incoming" || phase === "return") && beforeBounce && s.time >= 0.72)
        impact(560);
      if (phase === "return" && s.phase === "incoming") impact(920);
      if (
        phase !== s.phase ||
        score !== s.score ||
        (phase === "incoming" && wasReady !== canReturn(s.time)) ||
        (phase === "shot" && beforeRim && s.time >= shotSeconds)
      )
        publish();
      if (marker.current) {
        const x = basket
          ? ((s.phase === "shot" ? s.error : power(s.time)) + 1) / 2
          : s.phase === "incoming"
            ? Math.min(1, s.time / returnEnd)
            : 0;
        marker.current.style.left = `${x * 100}%`;
      }
      if (
        !piano ||
        !previous ||
        previous.note !== s.note ||
        w !== innerWidth ||
        h !== innerHeight
      ) {
        stage.draw(s, dt);
        previous = { ...s };
        w = innerWidth;
        h = innerHeight;
      }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      stage.close();
    };
  }, [venue, speed, piano, basket, publish, impact]);
  useEffect(() => {
    function keyboard(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const index = keys.indexOf(e.key.toUpperCase());
      if (piano ? index < 0 : e.code !== "Space") return;
      e.preventDefault();
      press.current(index);
    }
    window.addEventListener("keydown", keyboard);
    return () => {
      window.removeEventListener("keydown", keyboard);
      window.clearTimeout(clearKey.current);
      void audio.current?.close();
    };
  }, [piano]);
  const ready = basket
    ? view.phase === "ready"
    : view.phase === "ready" || view.phase === "incoming";
  const inZone = !basket && view.phase === "incoming" && canReturn(view.time);
  const line = over
    ? view.score === goal
      ? en
        ? "We did it!"
        : "成功了！"
      : basket
        ? en
          ? "Let's try another five."
          : "再試五球吧！"
        : view.error < 0
          ? en
            ? "Too early. Wait for the bounce."
            : "太早了，等球落台。"
          : en
            ? "A little late. Try again."
            : "慢了一點，再試試。"
    : piano
      ? free
        ? en
          ? "Play your own melody"
          : "自由彈奏"
        : view.note >= 0 && view.note !== phrase[view.score - 1]
          ? en
            ? "Start again from the first note."
            : "從第一個音再來。"
          : en
            ? "Play the highlighted notes"
            : "跟着金色音符彈奏"
      : basket
        ? view.phase === "shot"
          ? view.time >= shotSeconds
            ? Math.abs(view.error) <= shotTolerance
              ? en
                ? "Swish!"
                : "入球！"
              : en
                ? "Missed"
                : "未命中"
            : en
              ? "In flight"
              : "出手了"
          : en
            ? "Shoot when the marker is in gold"
            : "指針進入金色區域時出手"
        : view.phase === "return"
          ? en
            ? "Nice return!"
            : "好球！"
          : inZone
            ? en
              ? "Hit now!"
              : "現在回擊！"
            : en
              ? "Return after the bounce, in the gold zone"
              : "等球落台，指針進入金色區域再回擊";
  return (
    <div className="practice-stage" data-kind={kind}>
      <div className="practice-top">
        <div>
          <strong>{clubs[kind].label[lang]}</strong>
          <small>
            {friend}　♥ {hearts}　·　{en ? "Best" : "最佳"} {best}
          </small>
        </div>
        {!free && (
          <b>
            {view.score} / {goal}
          </b>
        )}
        <button aria-label={en ? "Exit activity" : "離開活動"} type="button" onClick={close}>
          <Icon name="close" />
        </button>
      </div>
      <section className="practice-bar">
        <div className="practice-line" role="status">
          {over && <strong>{friend}　</strong>}
          {line}
        </div>
        {over ? (
          <div className="practice-options">
            <button type="button" onClick={reset}>
              {en ? "Play again" : "再玩一次"}
            </button>
            <button type="button" onClick={close}>
              {en ? "Leave" : "返回校園"}
            </button>
          </div>
        ) : piano ? (
          <>
            {!free && (
              <div className="phrase">
                {phrase.map((note, i) => (
                  <span
                    key={phrase.slice(0, i + 1).join("-")}
                    data-now={i === view.score}
                    data-played={i < view.score}
                  >
                    {notes[note]}
                  </span>
                ))}
              </div>
            )}
            <div className="keyboard">
              {keys.map((letter, i) => (
                <button
                  type="button"
                  aria-label={`${notes[i]} ${letter}`}
                  key={letter}
                  className={notes[i]?.includes("♯") ? "sharp" : "natural"}
                  data-active={view.note === i}
                  data-next={!free && phrase[view.score] === i}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    press.current(i);
                  }}
                  onClick={(e) => {
                    if (!e.detail) press.current(i);
                  }}
                >
                  {!notes[i]?.includes("♯") && <span>{notes[i]}</span>}
                  {letter}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="timing" data-moving={ready} data-hit={inZone}>
              <i
                style={{
                  left: basket
                    ? `${50 - shotTolerance * 50}%`
                    : `${(100 * returnStart) / returnEnd}%`,
                  width: basket
                    ? `${shotTolerance * 100}%`
                    : `${100 - (100 * returnStart) / returnEnd}%`,
                }}
              />
              <span ref={marker} />
            </div>
            <button
              type="button"
              className="strike"
              disabled={!ready}
              onClick={() => press.current()}
            >
              {basket
                ? `${en ? "Shoot" : "投籃"}　${Math.min(5, view.attempts + Number(ready))}/5`
                : view.phase === "ready"
                  ? en
                    ? "Serve"
                    : "發球"
                  : en
                    ? "Return"
                    : "回擊"}{" "}
              <kbd>Space</kbd>
            </button>
          </>
        )}
        <div className="practice-options">
          {piano && (
            <>
              <button
                type="button"
                onClick={() => {
                  reset();
                  setFree(!free);
                }}
              >
                {free ? (en ? "Follow score" : "跟譜練習") : en ? "Free play" : "自由彈奏"}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (audio.current) {
                    void audio.current.close();
                    audio.current = null;
                  }
                  setMuted(!muted);
                }}
              >
                {muted ? (en ? "Sound off" : "琴聲關") : en ? "Sound on" : "琴聲開"}
              </button>
            </>
          )}
          {tier > 0 && !free && (
            <button
              type="button"
              onClick={() => {
                reset();
                setChallenge(challenge ? 0 : tier);
              }}
            >
              {challenge ? (en ? "Standard" : "普通練習") : en ? "Friend challenge" : "好友挑戰"}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
