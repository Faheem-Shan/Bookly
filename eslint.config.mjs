import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Book covers come from the backend and the layout relies on plain <img> sizing;
      // switching to next/image is a separate, visual change.
      "@next/next/no-img-element": "off",
    },
  },
  // backend/ holds the FastAPI project and its Python .venv
  globalIgnores([".next/**", "out/**", "build/**", "dist/**", "next-env.d.ts", "backend/**"]),
]);
