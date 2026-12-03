import { defineConfig } from '@playwright/test'

// The e2e build is separate from `dist` (CI's normal build) and is the only build with VITE_E2E set.
// The dummy Firebase/API values of .env.example (existing environment variables win).
process.loadEnvFile('.env.example')

const PORT = 3000

export default defineConfig({
  testDir: 'e2e',
  webServer: {
    command: `npx vite build --outDir dist-e2e --emptyOutDir && npx vite preview --outDir dist-e2e --port ${PORT} --strictPort`,
    env: { VITE_E2E: 'true' },
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  use: { baseURL: `http://localhost:${PORT}` },
  projects: [
    {
      name: 'phone',
      use: {
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: 'desktop',
      use: { browserName: 'chromium', viewport: { width: 1280, height: 800 } },
    },
  ],
})
