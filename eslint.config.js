import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "src-tauri", "node_modules"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
    },
  },
  {
    // Componentes gerados pelo shadcn exportam variantes junto com os componentes.
    files: ["src/components/ui/**", "src/main.tsx"],
    rules: { "react-refresh/only-export-components": "off" },
  },
  {
    // O núcleo nunca lê o relógio: a hora atual entra como parâmetro `now`.
    files: ["src/core/**"],
    ignores: ["src/core/**/*.test.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
          message: "O núcleo não pode chamar Date.now(); receba `now` como parâmetro.",
        },
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: "O núcleo não pode usar new Date() sem argumentos; receba `now` como parâmetro.",
        },
      ],
    },
  },
);
