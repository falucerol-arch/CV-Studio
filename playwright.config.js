import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  use: { baseURL: 'http://127.0.0.1:5175/CV-Studio/', browserName: 'chromium', trace: 'retain-on-failure' },
  webServer: [
    {command:'node server/index.js',url:'http://127.0.0.1:4174/api/canva/status',env:{FRONTEND_URL:'http://127.0.0.1:5175/CV-Studio/',API_HOST:'127.0.0.1',API_PORT:'4174'}},
    { command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 5175 --strictPort', url: 'http://127.0.0.1:5175/CV-Studio/', timeout: 120000 },
  ],
});
