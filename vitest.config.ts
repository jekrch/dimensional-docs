import { defineConfig } from "vitest/config";

// Parsing and server rendering only, so no DOM. The reading harness's
// tests run here too, on its fake backend.
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}", "skill/**/*.test.ts", "packages/**/*.test.ts", "action/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov"],
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.{ts,tsx}", "src/index.ts"],
    },
  },
});
