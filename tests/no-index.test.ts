import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("Given the site must stay out of search engines until the school replies", () => {
  it("When a crawler reads robots.txt, Then every path is disallowed", () => {
    expect(read("app/public/robots.txt")).toMatch(/User-agent: \*\s+Disallow: \/\s*$/);
  });

  it("When Cloudflare Pages serves any path, Then it sends a noindex header", () => {
    expect(read("app/public/_headers")).toMatch(/^\/\*\n\s+X-Robots-Tag: noindex/);
  });

  it("When the HTML is fetched, Then it carries a robots noindex meta tag", () => {
    expect(read("app/index.html")).toContain('<meta name="robots" content="noindex, nofollow" />');
  });
});
