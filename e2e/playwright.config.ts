// Helhetstest (ström J): hela spelet i riktiga webbläsare mot Go-servern och Postgres.
//
// Kräver en tom (eller återanvändbar) Postgres-databas i FSM_E2E_DATABASE_URL och att
// web/dist är byggd (cd web && npm run build). Servern byggs och startas av Playwright.
import { defineConfig, devices } from '@playwright/test'

const port = Number(process.env.FSM_E2E_PORT ?? 8090)
const baseURL = `http://localhost:${port}`
const databaseURL =
  process.env.FSM_E2E_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/fsm_e2e?sslmode=disable'

export default defineConfig({
  testDir: './tests',
  timeout: 180_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    locale: 'sv-SE',
    timezoneId: 'Europe/Stockholm',
    trace: 'retain-on-failure',
    // Telefonstorlek, men utan mobilemulering: Chromiums pekemulering träffar fel
    // knapp efter scroll när datorn är hårt belastad (som i CI).
    ...devices['Desktop Chrome'],
    viewport: { width: 412, height: 839 },
  },
  webServer: {
    cwd: '..',
    command: 'go build -o e2e/.bin/fsm ./cmd/fsm && exec e2e/.bin/fsm serve',
    url: `${baseURL}/healthz`,
    timeout: 180_000,
    reuseExistingServer: !process.env.CI,
    stdout: 'pipe',
    env: {
      FSM_ADDR: `:${port}`,
      FSM_DATABASE_URL: databaseURL,
      FSM_BASE_URL: baseURL,
      FSM_SECURE_COOKIES: 'false',
    },
  },
})
