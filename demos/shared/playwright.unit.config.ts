import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests",
  testMatch: ["market.spec.ts", "position.spec.ts", "ui.spec.ts"],
  fullyParallel: true,
});
