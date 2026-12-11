import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Live checks against the real Open Library and Supabase (network required).
 * Run with `npm run verify:recs`. Not part of `npm test`.
 */
process.loadEnvFile(".env.local");

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // Server-only modules are safe to import in this Node test run.
      "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/live/**/*.live.ts"],
    testTimeout: 120_000,
    fileParallelism: false,
  },
});
