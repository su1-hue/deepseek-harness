/**
 * Scoped coverage gate for the agentiaDSH client package only.
 *
 * The repo-wide vitest.config.ts enforces per-file 100% across the whole
 * monorepo; this scoped config applies the same 100% bar to
 * packages/client/agentia-dsh/src/client so the plugin can be verified in
 * isolation (including the frame-wide consent banner).
 */
import tsconfigPaths from 'vite-tsconfig-paths'
import { defineConfig } from 'vitest/config'
import { standardDecoratorPlugin, vitestExecArgv } from './vitest.shared.ts'

export default defineConfig({
  plugins: [standardDecoratorPlugin(), tsconfigPaths({ projects: ['./tsconfig.base.json'] })],
  test: {
    include: ['packages/client/agentia-dsh/tests/**/*.spec.{ts,tsx}'],
    poolOptions: {
      threads: { execArgv: vitestExecArgv },
    },
    coverage: {
      provider: 'v8',
      include: ['packages/client/agentia-dsh/src/client/**/*.{ts,tsx}'],
      reporter: ['text', 'json-summary'],
      thresholds: { 100: true },
    },
  },
})
