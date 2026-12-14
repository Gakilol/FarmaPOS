import { defineConfig, globalIgnores } from "eslint/config"
import nextVitals from "eslint-config-next/core-web-vitals"
import nextTs from "eslint-config-next/typescript"

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Deuda heredada visible sin bloquear la adopción inicial de CI. Las demás
    // reglas de Next/React/TypeScript conservan su severidad oficial.
    rules: {
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-require-imports": "warn",
      "prefer-const": "warn",
      "react-hooks/immutability": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/static-components": "warn",
      "react/no-unescaped-entities": "warn",
    },
  },
  globalIgnores([
    ".next/**",
    "catalogo/.next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "output/**",
    "outputs/**",
    "tmp/**",
    "next-env.d.ts",
  ]),
])
