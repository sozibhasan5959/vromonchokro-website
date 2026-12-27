import 'server-only';
import { NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { getSessionUser, mayOpen, type SessionUser } from './auth';
import { sameOrigin } from './request';

export class HttpError extends Error {
  constructor(public status: number, message: string, public details?: unknown) {
    super(message);
  }
}

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

/**
 * Guard for admin API routes: signed-in user, a section that is open for them, and for state-changing methods
 * a same-origin request carrying the session's CSRF token in the X-CSRF-Token header.
 */
export async function adminGuard(req: Request, check?: (u: SessionUser) => boolean): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new HttpError(401, 'Not signed in');
  if ((check && !check(user)) || !mayOpen(user, new URL(req.url).pathname)) throw new HttpError(403, 'This is not open for you');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    const token = (await headers()).get('x-csrf-token');
    if (!(await sameOrigin()) || !token || token !== user.csrf) throw new HttpError(403, 'Security check failed. Reload the page and try again.');
  }
  return user;
}

export function handle(fn: () => Promise<Response>): Promise<Response> {
  return fn().catch((err: unknown) => {
    if (err instanceof HttpError) return json({ error: err.message, details: err.details }, err.status);
    console.error(err);
    return json({ error: 'Something went wrong on the server.' }, 500);
  });
}
