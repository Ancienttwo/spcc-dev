import { describe, expect, it } from "vitest";
import { renderRoute } from "./render-route";

describe("Given a visitor opens the scene page", () => {
  it("When the page is prerendered, Then it has the canvas and loading text the scene draws into", async () => {
    const html = await renderRoute("/walk");
    expect(html).toMatch(/<canvas id="view"[^>]*>/);
    expect(html).toContain('id="loading"');
  });

  it("When the page is prerendered, Then the renderer and Lands Department credits are visible", async () => {
    const html = await renderRoute("/walk");
    expect(html).toContain("Painted Valley © 2026 Patch（MIT）");
    expect(html).toContain("地政總署");
  });
});
