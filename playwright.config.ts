import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4173/apps/demo/";

export default defineConfig({
  testDir: "./tests",
  testMatch: "*.spec.ts",
  use: { baseURL },
  webServer: [
    {
      command: "pnpm exec vite --host 127.0.0.1 --port 4173",
      url: baseURL,
      reuseExistingServer: (process.env.CI ?? "") === ""
    },
    {
      command: "pnpm viewer",
      url: "http://127.0.0.1:4174/",
      reuseExistingServer: (process.env.CI ?? "") === ""
    }
  ]
});
