import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{js,jsx}'],
    // Provide a stub for the env var our config module requires at load.
    env: {
      VITE_CHAT_API_URL: 'http://localhost:3001',
    },
  },
});
