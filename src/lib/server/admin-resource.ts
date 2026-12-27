import 'server-only';
import { getResource, type Resource } from '../admin/resources';
import { type SessionUser } from './auth';
import { adminGuard, HttpError } from './api';

/** Resolve a resource key and check that its section is open for the user. */
export async function guardResource(req: Request, key: string): Promise<{ r: Resource; user: SessionUser }> {
  const r = getResource(key);
  if (!r) throw new HttpError(404, 'Unknown section');
  const user = await adminGuard(req); // the address decides the section (lib/sections.ts)
  return { r, user };
}

export function parseId(v: string): number {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, 'Invalid id');
  return n;
}

export async function readJson(req: Request): Promise<Record<string, any>> {
  const len = Number(req.headers.get('content-length') || 0);
  if (len > 2_000_000) throw new HttpError(413, 'Request too large');
  try {
    const body = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    return body;
  } catch {
    throw new HttpError(400, 'Invalid request body');
  }
}
