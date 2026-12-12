import mysql from 'mysql2/promise';

// Test helper only: connects with the same DB_* variables the app uses (loaded from .env).
export async function db() {
  return mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    dateStrings: true,
    timezone: '+06:00',
  });
}

export const E2E_EMAIL = 'e2e-admin@example.test';
export const E2E_EDITOR = 'e2e-support@example.test';
export const STATE = 'tests/e2e/.auth/admin.json';
