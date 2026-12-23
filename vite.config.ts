/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // Relative paths, so the built site works at any address (for example GitHub Pages sub-folders).
  base: './',
  plugins: [react()],
  test: {
    // Without this the tests see an empty stylesheet (tests/interface.test.ts reads it).
    css: true,
    // The checks on GitHub run on a slower machine, which sets CI. Some tests give it more time.
    testTimeout: process.env.CI ? 60_000 : 15_000,
    env: { SLOW_MACHINE: process.env.CI ? 'yes' : '' },
  },
})
