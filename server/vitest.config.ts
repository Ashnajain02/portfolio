import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Keep the test runtime hermetic — don't load .env (which would
    // require real DB / OpenAI credentials just to start).
    env: {
      OPENAI_API_KEY: 'sk-test',
      DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
    },
  },
});
