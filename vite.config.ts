import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

/**
 * WHY: `base: './'` makes the compiled app portable. Kyle can place the `dist`
 * folder at the root of a Kiowa host or beneath a subdirectory without rebuilding
 * absolute asset URLs. Hash routing handles page refreshes without Apache rules.
 */
export default defineConfig({
  base: './',
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: true,
  },
});
