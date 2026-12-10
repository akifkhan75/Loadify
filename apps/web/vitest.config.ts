import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['e2e/**', 'node_modules/**', '.next/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov', 'json-summary'],
      // Gate: the logic layer (API client wiring, auth state, CSV parsing) plus the dashboard, team, billing, imports and recurring pages.
      // Other UI pages/components under src/app and src/components are NOT gated: they have no component tests yet
      // and are only covered by the Playwright smoke test. This is a documented gap, not a claim of coverage.
      include: ['src/lib/**/*.ts', 'src/context/**/*.tsx', 'src/app/page.tsx', 'src/app/team/page.tsx', 'src/app/billing/page.tsx', 'src/app/imports/page.tsx', 'src/app/recurring/page.tsx'],
      exclude: ['**/__tests__/**', '**/*.test.*'],
      thresholds: { lines: 80, branches: 80, functions: 80, statements: 80 },
    },
  },
});
