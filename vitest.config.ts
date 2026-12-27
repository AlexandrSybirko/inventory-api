import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    env: { DATABASE_URL: ":memory:" },
    setupFiles: ["./tests/setup.ts"],
  },
});
