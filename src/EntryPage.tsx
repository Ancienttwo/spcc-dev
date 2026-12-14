import grid from "../data/walk/grid.json";
import { Credits, Destinations, Icon, Panel, useLanguage, walkUrl } from "./Campus";
import { CONTACT_EMAIL, LANGS, siteCopy } from "./site";

export function EntryPage() {
  const { lang, en, setLang } = useLanguage();
  return (
    <main id="app" className="arrival" lang={lang}>
      <header className="arrival-bar">
        <div className="wordmark">
          SPCC <span>Metaverse</span>
        </div>
        <div className="language">
          {LANGS.map((value) => (
            <button
              key={value}
              type="button"
              lang={value}
              aria-pressed={lang === value}
              onClick={() => setLang(value)}
            >
              {value === "en" ? "EN" : "繁中"}
            </button>
          ))}
        </div>
      </header>
      <section className="invitation">
        <p>{en ? "Mid-Levels  /  MacDonnell Road" : "香港半山　/　麥當勞道"}</p>
        <h1>{siteCopy(lang).title}</h1>
        <div lang={en ? "zh-Hant" : "en"}>{siteCopy(en ? "zh-Hant" : "en").title}</div>
        <nav>
          <a className="enter" href={walkUrl(lang)}>
            {siteCopy(lang).enter}
            <Icon name="next" />
          </a>
          <Destinations
            spots={grid.spots}
            en={en}
            onGo={(id) => location.assign(walkUrl(lang, id))}
          />
        </nav>
      </section>
      <footer className="arrival-bar">
        <Panel
          className="about"
          label={en ? "About the walk" : "關於校舍漫遊"}
          trigger={
            en
              ? "Unofficial recreation of the pre-2008 campus · About"
              : "非官方作品　·　依公開資料推想重建 2008 年前的校舍"
          }
        >
          {LANGS.map((value) => {
            const copy = siteCopy(value);
            return (
              <section key={value} lang={value}>
                <h3>{copy.title}</h3>
                <p>{copy.intro}</p>
                <p>
                  {copy.disclaimer} <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
                </p>
                <small>{copy.dataCredit}</small>
              </section>
            );
          })}
        </Panel>
        <Credits lang={lang} />
      </footer>
    </main>
  );
}
