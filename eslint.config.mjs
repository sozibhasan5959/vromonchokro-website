import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      // Download links to API routes (CSV, SQL backup) must be plain <a>; this Pages Router rule misreads them.
      "@next/next/no-html-link-for-pages": "off",
    },
  },
  {
    // Admin code handles rows of config-driven tables whose shape is only known at runtime,
    // and previews arbitrary uploaded/remote images where next/image adds nothing.
    files: ["src/components/admin/**", "src/app/admin/**", "src/app/api/admin/**", "src/lib/admin/**", "src/lib/server/**"],
    rules: { "@typescript-eslint/no-explicit-any": "off", "@next/next/no-img-element": "off" },
  },
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      "out/**",
      "build/**",
      "next-env.d.ts",
      "playwright-report/**",
      "test-results/**",
    ],
  },
];

export default eslintConfig;
