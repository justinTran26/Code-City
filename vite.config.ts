/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // Relative paths, so the built site works at any address (for example GitHub Pages sub-folders).
  base: './',
  plugins: [react()],
  // Without this the tests see an empty stylesheet (tests/interface.test.ts reads it).
  test: { css: true },
})
