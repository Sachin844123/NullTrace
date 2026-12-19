import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
const local = process.platform === "win32";
// Run the same browser checks against the Compose proxy and its real database.
const compose = process.env.NULLTRACE_COMPOSE === "1";
const python =
  local && existsSync("../.venv/Scripts/python.exe")
    ? ".venv\\Scripts\\python.exe"
    : "python";
export default defineConfig({
  testDir: "./spec",
  workers: 1,
  timeout: compose ? 180000 : 90000,
  expect: { timeout: compose ? 30000 : 12000 },
  use: {
    actionTimeout: compose ? 30000 : 10000,
    baseURL: compose ? "http://127.0.0.1:3000" : "http://127.0.0.1:3100",
    channel: local ? "chrome" : undefined,
    viewport: { width: 1440, height: 950 },
  },
  webServer: compose
    ? undefined
    : [
        {
          command:
            python +
            " -m uvicorn backend.main:app --host 127.0.0.1 --port 8000",
          cwd: "..",
          url: "http://127.0.0.1:8000/api/health",
          env: {
            DATABASE_URL: "sqlite:///:memory:",
            SECURE_COOKIE: "0",
          },
        },
        {
          command: "npm run start -- --hostname 127.0.0.1 --port 3100",
          url: "http://127.0.0.1:3100",
        },
      ],
});
