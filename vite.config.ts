import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    // Fully static output for Cloudflare Pages: every route is prerendered at build time.
    tanstackStart({ prerender: { enabled: true, crawlLinks: true } }),
    // React's plugin must come after Start's.
    viteReact(),
    tailwindcss(),
  ],
  test: {
    include: ["tests/**/*.test.{ts,tsx,js}"],
    environment: "node",
  },
});
