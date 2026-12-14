import { type ReactNode, useEffect, useRef, useState } from "react";
import { GATE, type Lang, siteCopy } from "./site";
import type { Spot } from "./walk/grid";

export function useLanguage() {
  const [lang, setLang] = useState<Lang>("zh-Hant");
  useEffect(() => {
    if (new URLSearchParams(location.search).get("lang") === "en") setLang("en");
  }, []);
  return { lang, setLang, en: lang === "en" };
}

export function walkUrl(lang: Lang, id = GATE) {
  const query = new URLSearchParams();
  if (lang === "en") query.set("lang", lang);
  if (id !== GATE) query.set("spot", id);
  return query.size ? `/walk?${query}` : "/walk";
}

const paths = {
  map: "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15m6-12v15",
  pin: "M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1116 0z M15 10a3 3 0 11-6 0 3 3 0 016 0z",
  menu: "M4 5h16M4 12h16M4 19h16",
  close: "M5 5l14 14M19 5L5 19",
  next: "M2 12h20m-7-7 7 7-7 7",
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

export function Credits({ lang }: { lang: Lang }) {
  return (
    <small id="credits">
      {siteCopy(lang).dataCredit} · Painted Valley © 2026 Patch（MIT）· three.js（MIT）
    </small>
  );
}

type PanelProps = {
  label: string;
  trigger: ReactNode;
  className: string;
  children: ReactNode;
};

export function Panel({ label, trigger, className, children }: PanelProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        className={className}
        aria-haspopup="dialog"
        aria-label={label}
        onClick={() => dialog.current?.showModal()}
      >
        {trigger}
      </button>
      <dialog ref={dialog} aria-label={label} className="panel">
        <form method="dialog">
          <header>
            <h2>{label}</h2>
            <button type="submit" aria-label="關閉 · Close">
              <Icon name="close" />
            </button>
          </header>
          {children}
        </form>
      </dialog>
    </>
  );
}

type Destination = Pick<Spot, "id" | "zh" | "en">;
export function Destinations({
  spots,
  children,
  current,
  onGo,
  en,
}: {
  spots: Destination[];
  children?: ReactNode;
  current?: string;
  onGo: (id: string) => void;
  en: boolean;
}) {
  const title = current ? (en ? "Map" : "地圖") : en ? "Choose a starting point" : "選擇起點";
  return (
    <Panel
      label={title}
      className={current ? "hud-button" : "choose-link"}
      trigger={
        <>
          <Icon name="map" />
          <span>{title}</span>
        </>
      }
    >
      {children}
      {spots.map((spot) => (
        <button
          type="submit"
          className="spot"
          key={spot.id}
          onClick={() => onGo(spot.id)}
          aria-current={current === spot.id ? "location" : undefined}
        >
          <span>{en ? spot.en : spot.zh}</span>
          <small>{en ? spot.zh : spot.en}</small>
          <Icon name={current === spot.id ? "pin" : "next"} />
        </button>
      ))}
    </Panel>
  );
}
