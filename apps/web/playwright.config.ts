import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  use: {
    baseURL: "http://localhost:4173",
    trace: "retain-on-failure",
    // Micro simulé (signal de test) pour la dictée.
    permissions: ["microphone"],
    launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
  },
  projects: [
    { name: "ordinateur", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "pnpm build && pnpm preview --port 4173 --strictPort",
    url: "http://localhost:4173",
    reuseExistingServer: true,
    // L'assistant répond par le simulateur : pas d'appel aux vraies IA (ni quota, ni clé).
    env: { IA_FOURNISSEUR: "simulation", IA_CODE_ACCES: "", SYNC_BASE: "memoire", DATABASE_URL: "" },
    timeout: 120_000,
  },
});
