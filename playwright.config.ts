import { defineConfig } from '@playwright/test';

const WEB = 5183, SERVER = 3100;
// A real production build in its own folder and ports, so tests never disturb `npm run dev` or dist.
const out = '../../node_modules/.cache/e2e-web';
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  fullyParallel: true,
  workers: 3,
  use: { baseURL: `http://localhost:${WEB}`, viewport: { width: 390, height: 844 }, trace: 'retain-on-failure' },
  webServer: [
    { command: 'npx tsx src/index.ts', cwd: 'apps/server', url: `http://localhost:${SERVER}/healthz`, env: { SERVER_PORT: String(SERVER), LOCAL_DATA: 'memory', DATABASE_URL: process.env.E2E_DATABASE_URL ?? '', LOG_LEVEL: 'warn' }, timeout: 120_000 },
    { command: `npx vite build --outDir ${out} --emptyOutDir && npx vite preview --outDir ${out} --port ${WEB}`, cwd: 'apps/web', url: `http://localhost:${WEB}`, env: { VITE_SERVER_URL: `http://localhost:${SERVER}` }, timeout: 180_000 },
  ],
});
