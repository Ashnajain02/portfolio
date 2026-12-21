import process from 'node:process';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  if (command === 'build' && !env.VITE_CHAT_API_URL) {
    throw new Error(
      'VITE_CHAT_API_URL is not set, so the chat would not work in this build. ' +
        'Set it in Vercel (Project Settings → Environment Variables) or your local .env.',
    );
  }
  return { plugins: [react()] };
});
