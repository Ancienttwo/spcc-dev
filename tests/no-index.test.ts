import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("Given the site must stay out of search engines until the school replies", () => {
  it("When a crawler reads robots.txt, Then every path is disallowed", () => {
    expect(read("public/robots.txt")).toMatch(/User-agent: \*\s+Disallow: \/\s*$/);
  });

  it("When Cloudflare Pages serves any path, Then it sends a noindex header", () => {
    expect(read("public/_headers")).toMatch(/^\/\*\n\s+X-Robots-Tag: noindex/);
  });
});

describe("Given the root route builds the document head", () => {
  it("When the head is rendered, Then it carries a robots noindex meta tag", async () => {
    const { Route } = await import("../src/routes/__root");
    const head = await Route.options.head?.({} as never);
    expect(head?.meta).toContainEqual({ name: "robots", content: "noindex, nofollow" });
  });
});
