// Frontend runtime config. Reads from Vite's import.meta.env and validates
// at module load — failures here surface immediately at startup, not on
// first chat send.

const isDev = import.meta.env.DEV;

function requireEnv(name, { devFallback } = {}) {
  const value = import.meta.env[name];
  if (value) return value;
  if (isDev && devFallback) return devFallback;
  throw new Error(
    `Missing required env var: ${name}. ` +
      `Set it in Vercel (Project Settings → Environment Variables) or your local .env.`,
  );
}

export const CHAT_API_URL = requireEnv('VITE_CHAT_API_URL', {
  devFallback: 'http://localhost:3001',
});
