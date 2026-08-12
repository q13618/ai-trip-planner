import { NextResponse, type NextRequest } from 'next/server';

/**
 * 子域名多租户：alice.example.com → /blog/alice
 * 未配置 NEXT_PUBLIC_ROOT_DOMAIN 时不做任何改写，只用 /blog/<slug> 路径模式。
 */
export function middleware(request: NextRequest) {
  const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN;
  if (!rootDomain) return NextResponse.next();

  const host = (request.headers.get('host') ?? '').split(':')[0].toLowerCase();
  if (host === rootDomain || host === `www.${rootDomain}`) return NextResponse.next();
  if (!host.endsWith(`.${rootDomain}`)) return NextResponse.next();

  const sub = host.slice(0, -(rootDomain.length + 1));
  if (!sub || sub === 'www') return NextResponse.next();

  const url = request.nextUrl.clone();
  if (url.pathname.startsWith('/blog/') || url.pathname.startsWith('/api/')) {
    return NextResponse.next();
  }
  url.pathname = `/blog/${sub}${url.pathname === '/' ? '' : url.pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|uploads/).*)'],
};
