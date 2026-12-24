import { defineConfig } from 'vitest/config';

// Vitest = test runner. Dipakai di backend dan frontend agar cara testing sama.
export default defineConfig({
  test: {
    globals: true, // describe, it, expect tersedia tanpa import
    environment: 'node',
    include: ['src/**/*.spec.ts'],
  },
});
