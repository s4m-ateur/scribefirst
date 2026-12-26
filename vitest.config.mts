import { defineConfig } from "vitest/config";

export default defineConfig({
  // The searches are real work, so allow for a busy machine.
  test: { include: ["tests/**/*.test.ts"], testTimeout: 20_000 },
});
