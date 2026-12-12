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
  build: {
    chunkSizeWarningLimit: 1200, // three.js alone is ~700 kB
    rolldownOptions: {
      output: {
        // Keep the big 3D libraries in their own cached chunks.
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/](three|camera-controls|three-stdlib)[\\/]/, priority: 3 },
            { name: 'r3f', test: /node_modules[\\/]@react-three[\\/]/, priority: 2 },
          ],
        },
      },
    },
  },
  server: { proxy: apiProxy },
  preview: { proxy: apiProxy },
})
