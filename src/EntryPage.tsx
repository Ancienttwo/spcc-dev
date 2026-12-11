import { Link } from "@tanstack/react-router";
import { CONTACT_EMAIL, LANGS, type Lang, siteCopy } from "./site";

function LangSection({ lang }: Readonly<{ lang: Lang }>) {
  const copy = siteCopy(lang);
  return (
    <section
      lang={lang}
      className="mt-12 border-t border-rule pt-8 first:mt-0 first:border-t-0 first:pt-0"
    >
      <h1 className="text-3xl font-semibold tracking-wide">{copy.title}</h1>
      <p>{copy.intro}</p>
      <p>
        <Link to="/walk" className="underline underline-offset-4">
          {copy.enter}
        </Link>
      </p>
      <p className="disclaimer text-sm text-ink-soft">
        {copy.disclaimer} <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
      </p>
      <p>{copy.dataCredit}</p>
    </section>
  );
}

/** Static entry page: Traditional Chinese first, English second. */
export function EntryPage() {
  return (
    <main id="app" className="mx-auto max-w-2xl px-6 py-12 leading-relaxed">
      {LANGS.map((lang) => (
        <LangSection key={lang} lang={lang} />
      ))}
    </main>
  );
}
