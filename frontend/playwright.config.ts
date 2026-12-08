import { defineConfig } from '@playwright/test'

const live = process.env.RUN_LIVE_GEMINI === '1'
const baseURL = live ? 'http://127.0.0.1:5173' : 'http://127.0.0.1:4173'

export default defineConfig({
  testDir: './tests',
  workers: 1,
  use: { baseURL, channel: process.env.PLAYWRIGHT_CHANNEL },
  webServer: live ? undefined : {
    command: 'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4173 --strictPort --bypass-lock',
    url: baseURL,
  },
})
