import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      'duck-block': path.resolve(
        'node_modules/@duckdb/duckdb-wasm/dist/duckdb-browser-blocking.mjs',
      ),
    },
  },
  worker: { format: 'es' },
  build: { assetsInlineLimit: 0 },
  server: { host: '127.0.0.1' },
})
