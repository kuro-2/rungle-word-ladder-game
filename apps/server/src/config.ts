import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const envFile = fileURLToPath(new URL('../../../.env', import.meta.url));
const hasFile = fs.existsSync(envFile);
if (hasFile) process.loadEnvFile(envFile);
const filePort = hasFile ? parseEnv(fs.readFileSync(envFile, 'utf8')).PORT : undefined;

const env = process.env;
const production = env.NODE_ENV === 'production';
const missing = production ? ['DATABASE_URL', 'WEB_ORIGIN'].filter((k) => !env[k]) : [];
if (missing.length) throw new Error(`Missing settings: ${missing.join(', ')}. See docs/ARCHITECTURE.md, section 11.`);

export const config = {
  production,
  // Tools that run both apps often set PORT for the web one, so local work only listens to .env or SERVER_PORT.
  port: Number(production ? env.PORT : env.SERVER_PORT || filePort) || 3000,
  databaseUrl: env.DATABASE_URL || '',
  /** Where the built-in database lives when DATABASE_URL is empty. "memory" keeps nothing. */
  localData: env.LOCAL_DATA || fileURLToPath(new URL('../../../.data/pglite', import.meta.url)),
  webOrigins: (env.WEB_ORIGIN || '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean),
  googleClientId: env.GOOGLE_CLIENT_ID || '',
};

/** Live: only our site. Local work: also other addresses on the home network, to try real phones. */
export function originAllowed(origin: string | undefined): boolean {
  if (!origin) return true; // not a browser page on another site
  if (config.webOrigins.includes(origin)) return true;
  return !production && /^http:\/\/(localhost|127\.0\.0\.1|10\.[\d.]+|192\.168\.[\d.]+|172\.(1[6-9]|2\d|3[01])\.[\d.]+)(:\d+)?$/.test(origin);
}
