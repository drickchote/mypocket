import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Fuso fixo nos testes para que dias da semana e meia-noite sejam determinísticos.
// (O Brasil não tem horário de verão desde 2019.)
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
