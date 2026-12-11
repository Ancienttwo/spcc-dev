import { CONTACT_EMAIL, LANGS, type Lang, siteCopy } from "./site";

function el<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = doc.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

function contactLink(doc: Document): HTMLAnchorElement {
  const link = el(doc, "a", CONTACT_EMAIL);
  link.href = `mailto:${CONTACT_EMAIL}`;
  return link;
}

function langSection(doc: Document, lang: Lang): HTMLElement {
  const copy = siteCopy(lang);
  const section = el(doc, "section");
  section.lang = lang;
  section.append(el(doc, "h1", copy.title), el(doc, "p", copy.intro));
  const note = el(doc, "p", copy.disclaimer);
  note.className = "disclaimer";
  note.append(" ", contactLink(doc));
  section.append(note, el(doc, "p", copy.dataCredit));
  return section;
}

/** Renders the static entry page into `root`, replacing what was there. */
export function renderEntryPage(doc: Document, root: HTMLElement): void {
  root.replaceChildren(...LANGS.map((lang) => langSection(doc, lang)));
}
