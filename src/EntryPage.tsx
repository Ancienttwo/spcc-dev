import { Link } from "@tanstack/react-router";
import { CONTACT_EMAIL, LANGS, type Lang, siteCopy } from "./site";

function LangSection({ lang }: Readonly<{ lang: Lang }>) {
  const copy = siteCopy(lang);
  return (
    <section lang={lang}>
      <h1>{copy.title}</h1>
      <p>{copy.intro}</p>
      <p>
        <Link to="/walk">{copy.enter}</Link>
      </p>
      <p className="disclaimer">
        {copy.disclaimer} <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
      </p>
      <p>{copy.dataCredit}</p>
    </section>
  );
}

/** Static entry page: Traditional Chinese first, English second. */
export function EntryPage() {
  return (
    <main id="app">
      {LANGS.map((lang) => (
        <LangSection key={lang} lang={lang} />
      ))}
    </main>
  );
}
