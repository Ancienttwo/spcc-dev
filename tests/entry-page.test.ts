// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { renderEntryPage } from "../app/src/page";
import { CONTACT_EMAIL } from "../app/src/site";

function renderFresh(): HTMLElement {
  const root = document.createElement("main");
  renderEntryPage(document, root);
  return root;
}

describe("Given a visitor opens the entry page", () => {
  it("When it renders, Then it shows a Traditional Chinese section first and an English one second", () => {
    const langs = [...renderFresh().querySelectorAll("section")].map((s) => s.lang);
    expect(langs).toEqual(["zh-Hant", "en"]);
  });

  it("When it renders, Then every language carries the disclaimer with a working contact link", () => {
    for (const note of renderFresh().querySelectorAll(".disclaimer")) {
      const link = note.querySelector("a");
      expect(link?.getAttribute("href")).toBe(`mailto:${CONTACT_EMAIL}`);
      expect(note.textContent).toMatch(/非官方|unofficial/);
    }
  });

  it("When it renders, Then the Lands Department data credit is visible in each language", () => {
    const text = renderFresh().textContent ?? "";
    expect(text).toContain("地政總署");
    expect(text).toContain("Lands Department");
  });

  it("When it is rendered twice into the same root, Then the old content is replaced, not duplicated", () => {
    const root = renderFresh();
    renderEntryPage(document, root);
    expect(root.querySelectorAll("section")).toHaveLength(2);
  });
});
