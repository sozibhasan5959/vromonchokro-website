import { NextResponse, type NextRequest } from 'next/server';
import { VERIFY_FILE_RE } from './lib/site-verification';

// English is the default locale and lives at the root ("/tours"); Bengali lives under "/bn".
// Internally every public page is served from app/[locale], so unprefixed paths are rewritten to /en/...
const BYPASS = /^\/(erp|api|app\/|uploads|seed|brand|_next|sitemap\.xml|robots\.txt|icon|apple-icon|favicon|manifest)/;

export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  // Search engine ownership files (uploaded in ERP > SEO & go-live) live at the site root.
  const file = pathname.slice(1);
  if (VERIFY_FILE_RE.test(file)) {
    const url = req.nextUrl.clone();
    url.pathname = `/api/site-verification/${file}`;
    return NextResponse.rewrite(url);
  }
  // The staff sign-in has no link on the website: vromonchokro.com/admin opens it.
  if (/^(\/bn)?\/admin\/?$/i.test(pathname)) {
    const url = req.nextUrl.clone();
    url.pathname = '/erp';
    url.search = '';
    return NextResponse.redirect(url, 307);
  }
  // ERP pages check which sections are open for the signed-in person (lib/server/auth.ts > requireUser).
  if (pathname === '/erp' || pathname.startsWith('/erp/')) {
    const headers = new Headers(req.headers);
    headers.set('x-vc-erp-path', pathname);
    return NextResponse.next({ request: { headers } });
  }
  if (BYPASS.test(pathname) || /\.[a-z0-9]{2,5}$/i.test(pathname)) return NextResponse.next();

  if (pathname === '/bn' || pathname.startsWith('/bn/')) {
    const res = NextResponse.next();
    res.headers.set('x-vc-path', pathname);
    return res;
  }
  // Old English URLs (/en/...) now live at the root.
  if (pathname === '/en' || pathname.startsWith('/en/')) {
    const url = req.nextUrl.clone();
    url.pathname = pathname.slice(3) || '/';
    return NextResponse.redirect(url, 308);
  }
  const url = req.nextUrl.clone();
  url.pathname = `/en${pathname === '/' ? '' : pathname}`;
  url.search = search;
  const res = NextResponse.rewrite(url);
  res.headers.set('x-vc-path', pathname);
  return res;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image).*)'],
};
