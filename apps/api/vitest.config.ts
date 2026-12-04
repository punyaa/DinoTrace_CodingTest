import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // One shared Postgres database, so files run one at a time.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
    env: {
      // The simulated provider returns immediately during tests.
      PROVIDER_DELAY_MS: '0',
    },
  },
})
