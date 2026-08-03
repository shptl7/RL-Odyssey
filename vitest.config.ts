import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Unit tests only. The e2e/ specs are Playwright's, and Vitest's default glob would
    // otherwise try to collect them and fail on the @playwright/test import.
    include: ['src/**/*.test.ts'],
  },
});
