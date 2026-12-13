import 'server-only';
import { queryOne } from '../db';
import { HttpError } from './api';

export async function staffId(v: unknown): Promise<number | null> {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0 || !(await queryOne('SELECT id FROM users WHERE id = ? AND is_active = 1', [n]))) throw new HttpError(422, 'Unknown staff member');
  return n;
}

export function money(v: unknown, field: string): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 100_000_000) throw new HttpError(422, `${field}: enter a valid amount`);
  return Math.round(n * 100) / 100;
}

export function dateOrNull(v: unknown, field: string): string | null {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new HttpError(422, `${field}: invalid date`);
  return v;
}

export const PAY_METHODS = ['bkash', 'nagad', 'rocket', 'bank', 'cash', 'card', 'eps', 'sslcommerz', 'other'] as const;
