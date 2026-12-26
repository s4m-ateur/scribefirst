import { defineConfig } from "@playwright/test";

const PORT = 3418;

// Uses the Edge already on the machine, so there is no browser to download.
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 3,
  timeout: 20_000,
  outputDir: ".cache/playwright",
  reporter: "list",
  use: { baseURL: `http://localhost:${PORT}`, channel: process.env.PW_CHANNEL ?? "msedge" },
  webServer: {
    command: `npm run build && npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    timeout: 180_000,
    reuseExistingServer: true,
  },
});
