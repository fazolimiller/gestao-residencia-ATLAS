import { defineConfig } from "@playwright/test";

/**
 * Testes de ponta a ponta. Rodam contra uma CÓPIA de produção (next build + next start) na porta 3100
 * e contra um banco separado (atlas_e2e), recriado do zero a cada execução. Não mexem no banco de
 * desenvolvimento nem no servidor da porta 3000.
 *
 * Usa o Microsoft Edge já instalado no Windows (sem baixar navegador).
 */
const PORTA = 3100;
export const URL_BANCO_E2E = "postgresql://atlas:atlas_dev_local@localhost:5432/atlas_e2e";

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/preparar-banco.ts",
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${PORTA}`,
    channel: "msedge",
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: `npm run build && npm run start -- -p ${PORTA}`,
    url: `http://localhost:${PORTA}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    env: {
      DATABASE_URL: URL_BANCO_E2E,
      BETTER_AUTH_URL: `http://localhost:${PORTA}`,
      NEXT_DIST_DIR: ".next-e2e",
      // Os testes fazem muitos logins seguidos; o limite de 5 por minuto fica mais alto só aqui.
      LOGIN_RATE_MAX: "200",
      STORAGE_DRIVER: "local",
      STORAGE_LOCAL_DIR: ".armazenamento-e2e",
    },
  },
});
