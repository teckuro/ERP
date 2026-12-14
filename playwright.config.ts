import { cargarEntornoStaging } from './scripts/lib/entorno-staging.mjs';
import { defineConfig } from '@playwright/test';

// Credenciales y opciones E2E: solo staging. No corre si la app apunta a otra base.
cargarEntornoStaging();

export default defineConfig({
  testDir: './tests',
  snapshotDir: './tests/__snapshots__',
  timeout: 30_000,
  expect: {
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.01,
    },
  },
  use: {
    baseURL: 'http://localhost:4200',
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: 'npm run start -- --host 127.0.0.1 --port 4200',
    url: 'http://127.0.0.1:4200',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});

