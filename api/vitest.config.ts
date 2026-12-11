import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { globalSetup: "./test/base-de-test.ts" },
});
