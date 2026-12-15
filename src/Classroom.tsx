import { type RefObject, useState } from "react";
import { Icon } from "./Campus";
import type { Period } from "./walk/schoolDay";

function exercise(lesson: number, en: boolean) {
  const n = 1 + (Math.floor((lesson - 1) / 3) % 4);
  const tasks = [
    {
      prompt: en
        ? `The legs of a right triangle are ${3 * n} cm and ${4 * n} cm. How long is the hypotenuse?`
        : `直角三角形的兩條直角邊分別為 ${3 * n} cm 和 ${4 * n} cm。斜邊有多長？`,
      answers: [4 * n, 5 * n, 7 * n],
      correct: 5 * n,
      why: `${3 * n}² + ${4 * n}² = ${5 * n}²`,
    },
    {
      prompt: en
        ? `A rectangle measures ${6 * n} by 8 metres. How many metres of fencing surround it?`
        : `長方形花圃長 ${6 * n} 米、闊 8 米，圍欄一圈有多少米？`,
      answers: [12 * n + 16, 6 * n + 8, 48 * n],
      correct: 12 * n + 16,
      why: `2 × (${6 * n} + 8) = ${12 * n + 16}`,
    },
    {
      prompt: en
        ? `A triangle has angles of ${35 + n}° and 65°. What is the third angle in degrees?`
        : `三角形其中兩個內角為 ${35 + n}° 和 65°，另一個內角是多少度？`,
      answers: [90, 100 + n, 80 - n],
      correct: 80 - n,
      why: `180° − ${35 + n}° − 65° = ${80 - n}°`,
    },
  ];
  return tasks[(lesson - 1) % tasks.length];
}

export function Classroom({
  period,
  en,
  action,
  dialog,
  sound,
  toggle,
}: {
  period: Period | null;
  en: boolean;
  action: () => void;
  dialog: RefObject<HTMLDialogElement | null>;
  sound: boolean;
  toggle: () => void;
}) {
  const [progress, setProgress] = useState({ lesson: 0, choice: 0, stars: 0 });
  if (!period) return null;
  const { teaching, seconds, lesson, classroom } = period;
  const task = exercise(lesson, en);
  if (!task) return null;
  const choice = progress.lesson === lesson ? progress.choice : 0,
    solved = choice === task.correct;
  const label = teaching ? (en ? `Lesson ${lesson}` : `第 ${lesson} 節`) : en ? "Recess" : "小息";
  return (
    <>
      <button
        type="button"
        className="school-time"
        aria-pressed={sound}
        aria-label={en ? "School bell" : "上下課鈴聲"}
        onClick={toggle}
      >
        <svg
          aria-hidden="true"
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        >
          <path d="M5 10a7 7 0 0 1 14 0l1 7H4zM10 20q2 3 4 0M12 1v2" />
          {!sound && <path d="M2 2l20 20" />}
        </svg>
        <span>{label}</span>
        <time>
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
        </time>
        {progress.stars > 0 && <b>★ {progress.stars}</b>}
      </button>
      {classroom && (
        <>
          <button type="button" className="door-action lesson-action" onClick={action}>
            <kbd>F</kbd>
            {!teaching
              ? en
                ? "Start class"
                : "開始上課"
              : solved
                ? en
                  ? "Review answer"
                  : "重溫答案"
                : en
                  ? "Answer in class"
                  : "課堂答題"}
            <Icon name="next" />
          </button>
          {teaching && (
            <dialog
              ref={dialog}
              className="panel lesson"
              aria-label={en ? "Class exercise" : "課堂練習"}
            >
              <form method="dialog">
                <header>
                  <h2>{en ? "Geometry" : "幾何練習"}</h2>
                  <button type="submit" aria-label={en ? "Close" : "關閉"}>
                    <Icon name="close" />
                  </button>
                </header>
                <small>
                  {en ? classroom.en : classroom.zh} · {label}
                </small>
                <p>{task.prompt}</p>
                <div className="answers">
                  {task.answers.map((n) => (
                    <button
                      key={n}
                      type="button"
                      disabled={solved}
                      data-choice={choice === n ? (solved ? "correct" : "retry") : undefined}
                      onClick={() =>
                        setProgress({
                          lesson,
                          choice: n,
                          stars: progress.stars + Number(n === task.correct),
                        })
                      }
                    >
                      {n}
                    </button>
                  ))}
                </div>
                <p role="status">
                  {solved
                    ? `${en ? "Correct" : "答對了"} ★　${task.why}`
                    : choice
                      ? en
                        ? "Try another answer."
                        : "再試一次。"
                      : en
                        ? "Choose an answer."
                        : "選擇答案。"}
                </p>
                <button type="submit" className="enter">
                  {en ? "Back to class" : "返回課室"}
                </button>
              </form>
            </dialog>
          )}
        </>
      )}
    </>
  );
}
