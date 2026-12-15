import { type RefObject, useEffect, useState } from "react";
import { Icon, Panel } from "./Campus";
import { Practice } from "./Practice";
import { type Club, clubIds, clubs, friends } from "./walk/activities";
import { layoutAt, levelName } from "./walk/interior";
import { type Period, type Session, timetable } from "./walk/schoolDay";

function destination(s: Session, en: boolean) {
  if (s.floor === null) return en ? "Front gate" : "正門";
  const place = layoutAt("main", s.floor).rooms.find((r) => r.id === s.room);
  if (!place) throw new Error(s.room);
  return `${levelName(s.floor)} · ${en ? place.en : place.zh}`;
}
function clock(hour: number) {
  return (
    String(Math.floor(hour)).padStart(2, "0") +
    ":" +
    String(Math.round((hour % 1) * 60)).padStart(2, "0")
  );
}

const { ching, kaLong } = friends;
const scenes = {
  recess: {
    name: ching,
    action: ["一起看書", "Read together"],
    line: [
      "我找到一本舊相簿。你猜，哪張相是在我們的課室拍的？",
      "I found an old album. Can you spot our classroom?",
    ],
    options: [
      ["認窗外的樹", "Look for the tree"],
      ["數一數窗格", "Count the panes"],
    ],
    replies: [
      [
        "你也記得那棵樹！我們坐在它旁邊溫書吧。",
        "You remember that tree too! Let's study beside it.",
      ],
      ["就是這一排窗。借你拿回去慢慢看。", "That's our row of windows. Take the album home."],
    ],
  },
  lunch: {
    name: kaLong,
    action: ["排隊買午餐", "Join the lunch queue"],
    line: ["我幫你留了靠窗的位置。今日想食咩？", "I saved you a window seat. What are you having?"],
    options: [
      ["番茄滑蛋飯", "Tomato and egg rice"],
      ["叉燒湯粉", "Pork noodles"],
    ],
    replies: [
      ["我也點了這個。趁熱吃，下午一起上美術課！", "Same here. Let's finish before art class!"],
      ["湯粉來了！吃完一起去二樓吧。", "Noodles are ready! Let's head to 2/F afterwards."],
    ],
  },
  club: {
    name: ching,
    action: ["參加合奏", "Join rehearsal"],
    line: [
      "春季音樂會還缺一個人。你想負責哪一部分？",
      "We need one more player for the spring concert. Which part would you like?",
    ],
    options: [
      ["鋼琴伴奏", "Piano"],
      ["打拍子", "Keep time"],
    ],
    replies: [
      [
        "這段和弦很溫暖。下次也一起排練吧。",
        "Those chords sound lovely. Let's rehearse together again.",
      ],
      ["跟着你的拍子，大家終於一起入了！", "We all came in together on your beat!"],
    ],
  },
} as const;
function activity(session: Session) {
  const id = session.id;
  if (id === "recess" || id === "lunch" || id === "club") return scenes[id];
}
type Memory =
  | { day: number; id: keyof typeof scenes; choice: number }
  | { day: number; id: Club; score: number };
function friendOf(m: Memory) {
  return "choice" in m ? scenes[m.id].name : friends[clubs[m.id].friend];
}
function rank(hearts: number, en: boolean) {
  if (hearts >= 6) return en ? "Close friends" : "摯友";
  if (hearts >= 3) return en ? "Friends" : "好友";
  return en ? "Classmates" : "同學";
}
const saveKey = "spcc.memories.v1";
function readBook(): Memory[] {
  try {
    const entries = JSON.parse(localStorage.getItem(saveKey) ?? "[]");
    if (
      Array.isArray(entries) &&
      entries.every(
        (m) =>
          m &&
          Number.isSafeInteger(m.day) &&
          m.day >= 0 &&
          ((Object.hasOwn(scenes, m.id) && (m.choice === 0 || m.choice === 1)) ||
            (clubIds.includes(m.id) &&
              !("choice" in m) &&
              Number.isSafeInteger(m.score) &&
              m.score > 0)),
      )
    )
      return entries;
  } catch {
    /* Private browsing may disable storage. */
  }
  return [];
}

function Cantonese({ line }: { line: string }) {
  const [voice, setVoice] = useState<SpeechSynthesisVoice>();
  useEffect(() => {
    const speech = window.speechSynthesis;
    if (!speech) return;
    const load = () =>
      setVoice(
        speech.getVoices().find((v) => v.localService && /^(yue(-|$)|zh-HK$)/i.test(v.lang)),
      );
    load();
    speech.addEventListener("voiceschanged", load);
    return () => speech.removeEventListener("voiceschanged", load);
  }, []);
  if (!voice) return null;
  return (
    <button
      className="voice-play"
      type="button"
      onClick={() => {
        const sentence = new SpeechSynthesisUtterance(line);
        sentence.voice = voice;
        sentence.lang = voice.lang;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(sentence);
      }}
    >
      聽廣東話
    </button>
  );
}

export function DayBook({
  period,
  en,
  sound,
  goToClub,
  nextSession,
  goToSession,
  dialog,
  action,
}: {
  period: Period | null;
  en: boolean;
  goToSession?: () => void;
  sound: boolean;
  goToClub?: (kind: Club) => void;
  nextSession?: () => void;
  dialog: RefObject<HTMLDialogElement | null>;
  action: () => void;
}) {
  const [book, setBook] = useState(readBook);
  const [practicePage, setPracticePage] = useState(false);
  const [temporary, setTemporary] = useState(false);
  if (!period) return null;
  const { session, day, here } = period;
  const lang = en ? 1 : 0;
  const event = here ? activity(session) : undefined;
  const entry = book.find((m) => m.id === session.id && m.day === day);
  const chosen = entry && "choice" in entry ? entry : undefined;
  const hearts = (name: typeof ching | typeof kaLong) =>
    book.filter((m) => friendOf(m) === name).length;
  const best = (kind: Club) =>
    book.reduce((v, m) => (m.id === kind && "score" in m ? Math.max(v, m.score) : v), 0);
  function save(updated: Memory[]) {
    setBook(updated);
    try {
      localStorage.setItem(saveKey, JSON.stringify(updated));
    } catch {
      setTemporary(true);
    }
  }
  const venue = period.venue;
  function finish(score: number) {
    if (!venue) return;
    const id = venue.kind;
    const old = book.find((m) => m.day === day && m.id === id);
    if (old && "score" in old && old.score >= score) return;
    save([...book.filter((m) => m !== old), { day, id, score }]);
  }
  const past = book
    .filter((m) => m.day < day && m.id === session.id && "choice" in m)
    .sort((a, b) => b.day - a.day)[0];
  function greeting() {
    if (!event) return "";
    if (past && "choice" in past && session.id === "lunch") {
      const dish = event.options[past.choice]?.[lang];
      return en
        ? `You had ${dish} last time. Same again or fancy a change?`
        : `上次你食咗${dish}，今日照舊定試吓第二款？`;
    }
    if (hearts(event.name) >= 3 && session.id === "club")
      return en
        ? "I've saved a duet for us. Will you play or keep time?"
        : "我留咗首二重奏畀我哋。今次你彈琴定打拍子？";
    if (hearts(event.name) >= 3 && session.id === "recess")
      return en
        ? "I kept our usual table by the window. Help me date this photo?"
        : "我留咗平時靠窗嗰張枱。幫我認吓呢張舊相？";
    return event.line[lang];
  }
  const title = en ? "School diary" : "校園手帳";
  return (
    <>
      <Panel
        label={title}
        className="day-book"
        trigger={
          <>
            {clock(session.hour)}　{destination(session, en)} <Icon name="next" />
          </>
        }
      >
        <div className="diary-switch">
          <button type="button" aria-pressed={!practicePage} onClick={() => setPracticePage(false)}>
            {en ? "Timetable" : "今日課表"}
          </button>
          <button type="button" aria-pressed={practicePage} onClick={() => setPracticePage(true)}>
            {en ? "Friends & clubs" : "同學與活動"}
          </button>
        </div>
        <div hidden={practicePage}>
          <h3>
            {en ? "Day" : "第"} {day + 1}
            {en ? "" : " 天"}　·　{en ? "Main block" : "主樓"}
          </h3>
          <ol className="day-list">
            {timetable.map((s) => (
              <li key={s.id} aria-current={s === session ? "step" : undefined}>
                <time>{clock(s.hour)}</time>
                <strong>{en ? s.en : s.zh}</strong>
                <span>{destination(s, en)}</span>
              </li>
            ))}
          </ol>
          {goToSession && !here && (
            <button
              type="button"
              className="enter"
              onClick={(e) => {
                e.currentTarget.closest("dialog")?.close();
                goToSession();
              }}
            >
              {en ? "Go to " : "前往"}
              {destination(session, en)}
              {session.floor !== null ? (en ? " door" : "門口") : ""}
              <Icon name="next" />
            </button>
          )}
          {nextSession && (
            <button
              className="skip-period"
              type="button"
              onClick={(e) => {
                e.currentTarget.closest("dialog")?.close();
                nextSession();
              }}
            >
              {session.id === "home"
                ? en
                  ? "Next school day"
                  : "翌日返學"
                : en
                  ? "Skip to next period"
                  : "前往下一時段"}{" "}
              <Icon name="next" />
            </button>
          )}
        </div>
        <div hidden={!practicePage}>
          <section className="friendships">
            <h3>
              {en ? "Friends & memories" : "同學與回憶"}　{book.length}
            </h3>
            {[ching, kaLong].map((name) => (
              <div key={name[0]}>
                <strong>{name[lang]}</strong>
                <span>{rank(hearts(name), en)}</span>
                <span>♥ {hearts(name)}</span>
              </div>
            ))}
            <small>
              {en
                ? "Earn one heart per activity each day. Three hearts unlock a challenge."
                : "每項活動每天可得一顆心，累積三顆心解鎖好友挑戰。"}
            </small>
          </section>
          {goToClub && (
            <section className="club-list">
              <h3>{en ? "Practise together" : "一起練習"}</h3>
              {clubIds.map((kind) => {
                const info = clubs[kind];
                return (
                  <button
                    type="button"
                    key={kind}
                    className="spot"
                    data-club={kind}
                    onClick={(e) => {
                      e.currentTarget.closest("dialog")?.close();
                      goToClub(kind);
                    }}
                  >
                    <span>
                      {info.label[lang]}
                      <small>
                        {levelName(info.floor)} · {info.location[lang]} ·{" "}
                        {friends[info.friend][lang]}
                      </small>
                    </span>
                    {best(kind) > 0 && <b>{best(kind)}</b>}
                    <Icon name="next" />
                  </button>
                );
              })}
            </section>
          )}
          {book.length > 0 && (
            <details>
              <summary>{en ? "Read memories" : "翻閱回憶"}</summary>
              {book
                .slice()
                .reverse()
                .map((m) => (
                  <p key={m.day + m.id}>
                    {en ? "Day" : "第"} {m.day + 1}
                    {en ? "" : " 天"}　{friendOf(m)[lang]} ·{" "}
                    {"choice" in m
                      ? scenes[m.id].replies[m.choice]?.[lang]
                      : `${clubs[m.id].label[lang]} · ${m.score}`}
                  </p>
                ))}
            </details>
          )}
        </div>
        {temporary && (
          <p role="status">
            {en
              ? "Storage unavailable. Memories last until you leave."
              : "無法儲存，回憶只保留至離開遊戲。"}
          </p>
        )}
      </Panel>
      {venue && (
        <>
          {!event && (
            <button type="button" className="door-action start-practice" onClick={action}>
              <kbd>F</kbd>
              {clubs[venue.kind].label[lang]}
              <Icon name="next" />
            </button>
          )}
          <Practice
            key={venue.kind}
            venue={venue}
            en={en}
            sound={sound}
            dialog={dialog}
            alternative={!!event}
            hearts={hearts(friends[clubs[venue.kind].friend])}
            best={best(venue.kind)}
            finish={finish}
          />
        </>
      )}
      {event && (
        <>
          <button type="button" className="door-action" onClick={action}>
            <kbd>F</kbd>
            {event.action[lang]}
            <Icon name="next" />
          </button>
          <dialog className="panel encounter" ref={dialog} aria-label={event.action[lang]}>
            <form method="dialog">
              <header>
                <h2>{event.name[lang]}</h2>
                <button type="submit" aria-label={en ? "Close" : "關閉"}>
                  <Icon name="close" />
                </button>
              </header>
              <h3>
                {destination(session, en)} · ♥ {hearts(event.name)}
              </h3>
              <p>{chosen ? event.replies[chosen.choice]?.[lang] : greeting()}</p>
              {sound && !en && (
                <Cantonese line={chosen ? (event.replies[chosen.choice]?.[0] ?? "") : greeting()} />
              )}
              {chosen ? (
                <button type="submit" className="enter">
                  {en ? "Back to campus" : "返回校園"}
                </button>
              ) : (
                event.options.map((o, choice) => (
                  <button
                    key={o[0]}
                    type="button"
                    className="spot"
                    onClick={() => {
                      const id = session.id;
                      if (id !== "lunch" && id !== "club" && id !== "recess") return;
                      save([...book, { day, id, choice }]);
                    }}
                  >
                    {o[lang]}
                    <Icon name="next" />
                  </button>
                ))
              )}
            </form>
          </dialog>
        </>
      )}
    </>
  );
}
