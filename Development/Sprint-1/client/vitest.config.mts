import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Run with: npm test (or npm run test:coverage for the SonarQube coverage report)
export default defineConfig({
  plugins: [react()],
  test: {
    include: ['tests/**/*.test.tsx'],
    environment: 'jsdom',
    setupFiles: ['tests/setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/main.tsx', 'src/vite-env.d.ts'],
      reporter: ['text-summary', 'lcov'],
    },
  },
});
