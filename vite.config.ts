import { resolve } from 'node:path'
import { defineConfig } from 'vite'

const isolation = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

export default defineConfig({
  server: { port: 5173, headers: isolation },
  preview: { headers: isolation },
  build: {
    target: 'es2022',
    rollupOptions: { input: { main: resolve(import.meta.dirname, 'index.html'), worldLab: resolve(import.meta.dirname, 'world-lab.html') } },
  },
  worker: { format: 'es' },
})
