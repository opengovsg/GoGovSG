import swc from 'unplugin-swc'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // esbuild/oxc can't emit decorator metadata; inversify needs it.
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    globals: true,
    environment: 'node',
    pool: 'threads', // ~13% faster than forks per `vitest doctor`
    setupFiles: ['./test/server/setup.ts'],
    include: ['src/**/*.test.{ts,tsx,js}', 'test/**/*.test.{ts,tsx,js}'],
    exclude: ['test/end-to-end/**', 'test/integration/**', 'node_modules/**'],
    coverage: {
      include: ['src/server/**/*.{ts,js}'],
      exclude: ['**/__tests__/**', 'test/**'],
      thresholds: { statements: 24 },
    },
  },
})
