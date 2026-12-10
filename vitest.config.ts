import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Fixed time zone in tests so weekdays and midnight are deterministic.
// (Brazil has had no daylight saving time since 2019.)
process.env.TZ = "America/Sao_Paulo";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["src/**/*.test.ts"],
    env: { TZ: "America/Sao_Paulo" },
  },
});
