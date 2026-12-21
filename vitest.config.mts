import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@content": r("./data-src/content"),
      "@demo": r("./data-src/demo"),
      "@": r("./src"),
      // Next's guard against client imports; a no-op in tests.
      "server-only": r("./tests/support/empty.ts"),
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
  },
});
