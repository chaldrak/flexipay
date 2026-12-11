import { defineConfig } from "vitest/config";

export default defineConfig({
  // Les fichiers de test partagent une base : ils passent l'un après l'autre.
  test: { globalSetup: "./test/base-de-test.ts", fileParallelism: false },
});
