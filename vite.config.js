import process from 'node:process'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Nova talks to the local Ollama server through this proxy, so the browser
// never makes a cross-origin request and nothing leaves the machine.
const ollamaProxy = {
  '/ollama': {
    target: process.env.OLLAMA_HOST ?? 'http://127.0.0.1:11434',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/ollama/, ''),
    configure: (proxy) => {
      proxy.on('proxyReq', (req) => req.removeHeader('origin'))
    },
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: { proxy: ollamaProxy },
  preview: { proxy: ollamaProxy },
})
