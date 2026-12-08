import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    root: './',
    include: ['**/*.spec.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov', 'json-summary'],
      include: ['src/**/*.ts'],
      exclude: [
        'src/main.ts',
        'src/**/*.module.ts',
        'src/**/*.dto.ts',
        'src/**/*.entity.ts',
        '**/*.spec.ts',
      ],
      thresholds: {
        // CLAUDE.md mandates ≥80% line AND branch; ≥90% on critical paths
        // (booking state machine, auth, tenant isolation, pricing, offers, payments, ledger)
        lines: 80,
        branches: 80,
        functions: 80,
        statements: 80,
      },
    },
  },
});
