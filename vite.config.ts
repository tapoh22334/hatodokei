/// <reference types="vitest" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  // tauri.conf.json's devUrl points here.
  server: { port: 3000, strictPort: true },
  test: { environment: 'jsdom', setupFiles: ['src/test-setup.ts'] },
})
