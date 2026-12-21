// Frontend runtime config, read from Vite's import.meta.env.
//
// `vite build` refuses to run without these (see vite.config.js), so a missing
// value shouldn't reach production. If one does, only the chat is unavailable;
// the rest of the site doesn't need it.

const isDev = import.meta.env.DEV;

function readEnv(name, { devFallback } = {}) {
  const value = import.meta.env[name];
  if (value) return value;
  if (isDev && devFallback) return devFallback;
  console.error(
    `Missing required env var: ${name}. ` +
      `Set it in Vercel (Project Settings → Environment Variables) or your local .env.`,
  );
  return null;
}

/** Base URL of the chat backend, or null when it isn't configured. */
export const CHAT_API_URL = readEnv('VITE_CHAT_API_URL', {
  devFallback: 'http://localhost:3001',
});
