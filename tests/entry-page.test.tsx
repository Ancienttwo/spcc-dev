import { describe, expect, it } from "vitest";
import { CONTACT_EMAIL } from "../src/site";
import { renderRoute } from "./render-route";

const render = (): Promise<string> => renderRoute("/");

describe("Given a visitor opens the entry page", () => {
  it("When it renders, Then the Traditional Chinese section comes before the English one", async () => {
    const html = await render();
    expect(html.indexOf('lang="zh-Hant"')).toBeGreaterThan(-1);
    expect(html.indexOf('lang="zh-Hant"')).toBeLessThan(html.indexOf('lang="en"'));
  });

  it("When it renders, Then each language carries the disclaimer with a contact link", async () => {
    const html = await render();
    const links = html.split(`href="mailto:${CONTACT_EMAIL}"`).length - 1;
    expect(links).toBe(2);
    expect(html).toContain("非官方");
    expect(html).toContain("unofficial");
  });

  it("When it renders, Then the Lands Department data credit is shown in both languages", async () => {
    const html = await render();
    expect(html).toContain("地政總署");
    expect(html).toContain("Lands Department");
  });

  it("When it renders, Then it links to the scene page", async () => {
    expect(await render()).toContain('href="/walk"');
  });
});
