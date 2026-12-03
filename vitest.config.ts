import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Exists only to teach vitest the `@/` alias that `tsconfig.json` and Next.js
 * already understand. Without it any module under test that imports `@/lib/...`
 * fails to resolve, which looks like a missing file rather than a missing
 * alias.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
    },
  },
});
