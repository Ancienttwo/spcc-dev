import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EntryPage } from "../src/EntryPage";
import { CONTACT_EMAIL } from "../src/site";

function render(): string {
  return renderToStaticMarkup(<EntryPage />);
}

describe("Given a visitor opens the entry page", () => {
  it("When it renders, Then the Traditional Chinese section comes before the English one", () => {
    const html = render();
    expect(html.indexOf('lang="zh-Hant"')).toBeGreaterThan(-1);
    expect(html.indexOf('lang="zh-Hant"')).toBeLessThan(html.indexOf('lang="en"'));
  });

  it("When it renders, Then each language carries the disclaimer with a contact link", () => {
    const html = render();
    const links = html.split(`href="mailto:${CONTACT_EMAIL}"`).length - 1;
    expect(links).toBe(2);
    expect(html).toContain("非官方");
    expect(html).toContain("unofficial");
  });

  it("When it renders, Then the Lands Department data credit is shown in both languages", () => {
    const html = render();
    expect(html).toContain("地政總署");
    expect(html).toContain("Lands Department");
  });
});
