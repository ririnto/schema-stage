import { defineConfig } from "oxlint";
import core from "ultracite/oxlint/core";
import react from "ultracite/oxlint/react";

export default defineConfig({
  env: core.env,
  extends: [core, react],
  ignorePatterns: core.ignorePatterns,
  options: { typeAware: true, typeCheck: true },
  overrides: [
    {
      files: ["**/*.ts", "**/*.tsx"],
      rules: {
        "eslint/default-case": "off",
        "typescript/consistent-return": "off",
        "typescript/switch-exhaustiveness-check": "error"
      }
    },
    {
      files: ["tests/*.spec.ts"],
      jsPlugins: ["eslint-plugin-playwright"],
      rules: {
        "playwright/consistent-spacing-between-blocks": "error",
        "playwright/expect-expect": "error",
        "playwright/max-nested-describe": "error",
        "playwright/missing-playwright-await": "error",
        "playwright/no-conditional-expect": "error",
        "playwright/no-conditional-in-test": "error",
        "playwright/no-duplicate-hooks": "error",
        "playwright/no-duplicate-slow": "error",
        "playwright/no-element-handle": "error",
        "playwright/no-eval": "error",
        "playwright/no-focused-test": "error",
        "playwright/no-force-option": "error",
        "playwright/no-identical-title": "error",
        "playwright/no-nested-step": "error",
        "playwright/no-networkidle": "error",
        "playwright/no-page-pause": "error",
        "playwright/no-skipped-test": "error",
        "playwright/no-standalone-expect": "error",
        "playwright/no-unnecessary-assertions": "error",
        "playwright/no-unsafe-references": "error",
        "playwright/no-unused-locators": "error",
        "playwright/no-useless-await": "error",
        "playwright/no-useless-not": "error",
        "playwright/no-wait-for-navigation": "error",
        "playwright/no-wait-for-selector": "error",
        "playwright/no-wait-for-timeout": "error",
        "playwright/prefer-hooks-in-order": "error",
        "playwright/prefer-hooks-on-top": "error",
        "playwright/prefer-locator": "error",
        "playwright/prefer-to-have-count": "error",
        "playwright/prefer-to-have-length": "error",
        "playwright/prefer-web-first-assertions": "error",
        "playwright/valid-describe-callback": "error",
        "playwright/valid-expect": "error",
        "playwright/valid-expect-in-promise": "error",
        "playwright/valid-test-tags": "error",
        "playwright/valid-title": "error"
      }
    },
    {
      files: ["tests/*.test.ts"],
      plugins: ["vitest"],
      rules: {
        "vitest/expect-expect": "error",
        "vitest/hoisted-apis-on-top": "error",
        "vitest/no-alias-methods": "error",
        "vitest/no-commented-out-tests": "error",
        "vitest/no-conditional-expect": "error",
        "vitest/no-conditional-tests": "error",
        "vitest/no-disabled-tests": "error",
        "vitest/no-duplicate-hooks": "error",
        "vitest/no-focused-tests": "error",
        "vitest/no-identical-title": "error",
        "vitest/no-import-node-test": "error",
        "vitest/no-interpolation-in-snapshots": "error",
        "vitest/no-mocks-import": "error",
        "vitest/no-standalone-expect": "error",
        "vitest/no-test-prefixes": "error",
        "vitest/no-test-return-statement": "error",
        "vitest/no-unneeded-async-expect-function": "error",
        "vitest/require-awaited-expect-poll": "error",
        "vitest/require-local-test-context-for-concurrent-snapshots": "error",
        "vitest/valid-describe-callback": "error",
        "vitest/valid-expect-in-promise": "error",
        "vitest/valid-title": "error",
        "vitest/warn-todo": "error",
        "vitest/require-to-throw-message": "error",
        "vitest/require-mock-type-parameters": "error",
        "vitest/valid-expect": ["error", { maxArgs: 2 }]
      }
    }
  ],
  rules: {
    "typescript/no-require-imports": "error",
    "import/no-dynamic-require": "error",
    "no-continue": "error",
    "no-void": "error",
    "jsx-a11y/no-autofocus": "error",
    "react/forward-ref-uses-ref": "error",
    "react/no-array-index-key": "error",
    "react/no-unknown-property": "error",
    "typescript/no-floating-promises": ["error", { ignoreVoid: false }],
    "typescript/require-await": "error",
    "eslint/no-useless-assignment": "error",
    "promise/no-return-in-finally": "error",
    "unicorn/no-useless-undefined": "off",
    "unicorn/no-useless-iterator-to-array": "error",
    "typescript/prefer-optional-chain": "error"
  }
});
