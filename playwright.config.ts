import { defineConfig } from "@playwright/test";

const PORT = 3418;
// Set E2E_URL to test a deployed site instead of a local build.
const LIVE = process.env.E2E_URL;

// Uses the Edge already on the machine, so there is no browser to download.
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 3,
  timeout: 20_000,
  outputDir: ".cache/playwright",
  reporter: "list",
  use: { baseURL: LIVE ?? `http://localhost:${PORT}`, channel: process.env.PW_CHANNEL ?? "msedge" },
  webServer: LIVE ? undefined : {
    command: `npm run build && npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    timeout: 180_000,
    reuseExistingServer: true,
  },
});
