import { NextResponse, type NextRequest } from 'next/server';

// Bengali is the default locale and lives at the root ("/tours"); English lives under "/en".
// Internally every public page is served from app/[locale], so unprefixed paths are rewritten to /bn/...
const BYPASS = /^\/(admin|api|uploads|seed|brand|_next|sitemap\.xml|robots\.txt|icon|apple-icon|favicon|manifest)/;

export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (BYPASS.test(pathname) || /\.[a-z0-9]{2,5}$/i.test(pathname)) return NextResponse.next();

  if (pathname === '/en' || pathname.startsWith('/en/')) {
    const res = NextResponse.next();
    res.headers.set('x-vc-path', pathname);
    return res;
  }
  if (pathname === '/bn' || pathname.startsWith('/bn/')) {
    const url = req.nextUrl.clone();
    url.pathname = pathname.slice(3) || '/';
    return NextResponse.redirect(url, 308);
  }
  const url = req.nextUrl.clone();
  url.pathname = `/bn${pathname === '/' ? '' : pathname}`;
  url.search = search;
  const res = NextResponse.rewrite(url);
  res.headers.set('x-vc-path', pathname);
  return res;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image).*)'],
};
