// Shared DB config for CLI scripts. Reads the same env vars as the app (see .env.example).
export function dbConfig(extra = {}) {
  const required = ['DB_HOST', 'DB_USER', 'DB_NAME'];
  const missing = required.filter((k) => !process.env[k]);
  if (missing.length) {
    console.error(`Missing environment variables: ${missing.join(', ')}. Copy .env.example to .env and fill it in.`);
    process.exit(1);
  }
  return {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME,
    charset: 'utf8mb4_unicode_ci',
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
    ...extra,
  };
}
