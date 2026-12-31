import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

const backend = process.env.BACKEND_URL ?? 'http://localhost:8080'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // In development the browser sees one address, as in production. So the session cookie works without CORS.
  server: { proxy: { '/api': backend, '/actuator': backend } },
  // Small files would become data: addresses, which the content security policy does not allow.
  build: { assetsInlineLimit: 0 },
  // A time zone west of Greenwich shows mistakes with dates that nobody in Europe would see.
  test: {
    env: { TZ: 'America/New_York' },
    environment: 'jsdom',
    setupFiles: './tests/setup.ts',
    include: ['tests/**/*.test.{ts,tsx}'],
  },
})
