import { defineConfig, devices } from '@playwright/test';
import { nxE2EPreset } from '@nx/playwright/preset';
import { workspaceRoot } from '@nx/devkit';

const isCI = !!process.env['CI'];

// The database of docker-compose.yml. These values win over any .env file, so the tests can
// never write to another database.
const apiEnv = {
  DB_HOST: 'localhost',
  DB_PORT: '5432',
  DB_USERNAME: 'financial_user',
  DB_PASSWORD: 'financial_pass',
  DB_NAME: 'financial_dashboard',
  DB_SSL: 'false',
  JWT_SECRET: 'e2e-access-secret',
  JWT_EXPIRES_IN: '15m',
  JWT_REFRESH_SECRET: 'e2e-refresh-secret',
  JWT_REFRESH_EXPIRES_IN: '7d',
  PORT: '3000',
};

const frontend = (name: string, port: number) => ({
  command: `npx nx serve ${name}`,
  url: `http://localhost:${port}`,
  reuseExistingServer: !isCI,
  timeout: 240_000,
  cwd: workspaceRoot,
});

/** Starts the whole application: database schema, API, shell and the three remotes. */
export default defineConfig({
  ...nxE2EPreset(import.meta.dirname, { testDir: './src' }),
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: 'http://localhost:4200',
    locale: 'es-ES',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'npm run migration:run && npx nx build api && node dist/apps/api/main.js',
      url: 'http://localhost:3000/api',
      // Never reuse an API that is already running: it could be connected to another database.
      reuseExistingServer: false,
      timeout: 240_000,
      cwd: workspaceRoot,
      env: apiEnv,
    },
    frontend('dashboard', 4201),
    frontend('transactions', 4202),
    frontend('profile', 4203),
    frontend('shell', 4200),
  ],
  projects: [
    {
      name: 'chrome',
      // Uses the installed Google Chrome, so there is no browser to download.
      use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    },
  ],
});
