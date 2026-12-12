import process from 'node:process'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The dashboard talks to the Meridian gateway (server/index.js) for AI. In dev
// and preview, /api is forwarded to it (run `npm run server` in another terminal).
const apiProxy = {
  '/api': { target: process.env.GATEWAY_URL ?? 'http://127.0.0.1:3000', changeOrigin: true },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: { proxy: apiProxy },
  preview: { proxy: apiProxy },
})
